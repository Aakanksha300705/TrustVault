export const ROLES = {
  ADMIN: 'admin',
  DATA_OFFICER: 'data_officer',
  END_USER: 'end_user'
};

export const RIGHTS_REQUEST_TYPES = ['access', 'correct', 'delete', 'portability'];

export const DATA_CLASSIFICATIONS = ['pii', 'sensitive', 'financial', 'non_personal'];

export const CONSENT_STATUS = {
  ACTIVE: 'active',
  REVOKED: 'revoked',
  EXPIRED: 'expired'
};

export const REQUEST_STATUS = {
  PENDING: 'pending',
  IN_REVIEW: 'in_review',
  APPROVED: 'approved',
  REJECTED: 'rejected',
  COMPLETED: 'completed'
};
