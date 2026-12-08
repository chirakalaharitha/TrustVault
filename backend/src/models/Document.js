import mongoose from 'mongoose';

const documentSchema = new mongoose.Schema(
  {
    documentUid: {
      type: String,
      required: true,
      unique: true,
      immutable: true
    },
    originalName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 255
    },
    extension: {
      type: String,
      required: true,
      lowercase: true,
      enum: ['pdf', 'doc', 'docx', 'txt', 'png', 'jpg', 'jpeg']
    },
    storageProvider: {
      type: String,
      enum: ['cloudinary', 'local_private'],
      required: true
    },
    storageKey: {
      type: String,
      required: true
    },
    resourceType: {
      type: String,
      enum: ['raw', 'image'],
      default: 'raw'
    },
    mimeType: {
      type: String,
      required: true
    },
    size: {
      type: Number,
      required: true,
      min: 1
    },
    sha256: {
      type: String,
      required: true
    },
    ownerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    }
  },
  {
    timestamps: true
  }
);

documentSchema.index({ ownerId: 1, createdAt: -1 });

documentSchema.methods.toSafeJSON = function toSafeJSON() {
  return {
    id: this.documentUid,
    originalName: this.originalName,
    extension: this.extension,
    mimeType: this.mimeType,
    size: this.size,
    ownerId: this.ownerId?._id ? this.ownerId._id.toString() : this.ownerId?.toString(),
    createdAt: this.createdAt,
    updatedAt: this.updatedAt
  };
};

export const Document = mongoose.model('Document', documentSchema);
