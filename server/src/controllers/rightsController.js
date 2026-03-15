import dayjs from 'dayjs';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import ExcelJS from 'exceljs';

import RightsRequest from '../models/RightsRequest.js';
import AuditLog from '../models/AuditLog.js';
import { classifyRightsRequest, generateLegalLetterText } from '../services/aiService.js';
import {
  processAccessRequest,
  processCorrectRequest,
  processDeleteRequest,
  processPortabilityRequest
} from '../services/rightsActionService.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const uploadsBasePath = path.resolve(__dirname, '../uploads');

const canAdminView = (user) => ['admin', 'data_officer'].includes(user?.role);

const writeAudit = async ({ actor, action, severity, details, metadata = {} }) => {
  await AuditLog.create({
    actor: String(actor),
    action,
    module: 'rights_request',
    severity,
    details,
    metadata: {
      details,
      ...metadata
    }
  });
};

const withPopulates = (query) =>
  query
    .populate('user', 'fullName email department departmentName employeeId address phone emergencyContact upi bloodGroup')
    .populate('processedBy', 'fullName email');

export const listRightsRequests = async (req, res, next) => {
  try {
    const filter = req.user.role === 'end_user' ? { user: req.user._id } : {};
    const rows = await withPopulates(RightsRequest.find(filter)).sort({ createdAt: -1 });
    return res.json(rows);
  } catch (error) {
    next(error);
  }
};

export const createRightsRequest = async (req, res, next) => {
  try {
    const { requestText } = req.body;
    if (!requestText || !String(requestText).trim()) {
      return res.status(400).json({ message: 'requestText is required' });
    }

    const ai = await classifyRightsRequest(requestText);
    const now = new Date();
    const slaDeadline = new Date(now.getTime() + 72 * 60 * 60 * 1000);

    const request = await RightsRequest.create({
      user: req.user._id,
      requestText: String(requestText).trim(),
      type: ai.type,
      status: 'pending',
      aiConfidence: Number(ai.confidence || 0),
      aiReasoning: ai.reasoning || '',
      autoProcess: Boolean(ai.autoProcess),
      extractedField: ai.field || '',
      extractedCurrentValue: ai.field && req.user?.[ai.field] !== undefined ? String(req.user[ai.field] ?? '') : (ai.currentValue || ''),
      extractedNewValue: ai.newValue || '',
      extractedFields: Array.isArray(ai.fields) ? ai.fields : [],
      fullDeletion: Boolean(ai.fullDeletion),
      extractedFormat: ai.format || 'excel',
      slaDeadline,
      slaStatus: 'on_track'
    });

    await writeAudit({
      actor: req.user._id,
      action: 'request_submitted',
      severity: 'medium',
      details: `${req.user.fullName} submitted ${request.type} request`,
      metadata: { requestId: String(request._id), userId: String(req.user._id) }
    });

    if (request.type === 'access' && request.autoProcess) {
      await processAccessRequest(req.user._id, request._id);
      const updated = await withPopulates(RightsRequest.findById(request._id));
      return res.status(201).json(updated);
    }

    if (request.type === 'portability' && request.autoProcess) {
      await processPortabilityRequest(req.user._id, request._id);
      const updated = await withPopulates(RightsRequest.findById(request._id));
      return res.status(201).json(updated);
    }

    if (request.type === 'correct' && request.autoProcess && request.aiConfidence > 85) {
      await processCorrectRequest(req.user._id, request._id, request.extractedField, request.extractedNewValue, {
        isAutoProcessed: true,
        actorId: req.user._id
      });
      const updated = await withPopulates(RightsRequest.findById(request._id));
      return res.status(201).json(updated);
    }

    const pending = await withPopulates(RightsRequest.findById(request._id));
    return res.status(201).json(pending);
  } catch (error) {
    next(error);
  }
};

export const getRightsRequestById = async (req, res, next) => {
  try {
    const request = await withPopulates(RightsRequest.findById(req.params.id));
    if (!request) return res.status(404).json({ message: 'Request not found' });

    if (req.user.role === 'end_user' && String(request.user?._id) !== String(req.user._id)) {
      return res.status(403).json({ message: 'Forbidden' });
    }

    return res.json(request);
  } catch (error) {
    next(error);
  }
};

export const approveRightsRequest = async (req, res, next) => {
  try {
    if (!canAdminView(req.user) || req.user.role !== 'admin') {
      return res.status(403).json({ message: 'Admin access required' });
    }

    const request = await RightsRequest.findById(req.params.id).populate('user');
    if (!request) return res.status(404).json({ message: 'Request not found' });
    if (request.status !== 'pending') {
      return res.status(400).json({ message: 'Only pending requests can be approved' });
    }

    if (request.type === 'delete') {
      await processDeleteRequest(
        request.user._id,
        request._id,
        Array.isArray(req.body.fields) ? req.body.fields : request.extractedFields,
        Boolean(req.body.fullDeletion ?? request.fullDeletion),
        req.user._id,
        req.user.fullName
      );
    } else if (request.type === 'correct') {
      if (Number(request.aiConfidence || 0) > 85) {
        return res.status(400).json({ message: 'High-confidence correct requests are auto-processed and do not require manual approval' });
      }
      const field = req.body.field || request.extractedField;
      const newValue = req.body.newValue || request.extractedNewValue;
      await processCorrectRequest(request.user._id, request._id, field, newValue, {
        isAutoProcessed: false,
        actorId: req.user._id,
        adminName: req.user.fullName
      });
    } else {
      return res.status(400).json({ message: 'Manual approval is only for delete and low-confidence correct requests' });
    }

    const updated = await withPopulates(RightsRequest.findById(request._id));
    return res.json(updated);
  } catch (error) {
    next(error);
  }
};

export const rejectRightsRequest = async (req, res, next) => {
  try {
    if (!canAdminView(req.user) || req.user.role !== 'admin') {
      return res.status(403).json({ message: 'Admin access required' });
    }

    const request = await RightsRequest.findById(req.params.id).populate('user');
    if (!request) return res.status(404).json({ message: 'Request not found' });
    if (request.status !== 'pending' && request.status !== 'processing') {
      return res.status(400).json({ message: 'Only pending requests can be rejected' });
    }

    const adminNote = String(req.body.adminNote || '').trim();
    if (!adminNote) {
      return res.status(400).json({ message: 'adminNote is required for rejection' });
    }

    const letter = await generateLegalLetterText({
      outcome: 'rejected',
      requestType: request.type,
      userName: request.user.fullName,
      requestId: String(request._id),
      submittedDateText: dayjs(request.createdAt).format('DD MMM YYYY'),
      adminName: req.user.fullName,
      adminNote
    });

    request.status = 'rejected';
    request.adminNote = adminNote;
    request.processedBy = req.user._id;
    request.processedAt = new Date();
    request.processingNote = `Rejected by ${req.user.fullName}`;
    request.legalLetterText = letter;
    await request.save();

    await writeAudit({
      actor: req.user._id,
      action: 'request_rejected',
      severity: 'medium',
      details: `${request.type} request rejected for ${request.user.fullName} by ${req.user.fullName}. Reason: ${adminNote}`,
      metadata: { requestId: String(request._id), userId: String(request.user._id) }
    });

    const updated = await withPopulates(RightsRequest.findById(request._id));
    return res.json(updated);
  } catch (error) {
    next(error);
  }
};

export const downloadGeneratedFile = async (req, res, next) => {
  try {
    const request = await RightsRequest.findById(req.params.id).populate('user', '_id fullName');
    if (!request) return res.status(404).json({ message: 'Request not found' });

    if (String(request.user?._id) !== String(req.user._id)) {
      return res.status(403).json({ message: 'Only request owner can download files' });
    }

    if (!request.generatedFileName || !request.generatedFileUrl) {
      if (request.type === 'portability') {
        await processPortabilityRequest(request.user._id, request._id);
      } else if (request.type === 'access') {
        await processAccessRequest(request.user._id, request._id);
      } else {
        return res.status(404).json({ message: 'No generated file available' });
      }
    }

    let latest = await RightsRequest.findById(request._id).populate('user', '_id');
    let relativePath = latest.generatedFileUrl.replace(/^\/uploads\//, '');
    let absolutePath = path.join(uploadsBasePath, relativePath);

    if (latest.type === 'portability' && fs.existsSync(absolutePath)) {
      try {
        const workbook = new ExcelJS.Workbook();
        await workbook.xlsx.readFile(absolutePath);
        const personal = workbook.getWorksheet('Personal Information');
        const consent = workbook.getWorksheet('Consent History');
        const history = workbook.getWorksheet('Request History');

        const appearsEmpty =
          !personal || !consent || !history || personal.rowCount <= 1 || consent.rowCount <= 1 || history.rowCount <= 1;

        if (appearsEmpty) {
          await processPortabilityRequest(latest.user._id, latest._id);
          latest = await RightsRequest.findById(latest._id).populate('user', '_id');
          relativePath = latest.generatedFileUrl.replace(/^\/uploads\//, '');
          absolutePath = path.join(uploadsBasePath, relativePath);
        }
      } catch {
        await processPortabilityRequest(latest.user._id, latest._id);
        latest = await RightsRequest.findById(latest._id).populate('user', '_id');
        relativePath = latest.generatedFileUrl.replace(/^\/uploads\//, '');
        absolutePath = path.join(uploadsBasePath, relativePath);
      }
    }

    if (!fs.existsSync(absolutePath)) {
      return res.status(404).json({ message: 'File not found in storage' });
    }

    res.setHeader('Cache-Control', 'no-store');
    return res.download(absolutePath, latest.generatedFileName);
  } catch (error) {
    next(error);
  }
};
