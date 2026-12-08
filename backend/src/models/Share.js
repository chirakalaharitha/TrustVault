import mongoose from 'mongoose';

const shareSchema = new mongoose.Schema(
  {
    shareUid: {
      type: String,
      required: true,
      unique: true,
      immutable: true
    },
    documentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Document',
      required: true
    },
    ownerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    recipientId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    permission: {
      type: String,
      enum: ['VIEW', 'DOWNLOAD'],
      required: true
    },
    status: {
      type: String,
      enum: ['ACTIVE', 'REVOKED'],
      default: 'ACTIVE',
      required: true
    },
    revokedAt: {
      type: Date,
      default: null
    }
  },
  {
    timestamps: true
  }
);

shareSchema.index({ documentId: 1, recipientId: 1, status: 1 });
shareSchema.index({ recipientId: 1, status: 1, createdAt: -1 });
shareSchema.index({ ownerId: 1, status: 1, createdAt: -1 });
// Enforce at most one ACTIVE share per document + recipient
shareSchema.index(
  { documentId: 1, recipientId: 1 },
  {
    unique: true,
    partialFilterExpression: { status: 'ACTIVE' }
  }
);

export const Share = mongoose.model('Share', shareSchema);
