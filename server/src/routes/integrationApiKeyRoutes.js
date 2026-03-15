import { Router } from 'express';
import { protect, requireRole } from '../middlewares/authMiddleware.js';
import { verifyIntegrationApiKey } from '../middlewares/integrationApiKeyMiddleware.js';
import {
  createIntegrationApiKey,
  ingestBatchEvents,
  ingestWebhookEvent,
  integrationPing,
  listIngestEvents,
  listIntegrationApiKeys,
  revokeIntegrationApiKey,
  rotateIntegrationApiKey
} from '../controllers/integrationApiKeyController.js';

const router = Router();

router.get('/ping', verifyIntegrationApiKey, integrationPing);
router.post('/ingest/webhook', verifyIntegrationApiKey, ingestWebhookEvent);
router.post('/ingest/batch', verifyIntegrationApiKey, ingestBatchEvents);

router.post('/keys', protect, requireRole('admin', 'data_officer'), createIntegrationApiKey);
router.get('/keys', protect, requireRole('admin', 'data_officer'), listIntegrationApiKeys);
router.post('/keys/:id/revoke', protect, requireRole('admin', 'data_officer'), revokeIntegrationApiKey);
router.post('/keys/:id/rotate', protect, requireRole('admin', 'data_officer'), rotateIntegrationApiKey);
router.get('/ingest/events', protect, requireRole('admin', 'data_officer'), listIngestEvents);

export default router;
