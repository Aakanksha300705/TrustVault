import { Router } from 'express';
import {
  approveRightsRequest,
  createRightsRequest,
  downloadGeneratedFile,
  getRightsRequestById,
  listRightsRequests,
  rejectRightsRequest
} from '../controllers/rightsController.js';
import { protect, requireRole } from '../middlewares/authMiddleware.js';

const router = Router();

router.get('/', protect, listRightsRequests);
router.post('/', protect, requireRole('end_user'), createRightsRequest);
router.get('/download/:id', protect, requireRole('end_user'), downloadGeneratedFile);
router.get('/:id', protect, getRightsRequestById);
router.post('/:id/approve', protect, requireRole('admin'), approveRightsRequest);
router.post('/:id/reject', protect, requireRole('admin'), rejectRightsRequest);

export default router;
