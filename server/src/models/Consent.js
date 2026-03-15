import mongoose from 'mongoose';

const consentSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    purpose: { type: String, required: true },
    displayName: { type: String, default: '' },
    description: { type: String, default: '' },
    status: { type: String, enum: ['pending', 'active', 'revoked', 'expired'], default: 'pending' },
    grantedAt: { type: Date, default: null },
    expiresAt: { type: Date, required: true }
  },
  { timestamps: true }
);

export default mongoose.model('Consent', consentSchema);
