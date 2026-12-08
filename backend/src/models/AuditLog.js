import mongoose from 'mongoose';

export const AUDIT_ACTIONS = [
  'LOGIN',
  'LOGOUT',
  'PROFILE_UPDATE',
  'UPLOAD',
  'SHARE',
  'PERMISSION_UPDATE',
  'REVOKE',
  'VIEW',
  'DOWNLOAD',
  'DELETE',
  'FAILED_ACCESS_ATTEMPT'
];

const auditLogSchema = new mongoose.Schema(
  {
    auditId: {
      type: String,
      required: true,
      unique: true,
      immutable: true
    },
    sequence: {
      type: Number,
      required: true,
      unique: true,
      immutable: true
    },
    actorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
      immutable: true
    },
    action: {
      type: String,
      enum: AUDIT_ACTIONS,
      required: true,
      immutable: true
    },
    documentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Document',
      default: null,
      immutable: true
    },
    targetUserId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
      immutable: true
    },
    timestamp: {
      type: Date,
      required: true,
      default: Date.now,
      immutable: true
    },
    metadata: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
      immutable: true
    },
    previousHash: {
      type: String,
      required: true,
      immutable: true
    },
    currentHash: {
      type: String,
      required: true,
      immutable: true
    }
  },
  {
    timestamps: false,
    versionKey: false
  }
);

auditLogSchema.index({ documentId: 1, timestamp: -1 });
auditLogSchema.index({ actorId: 1, timestamp: -1 });
auditLogSchema.index({ action: 1, timestamp: -1 });

// Application-level append-only enforcement: block mutations & deletions via Mongoose APIs
const blockMutation = function blockMutation(next) {
  next(new Error('AuditLog is append-only and cannot be modified or deleted.'));
};

auditLogSchema.pre('updateOne', blockMutation);
auditLogSchema.pre('updateMany', blockMutation);
auditLogSchema.pre('findOneAndUpdate', blockMutation);
auditLogSchema.pre('replaceOne', blockMutation);
auditLogSchema.pre('deleteOne', blockMutation);
auditLogSchema.pre('deleteMany', blockMutation);
auditLogSchema.pre('findOneAndDelete', blockMutation);

export const AuditLog = mongoose.model('AuditLog', auditLogSchema);
