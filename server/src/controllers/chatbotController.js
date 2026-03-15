import { getUserChatbotReply } from '../services/aiService.js';

export const askChatbot = async (req, res, next) => {
  try {
    if (req.user?.role !== 'end_user') {
      return res.status(403).json({ message: 'Chatbot is available only for end users' });
    }

    const message = String(req.body?.message || '').trim();
    if (!message) {
      return res.status(400).json({ message: 'message is required' });
    }

    const reply = await getUserChatbotReply({
      userName: req.user?.fullName || 'User',
      role: req.user?.role,
      message
    });

    return res.json({ reply });
  } catch (error) {
    next(error);
  }
};
