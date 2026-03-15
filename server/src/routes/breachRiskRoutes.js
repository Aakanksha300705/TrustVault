import { Router } from 'express';
import {
	applyRiskFix,
	flagBreach,
	getBreachRiskReport,
	getUserBreachAlerts,
	resolveBreach,
	submitBreachConcernRequest
} from '../controllers/breachRiskController.js';
import { protect, requireRole } from '../middlewares/authMiddleware.js';

const router = Router();

router.get('/', protect, requireRole('admin', 'data_officer'), getBreachRiskReport);
router.post('/:inventoryId/flag-breach', protect, requireRole('admin'), flagBreach);
router.post('/:inventoryId/resolve-breach', protect, requireRole('admin'), resolveBreach);
router.post('/:inventoryId/fix', protect, requireRole('admin'), applyRiskFix);
router.get('/alerts/:userId', protect, getUserBreachAlerts);
router.post('/alerts/submit-concern', protect, requireRole('end_user'), submitBreachConcernRequest);

export default router;
