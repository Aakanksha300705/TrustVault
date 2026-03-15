import { Router } from 'express';
import { getDashboardSummary } from '../controllers/dashboardController.js';
import { protect } from '../middlewares/authMiddleware.js';

const router = Router();

router.get('/', protect, getDashboardSummary);

export default router;
