import { Router } from 'express';
import {
  listAllRollbacks,
  listAvailableRollbacks,
  rollbackBySnapshot,
  listRollbackHistory
} from '../controllers/rollbackController.js';
import { protect, requireRole } from '../middlewares/authMiddleware.js';

const router = Router();

router.get('/', protect, requireRole('admin'), listAllRollbacks);
router.get('/available', protect, requireRole('admin'), listAvailableRollbacks);
router.get('/history', protect, requireRole('admin'), listRollbackHistory);
router.post('/:snapshotId', protect, requireRole('admin'), rollbackBySnapshot);

export default router;
