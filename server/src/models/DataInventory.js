import mongoose from 'mongoose';

const columnSchema = new mongoose.Schema(
  {
    name: String,
    type: String,
    classification: {
      type: String,
      enum: ['pii', 'sensitive', 'financial', 'non_personal'],
      default: 'non_personal'
    }
  },
  { _id: false }
);

const dataInventorySchema = new mongoose.Schema(
  {
    datasetName: { type: String, required: true },
    sourceType: { type: String, enum: ['csv', 'json', 'schema', 'manual'], default: 'manual' },
    ownerDepartment: { type: String, required: true },
    columns: [columnSchema],
    encryptionEnabled: { type: Boolean, default: false },
    accessControl: {
      type: String,
      enum: ['none', 'basic', 'strict'],
      default: 'basic'
    },
    consentCoveragePercent: { type: Number, default: 0 },
    breachFlagged: {
      type: Boolean,
      default: false
    },
    breachFlaggedAt: { type: Date, default: null },
    breachFlaggedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null
    },
    breachDescription: { type: String, default: '' },
    affectedFields: [{ type: String }],
    breachStatus: {
      type: String,
      enum: ['none', 'investigating', 'resolved'],
      default: 'none'
    },
    overallClassification: {
      type: String,
      enum: ['pii', 'sensitive', 'financial', 'non_personal'],
      default: 'non_personal'
    }
  },
  { timestamps: true }
);

export default mongoose.model('DataInventory', dataInventorySchema);
