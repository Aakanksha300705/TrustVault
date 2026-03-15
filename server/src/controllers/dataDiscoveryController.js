import DataInventory from '../models/DataInventory.js';
import { classifyColumns } from '../services/aiService.js';
import { syncAutoDataFlow } from '../services/dataFlowBuilderService.js';
import { createSnapshot } from '../services/rollbackService.js';

const isLikelyColumnName = (value) => {
  const token = String(value || '').trim();
  if (!token) return false;
  if (token.includes('@')) return false;
  if (/\d{4,}/.test(token)) return false;
  if (/^[+\d\s\-()]+$/.test(token)) return false;
  if (!/[a-zA-Z]/.test(token)) return false;
  if (token.length > 40) return false;
  return true;
};

const sanitizeColumnName = (value) =>
  String(value || '')
    .trim()
    .replace(/^['"`]+|['"`]+$/g, '')
    .replace(/\r/g, '');

const sanitizeColumns = (columns = []) => {
  const seen = new Set();

  return columns
    .map((column) => ({
      name: sanitizeColumnName(column?.name),
      type: column?.type || 'string'
    }))
    .filter((column) => column.name)
    .filter((column) => {
      const key = column.name.toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
};

const inferOverallClassification = (columns = []) => {
  const priorities = ['sensitive', 'financial', 'pii', 'non_personal'];
  for (const level of priorities) {
    if (columns.some((column) => column.classification === level)) {
      return level;
    }
  }
  return 'non_personal';
};

const normalizeColumns = (parsedInput) =>
  sanitizeColumns(
    parsedInput.map((col) => ({
      name: col?.name || col?.column || col?.field,
      type: col?.type || 'string'
    }))
  );

export const discoverAndCreateInventory = async (req, res, next) => {
  try {
    const { datasetName, ownerDepartment, schemaText, sourceType = 'schema' } = req.body;

    let columns = [];

    if (schemaText) {
      try {
        const maybeJson = JSON.parse(schemaText);

        if (Array.isArray(maybeJson)) {
          const firstItem = maybeJson[0];

          if (firstItem && typeof firstItem === 'object' && !Array.isArray(firstItem)) {
            const hasNamedShape = ['name', 'column', 'field'].some((k) => k in firstItem);
            columns = hasNamedShape
              ? normalizeColumns(maybeJson)
              : sanitizeColumns(Object.keys(firstItem).map((key) => ({ name: key, type: typeof firstItem[key] })));
          } else if (typeof firstItem === 'string') {
            columns = sanitizeColumns(maybeJson.map((name) => ({ name, type: 'string' })));
          }
        } else if (maybeJson && typeof maybeJson === 'object') {
          columns = sanitizeColumns(
            Object.keys(maybeJson).map((key) => ({
              name: key,
              type: typeof maybeJson[key]
            }))
          );
        }
      } catch {
        const firstLine = schemaText
          .split('\n')
          .map((line) => line.trim())
          .find(Boolean) || '';

        columns = firstLine
          .split(',')
          .map((item) => item.trim())
          .filter(Boolean)
          .map((name) => ({ name, type: 'string' }));

        columns = sanitizeColumns(columns).filter((column) => isLikelyColumnName(column.name));
      }
    }

    if (req.file) {
      const raw = req.file.buffer.toString('utf-8');
      const isCSV = req.file.mimetype.includes('csv') || req.file.originalname.endsWith('.csv');

      if (isCSV) {
        const firstLine =
          raw
            .split('\n')
            .map((line) => line.trim())
            .find(Boolean) || '';

        let headers = firstLine
          .split(',')
          .map((item) => sanitizeColumnName(item))
          .filter(Boolean);

        if (!headers.every((header) => isLikelyColumnName(header))) {
          const count = headers.length || 1;
          headers = Array.from({ length: count }, (_, index) => `column_${index + 1}`);
        }

        columns = sanitizeColumns(headers.map((name) => ({ name, type: 'string' })));

      } else {
        const json = JSON.parse(raw);
        const sample = Array.isArray(json) ? json[0] || {} : json;

        if (sample && typeof sample === 'object' && !Array.isArray(sample)) {
          columns = sanitizeColumns(
            Object.keys(sample).map((name) => ({
              name,
              type: typeof sample[name] || 'string'
            }))
          );
        }
      }
    }

    if (!columns.length) {
      return res.status(400).json({
        message: 'No valid columns detected. Please upload a file with headers or provide a valid schema.'
      });
    }

    const classifiedColumns = await classifyColumns(columns);
    const overallClassification = inferOverallClassification(classifiedColumns);

    const existingInventory = await DataInventory.findOne({ ownerDepartment });

    let inventory;
    if (existingInventory) {
      await createSnapshot({
        actionType: 'inventory',
        originalInventoryId: existingInventory._id,
        affectedUserId: req.user._id,
        performedBy: req.user._id,
        snapshotData: {
          previousInventory: existingInventory.toObject()
        },
        rollbackWindowHours: 168
      });

      existingInventory.datasetName = datasetName;
      existingInventory.ownerDepartment = ownerDepartment;
      existingInventory.sourceType = sourceType;
      existingInventory.columns = classifiedColumns;
      existingInventory.overallClassification = overallClassification;
      existingInventory.encryptionEnabled = false;
      existingInventory.consentCoveragePercent = 60;
      inventory = await existingInventory.save();
    } else {
      inventory = await DataInventory.create({
        datasetName,
        ownerDepartment,
        sourceType,
        columns: classifiedColumns,
        overallClassification,
        encryptionEnabled: false,
        consentCoveragePercent: 60
      });
    }

    await syncAutoDataFlow();

    return res.status(201).json(inventory);
  } catch (error) {
    next(error);
  }
};

export const getInventories = async (req, res, next) => {
  try {
    const items = await DataInventory.find().sort({ updatedAt: -1 });

    const cleaned = items.map((item) => {
      const safeColumns = sanitizeColumns(item.columns || []).filter((column) =>
        isLikelyColumnName(column.name)
      );

      return {
        ...item.toObject(),
        columns: safeColumns
      };
    });

    return res.json(cleaned);
  } catch (error) {
    next(error);
  }
};