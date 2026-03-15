import mongoose from 'mongoose';

const rollbackSnapshotSchema = new mongoose.Schema(
  {
    actionType: {
      type: String,
      enum: ['correct', 'delete', 'inventory'],
      required: true
    },
    originalRequestId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'RightsRequest',
      default: null
    },
    originalInventoryId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'DataInventory',
      default: null
    },
    affectedUserId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    performedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    snapshotData: {
      type: Object,
      required: true
    },
    status: {
      type: String,
      enum: ['available', 'rolled_back', 'expired'],
      default: 'available'
    },
    rollbackWindowHours: { type: Number, default: 0 },
    expiresAt: { type: Date, required: true },
    rolledBackBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null
    },
    rolledBackAt: { type: Date, default: null },
    rollbackReason: { type: String, default: '' }
  },
  { timestamps: true }
);

export default mongoose.model('RollbackSnapshot', rollbackSnapshotSchema);
