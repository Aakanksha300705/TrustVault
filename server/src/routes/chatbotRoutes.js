import { Router } from 'express';
import { askChatbot } from '../controllers/chatbotController.js';
import { protect, requireRole } from '../middlewares/authMiddleware.js';

const router = Router();

router.post('/ask', protect, requireRole('end_user'), askChatbot);

export default router;
