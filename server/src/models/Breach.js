import mongoose from 'mongoose';

const breachSchema = new mongoose.Schema(
  {
    dataset: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'DataInventory',
      required: true
    },
    flaggedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    flaggedAt: {
      type: Date,
      default: Date.now
    },
    description: {
      type: String,
      required: true
    },
    affectedFields: [{ type: String }],
    affectedDepartment: { type: String, default: '' },
    severity: {
      type: String,
      enum: ['low', 'medium', 'high', 'critical'],
      default: 'high'
    },
    status: {
      type: String,
      enum: ['investigating', 'resolved', 'dismissed'],
      default: 'investigating'
    },
    affectedUsers: [{
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    }],
    resolvedAt: { type: Date, default: null },
    resolvedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null
    },
    resolutionNote: { type: String, default: '' },
    notifiedUsers: {
      type: Boolean,
      default: false
    }
  },
  { timestamps: true }
);

export default mongoose.model('Breach', breachSchema);
