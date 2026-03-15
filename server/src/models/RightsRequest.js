import mongoose from 'mongoose';

const rightsRequestSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    requestText: { type: String, required: true },
    type: {
      type: String,
      enum: ['access', 'correct', 'delete', 'portability'],
      required: true
    },
    status: {
      type: String,
      enum: ['pending', 'auto_approved', 'approved', 'rejected', 'processing', 'rolled_back'],
      default: 'pending'
    },

    aiConfidence: { type: Number, default: 0 },
    aiReasoning: { type: String, default: '' },
    autoProcess: { type: Boolean, default: false },

    extractedField: { type: String, default: '' },
    extractedCurrentValue: { type: String, default: '' },
    extractedNewValue: { type: String, default: '' },
    extractedFields: [{ type: String }],
    fullDeletion: { type: Boolean, default: false },
    extractedFormat: { type: String, default: 'excel' },

    processedAt: { type: Date, default: null },
    processedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    processingNote: { type: String, default: '' },

    autoProcessedAt: { type: Date, default: null },
    autoProcessingResult: { type: String, default: '' },

    generatedFileUrl: { type: String, default: '' },
    generatedFileName: { type: String, default: '' },

    legalLetterText: { type: String, default: '' },
    adminNote: { type: String, default: '' },

    slaDeadline: { type: Date, default: null },
    slaStatus: {
      type: String,
      enum: ['on_track', 'due_soon', 'overdue'],
      default: 'on_track'
    }
  },
  { timestamps: true }
);

export default mongoose.model('RightsRequest', rightsRequestSchema);
