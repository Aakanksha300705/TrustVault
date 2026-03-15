import mongoose from 'mongoose';

const integrationIngestEventSchema = new mongoose.Schema(
  {
    integrationKey: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'IntegrationApiKey',
      required: true,
      index: true
    },
    sourceName: { type: String, default: '', trim: true },
    sourceUrl: { type: String, default: '', trim: true },
    eventType: { type: String, required: true, trim: true },
    eventId: { type: String, default: '', trim: true },
    occurredAt: { type: Date, default: Date.now },
    subject: {
      externalId: { type: String, default: '', trim: true },
      email: { type: String, default: '', trim: true },
      name: { type: String, default: '', trim: true }
    },
    data: { type: Object, default: {} },
    rawPayload: { type: Object, default: {} },
    ingestMode: { type: String, enum: ['webhook', 'batch'], required: true },
    status: { type: String, enum: ['accepted', 'rejected'], default: 'accepted' },
    note: { type: String, default: '' }
  },
  { timestamps: true }
);

integrationIngestEventSchema.index({ createdAt: -1 });
integrationIngestEventSchema.index({ eventType: 1, occurredAt: -1 });

export default mongoose.model('IntegrationIngestEvent', integrationIngestEventSchema);
