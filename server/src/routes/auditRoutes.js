import { Router } from 'express';
import { getAuditLogs, getMyActivityLogs } from '../controllers/auditController.js';
import { protect, requireRole } from '../middlewares/authMiddleware.js';

const router = Router();

router.get('/me', protect, requireRole('end_user'), getMyActivityLogs);
router.get('/', protect, requireRole('admin', 'data_officer'), getAuditLogs);

export default router;
