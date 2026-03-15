import { Router } from 'express';
import { getDataFlow, getPersonalizedDataFlow, regenerateDataFlow, updateDataFlow } from '../controllers/dataFlowController.js';
import { protect, requireRole } from '../middlewares/authMiddleware.js';

const router = Router();

router.get('/', protect, getDataFlow);
router.get('/personalized', protect, requireRole('end_user'), getPersonalizedDataFlow);
router.post('/sync', protect, requireRole('admin', 'data_officer'), regenerateDataFlow);
router.put('/', protect, requireRole('admin', 'data_officer'), updateDataFlow);

export default router;
