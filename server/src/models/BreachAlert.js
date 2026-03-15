import mongoose from 'mongoose';

const breachAlertSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    breach: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Breach',
      required: true
    },
    message: { type: String, default: '' },
    affectedFields: [{ type: String }],
    severity: {
      type: String,
      enum: ['low', 'medium', 'high', 'critical'],
      default: 'high'
    },
    isRead: {
      type: Boolean,
      default: false
    },
    isDismissed: {
      type: Boolean,
      default: false
    }
  },
  { timestamps: true }
);

export default mongoose.model('BreachAlert', breachAlertSchema);
