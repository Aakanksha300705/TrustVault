import mongoose from 'mongoose';

const nodeSchema = new mongoose.Schema(
  {
    nodeId: { type: String, required: true },
    label: { type: String, required: true },
    department: { type: String, required: true },
    dataHeld: [{ type: String }]
  },
  { _id: false }
);

const edgeSchema = new mongoose.Schema(
  {
    edgeId: { type: String, required: true },
    source: { type: String, required: true },
    target: { type: String, required: true },
    dataType: { type: String, required: true }
  },
  { _id: false }
);

const dataFlowSchema = new mongoose.Schema(
  {
    name: { type: String, default: 'Primary Data Flow' },
    nodes: [nodeSchema],
    edges: [edgeSchema]
  },
  { timestamps: true }
);

export default mongoose.model('DataFlow', dataFlowSchema);
