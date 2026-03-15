import { Router } from 'express';
import {
	getAdminConsentOverview,
	getConsents,
	grantConsent,
	revokeConsent,
	sendConsentRequest
} from '../controllers/consentController.js';
import { protect, requireRole } from '../middlewares/authMiddleware.js';

const router = Router();

router.get('/', protect, getConsents);
router.get('/admin/overview', protect, requireRole('admin', 'data_officer'), getAdminConsentOverview);
router.post('/request', protect, requireRole('admin', 'data_officer'), sendConsentRequest);
router.patch('/:id/grant', protect, requireRole('end_user'), grantConsent);
router.patch('/:id/revoke', protect, requireRole('end_user'), revokeConsent);

export default router;
