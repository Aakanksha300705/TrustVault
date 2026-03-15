import { Router } from 'express';
import multer from 'multer';
import { discoverAndCreateInventory, getInventories } from '../controllers/dataDiscoveryController.js';
import { protect, requireRole } from '../middlewares/authMiddleware.js';

const router = Router();
const upload = multer();

router.get('/', protect, getInventories);
router.post('/', protect, requireRole('admin', 'data_officer'), upload.single('file'), discoverAndCreateInventory);

export default router;
