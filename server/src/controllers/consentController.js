import dayjs from 'dayjs';
import Consent from '../models/Consent.js';
import User from '../models/User.js';

const PURPOSES = ['marketing', 'analytics', 'data_sharing', 'notifications', 'profiling'];

const PURPOSE_LABELS = {
  marketing: 'Marketing Communications',
  analytics: 'Usage Analytics & Tracking',
  data_sharing: 'Third Party Data Sharing',
  notifications: 'System Alerts & Notifications',
  profiling: 'Behavioural Profiling'
};

const getComputedStatus = (consent) => {
  if (consent.status === 'revoked') return 'revoked';
  if (dayjs(consent.expiresAt).isBefore(dayjs())) return 'expired';
  return consent.status;
};

export const getConsents = async (req, res, next) => {
  try {
    const filter = req.user.role === 'end_user' ? { user: req.user._id } : {};
    const consents = await Consent.find(filter).populate('user', 'fullName email').sort({ createdAt: -1 });

    const mapped = consents.map((consent) => ({
      ...consent.toObject(),
      status: getComputedStatus(consent),
      expiringSoon: dayjs(consent.expiresAt).diff(dayjs(), 'day') < 30 && getComputedStatus(consent) === 'active'
    }));

    return res.json(mapped);
  } catch (error) {
    next(error);
  }
};

export const grantConsent = async (req, res, next) => {
  try {
    const consent = await Consent.findById(req.params.id);
    if (!consent) return res.status(404).json({ message: 'Consent not found' });

    if (String(consent.user) !== String(req.user._id)) {
      return res.status(403).json({ message: 'You can only grant your own consent requests' });
    }

    const computed = getComputedStatus(consent);
    if (computed === 'expired') {
      return res.status(400).json({ message: 'Cannot grant expired consent' });
    }

    consent.status = 'active';
    consent.grantedAt = new Date();
    await consent.save();

    return res.json(consent);
  } catch (error) {
    next(error);
  }
};

export const revokeConsent = async (req, res, next) => {
  try {
    const consent = await Consent.findById(req.params.id);
    if (!consent) return res.status(404).json({ message: 'Consent not found' });

    if (String(consent.user) !== String(req.user._id)) {
      return res.status(403).json({ message: 'You can only revoke your own consents' });
    }

    if (getComputedStatus(consent) === 'expired') {
      return res.status(400).json({ message: 'Consent already expired' });
    }

    consent.status = 'revoked';
    await consent.save();

    return res.json(consent);
  } catch (error) {
    next(error);
  }
};

export const sendConsentRequest = async (req, res, next) => {
  try {
    const { purpose, description = '', expiresAt, targetScope, email } = req.body;

    if (!purpose || !expiresAt || !targetScope) {
      return res.status(400).json({ message: 'purpose, expiresAt, and targetScope are required' });
    }

    const normalizedPurpose = String(purpose).trim().toLowerCase();
    if (!PURPOSES.includes(normalizedPurpose)) {
      return res.status(400).json({ message: 'Invalid purpose' });
    }

    let targetUsers = [];

    if (targetScope === 'all') {
      targetUsers = await User.find({ role: 'end_user' }).select('_id email');
    } else if (targetScope === 'specific') {
      if (!email) return res.status(400).json({ message: 'email is required for specific target' });
      const user = await User.findOne({ email: String(email).trim().toLowerCase(), role: 'end_user' }).select('_id email');
      if (!user) return res.status(404).json({ message: 'End user not found for provided email' });
      targetUsers = [user];
    } else {
      return res.status(400).json({ message: 'targetScope must be all or specific' });
    }

    const expiryDate = new Date(expiresAt);
    if (Number.isNaN(expiryDate.getTime())) {
      return res.status(400).json({ message: 'Invalid expiry date' });
    }

    const now = new Date();
    const operations = targetUsers.map((user) =>
      Consent.findOneAndUpdate(
        { user: user._id, purpose: normalizedPurpose },
        {
          $set: {
            user: user._id,
            purpose: normalizedPurpose,
            displayName: PURPOSE_LABELS[normalizedPurpose] || normalizedPurpose,
            description,
            status: 'pending',
            grantedAt: null,
            expiresAt: expiryDate
          }
        },
        { upsert: true, new: true, setDefaultsOnInsert: true }
      )
    );

    await Promise.all(operations);

    return res.status(201).json({
      message: 'Consent request sent successfully',
      sentCount: targetUsers.length
    });
  } catch (error) {
    next(error);
  }
};

export const getAdminConsentOverview = async (req, res, next) => {
  try {
    const [users, consents] = await Promise.all([
      User.find({ role: 'end_user' }).select('_id fullName email'),
      Consent.find().populate('user', 'fullName email').sort({ createdAt: -1 })
    ]);

    const totalUsers = users.length;

    const activeUserSet = new Set();
    let expiringSoonCount = 0;
    let revokedCount = 0;
    const purposeCoverage = PURPOSES.reduce((acc, purpose) => {
      acc[purpose] = new Set();
      return acc;
    }, {});

    const revokedExpiredRows = [];

    consents.forEach((consent) => {
      const status = getComputedStatus(consent);

      if (status === 'active') {
        activeUserSet.add(String(consent.user?._id || consent.user));
        if (dayjs(consent.expiresAt).diff(dayjs(), 'day') < 30) {
          expiringSoonCount += 1;
        }

        if (PURPOSES.includes(consent.purpose)) {
          purposeCoverage[consent.purpose].add(String(consent.user?._id || consent.user));
        }
      }

      if (status === 'revoked') {
        revokedCount += 1;
      }

      if (status === 'revoked' || status === 'expired') {
        revokedExpiredRows.push({
          id: consent._id,
          userName: consent.user?.fullName || 'Unknown User',
          userEmail: consent.user?.email || '',
          purpose: consent.purpose,
          displayName: consent.displayName || PURPOSE_LABELS[consent.purpose] || consent.purpose,
          status,
          date: status === 'expired' ? consent.expiresAt : consent.updatedAt
        });
      }
    });

    const overallConsentCoverage = totalUsers
      ? Math.round((activeUserSet.size / totalUsers) * 100)
      : 0;

    const coverageByPurpose = PURPOSES.map((purpose) => ({
      purpose,
      percentage: totalUsers ? Math.round((purposeCoverage[purpose].size / totalUsers) * 100) : 0
    }));

    return res.json({
      stats: {
        totalUsers,
        overallConsentCoverage,
        expiringSoonCount,
        revokedCount
      },
      coverageByPurpose,
      revokedExpiredConsents: revokedExpiredRows
    });
  } catch (error) {
    next(error);
  }
};
