import IntegrationApiKey from '../models/IntegrationApiKey.js';
import IntegrationIngestEvent from '../models/IntegrationIngestEvent.js';
import AuditLog from '../models/AuditLog.js';
import {
  generatePlainApiKey,
  getKeyPrefix,
  hashApiKey,
  maskApiKey
} from '../services/integrationApiKeyService.js';
import { normalizeBatchPayload, normalizeIngestPayload } from '../services/integrationIngestionService.js';

const ALLOWED_SCOPES = ['basic:read', 'consents:read', 'rights:write', 'activity:read'];

const normalizeScopes = (scopes = []) => {
  if (!Array.isArray(scopes) || !scopes.length) return ['basic:read'];
  const cleaned = [...new Set(scopes.map((scope) => String(scope).trim()).filter(Boolean))];
  const valid = cleaned.filter((scope) => ALLOWED_SCOPES.includes(scope));
  return valid.length ? valid : ['basic:read'];
};

export const createIntegrationApiKey = async (req, res, next) => {
  try {
    const { name = '', websiteUrl = '', scopes = [], expiresAt = null } = req.body || {};

    if (!String(name).trim()) {
      return res.status(400).json({ message: 'name is required' });
    }

    const plainKey = generatePlainApiKey();
    const keyHash = hashApiKey(plainKey);

    const payload = {
      name: String(name).trim(),
      websiteUrl: String(websiteUrl || '').trim(),
      scopes: normalizeScopes(scopes),
      keyPrefix: getKeyPrefix(plainKey),
      keyHash,
      createdBy: req.user._id,
      expiresAt: expiresAt ? new Date(expiresAt) : null
    };

    const record = await IntegrationApiKey.create(payload);

    return res.status(201).json({
      message: 'API key generated successfully',
      keyId: record._id,
      apiKey: plainKey,
      apiKeyPreview: maskApiKey(plainKey),
      integration: {
        id: record._id,
        name: record.name,
        websiteUrl: record.websiteUrl,
        scopes: record.scopes,
        keyPrefix: record.keyPrefix,
        isActive: record.isActive,
        createdAt: record.createdAt,
        expiresAt: record.expiresAt
      }
    });
  } catch (error) {
    if (error?.code === 11000) {
      return res.status(409).json({ message: 'A generated key conflicted. Please retry.' });
    }
    next(error);
  }
};

export const listIntegrationApiKeys = async (req, res, next) => {
  try {
    const rows = await IntegrationApiKey.find()
      .populate('createdBy', 'fullName email role')
      .populate('revokedBy', 'fullName email role')
      .sort({ createdAt: -1 });

    return res.json(
      rows.map((row) => ({
        id: row._id,
        name: row.name,
        websiteUrl: row.websiteUrl,
        scopes: row.scopes,
        keyPrefix: row.keyPrefix,
        keyPreview: `${row.keyPrefix}...`,
        isActive: row.isActive,
        createdAt: row.createdAt,
        createdBy: row.createdBy,
        lastUsedAt: row.lastUsedAt,
        expiresAt: row.expiresAt,
        revokedAt: row.revokedAt,
        revokedBy: row.revokedBy
      }))
    );
  } catch (error) {
    next(error);
  }
};

export const revokeIntegrationApiKey = async (req, res, next) => {
  try {
    const { id } = req.params;
    const row = await IntegrationApiKey.findById(id);

    if (!row) {
      return res.status(404).json({ message: 'API key not found' });
    }

    if (!row.isActive) {
      return res.status(200).json({ message: 'API key already revoked' });
    }

    row.isActive = false;
    row.revokedAt = new Date();
    row.revokedBy = req.user._id;
    await row.save();

    return res.json({ message: 'API key revoked successfully' });
  } catch (error) {
    next(error);
  }
};

export const rotateIntegrationApiKey = async (req, res, next) => {
  try {
    const { id } = req.params;
    const row = await IntegrationApiKey.findById(id);

    if (!row) {
      return res.status(404).json({ message: 'API key not found' });
    }

    row.isActive = false;
    row.revokedAt = new Date();
    row.revokedBy = req.user._id;
    await row.save();

    const plainKey = generatePlainApiKey();
    const replacement = await IntegrationApiKey.create({
      name: row.name,
      websiteUrl: row.websiteUrl,
      scopes: row.scopes,
      expiresAt: row.expiresAt,
      keyPrefix: getKeyPrefix(plainKey),
      keyHash: hashApiKey(plainKey),
      createdBy: req.user._id
    });

    return res.json({
      message: 'API key rotated successfully',
      keyId: replacement._id,
      apiKey: plainKey,
      apiKeyPreview: maskApiKey(plainKey)
    });
  } catch (error) {
    if (error?.code === 11000) {
      return res.status(409).json({ message: 'A generated key conflicted. Please retry.' });
    }
    next(error);
  }
};

export const integrationPing = async (req, res) => {
  return res.json({
    ok: true,
    integration: {
      id: req.integration._id,
      name: req.integration.name,
      scopes: req.integration.scopes,
      keyPrefix: req.integration.keyPrefix
    },
    now: new Date().toISOString()
  });
};

export const ingestWebhookEvent = async (req, res, next) => {
  try {
    const payload = req.body;
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      return res.status(400).json({ message: 'Webhook payload must be a JSON object' });
    }

    const normalized = normalizeIngestPayload(payload, 'webhook');

    const saved = await IntegrationIngestEvent.create({
      ...normalized,
      integrationKey: req.integration._id,
      status: 'accepted'
    });

    await AuditLog.create({
      actor: `integration:${req.integration.keyPrefix}`,
      action: 'integration_ingest_webhook',
      module: 'integration',
      severity: 'low',
      details: `Webhook event ingested: ${normalized.eventType}`,
      metadata: {
        integrationId: String(req.integration._id),
        eventId: normalized.eventId,
        eventType: normalized.eventType,
        ingestEventId: String(saved._id)
      }
    });

    return res.status(202).json({
      accepted: true,
      ingestEventId: saved._id,
      eventType: saved.eventType,
      receivedAt: saved.createdAt
    });
  } catch (error) {
    next(error);
  }
};

export const ingestBatchEvents = async (req, res, next) => {
  try {
    const items = req.body?.items;
    if (!Array.isArray(items) || !items.length) {
      return res.status(400).json({ message: 'items array is required' });
    }

    const normalizedRows = normalizeBatchPayload(items);
    if (!normalizedRows.length) {
      return res.status(400).json({ message: 'No valid items found in payload' });
    }

    const rowsToInsert = normalizedRows.map((row) => ({
      ...row,
      integrationKey: req.integration._id,
      status: 'accepted'
    }));

    const inserted = await IntegrationIngestEvent.insertMany(rowsToInsert);

    await AuditLog.create({
      actor: `integration:${req.integration.keyPrefix}`,
      action: 'integration_ingest_batch',
      module: 'integration',
      severity: 'low',
      details: `Batch ingestion accepted (${inserted.length} events)`,
      metadata: {
        integrationId: String(req.integration._id),
        count: inserted.length
      }
    });

    return res.status(202).json({
      accepted: true,
      count: inserted.length,
      ingestEventIds: inserted.map((row) => row._id)
    });
  } catch (error) {
    next(error);
  }
};

export const listIngestEvents = async (req, res, next) => {
  try {
    const limitValue = Number(req.query.limit || 20);
    const limit = Number.isNaN(limitValue) ? 20 : Math.max(1, Math.min(limitValue, 100));

    const rows = await IntegrationIngestEvent.find()
      .populate('integrationKey', 'name keyPrefix websiteUrl')
      .sort({ createdAt: -1 })
      .limit(limit);

    return res.json(
      rows.map((row) => ({
        id: row._id,
        eventType: row.eventType,
        eventId: row.eventId,
        occurredAt: row.occurredAt,
        ingestMode: row.ingestMode,
        status: row.status,
        sourceName: row.sourceName,
        subject: row.subject,
        integration: row.integrationKey,
        createdAt: row.createdAt
      }))
    );
  } catch (error) {
    next(error);
  }
};
