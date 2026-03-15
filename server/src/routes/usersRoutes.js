import { Router } from 'express';
import { changeMyPassword, getMyProfile, updateMyProfile } from '../controllers/userController.js';
import { protect } from '../middlewares/authMiddleware.js';

const router = Router();

router.get('/profile', protect, getMyProfile);
router.patch('/profile', protect, updateMyProfile);
router.patch('/profile/password', protect, changeMyPassword);

export default router;
