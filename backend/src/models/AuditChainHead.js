import mongoose from 'mongoose';

const auditChainHeadSchema = new mongoose.Schema(
  {
    _id: {
      type: String,
      default: 'GLOBAL_AUDIT_CHAIN'
    },
    sequence: {
      type: Number,
      required: true,
      default: 0
    },
    lastHash: {
      type: String,
      required: true
    }
  },
  {
    versionKey: false
  }
);

export const AuditChainHead = mongoose.model('AuditChainHead', auditChainHeadSchema);
