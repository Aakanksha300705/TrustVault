import mongoose from 'mongoose';

const integrationApiKeySchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    websiteUrl: { type: String, default: '', trim: true },
    keyPrefix: { type: String, required: true },
    keyHash: { type: String, required: true, unique: true, index: true },
    scopes: { type: [String], default: ['basic:read'] },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    lastUsedAt: { type: Date, default: null },
    expiresAt: { type: Date, default: null },
    isActive: { type: Boolean, default: true },
    revokedAt: { type: Date, default: null },
    revokedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null }
  },
  { timestamps: true }
);

integrationApiKeySchema.index({ createdAt: -1 });

export default mongoose.model('IntegrationApiKey', integrationApiKeySchema);
