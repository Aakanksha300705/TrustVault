import { Router } from 'express';
import authRoutes from './authRoutes.js';
import dashboardRoutes from './dashboardRoutes.js';
import dataDiscoveryRoutes from './dataDiscoveryRoutes.js';
import dataFlowRoutes from './dataFlowRoutes.js';
import consentRoutes from './consentRoutes.js';
import rightsRequestRoutes from './rightsRequestRoutes.js';
import rightsRoutes from './rights.js';
import breachRiskRoutes from './breachRiskRoutes.js';
import auditRoutes from './auditRoutes.js';
import usersRoutes from './usersRoutes.js';
import rollbackRoutes from './rollback.js';
import chatbotRoutes from './chatbotRoutes.js';
import integrationApiKeyRoutes from './integrationApiKeyRoutes.js';

const router = Router();

router.use('/auth', authRoutes);
router.use('/dashboard', dashboardRoutes);
router.use('/data-discovery', dataDiscoveryRoutes);
router.use('/data-flow', dataFlowRoutes);
router.use('/dataflow', dataFlowRoutes);
router.use('/consents', consentRoutes);
router.use('/rights', rightsRoutes);
router.use('/rights-requests', rightsRequestRoutes);
router.use('/breach-risk', breachRiskRoutes);
router.use('/audit-logs', auditRoutes);
router.use('/rollback', rollbackRoutes);
router.use('/users', usersRoutes);
router.use('/chatbot', chatbotRoutes);
router.use('/integrations', integrationApiKeyRoutes);

export default router;
