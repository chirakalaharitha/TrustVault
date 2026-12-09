import { v4 as uuidv4 } from 'uuid';
import { Document } from '../models/Document.js';
import { Share } from '../models/Share.js';
import { AuditLog } from '../models/AuditLog.js';
import { runInTransaction } from '../config/db.js';
import {
  uploadPrivateObject,
  getPrivateObjectStream,
  deletePrivateObject
} from '../config/storage.js';
import { validateUploadedFile } from '../utils/fileValidation.js';
import { recordAuditEvent } from '../services/auditService.js';
import {
  authorizeDocumentAccess,
  authorizeOwnerOrAdmin,
  isValidUuid
} from '../services/authorizationService.js';
import { AppError } from '../utils/errors.js';

function getRequestMeta(req) {
  return {
    ip: req.ip,
    userAgent: req.get('user-agent') || ''
  };
}

function setSecureStreamHeaders(res, { mimeType, filename, disposition }) {
  res.setHeader('Content-Type', mimeType);
  res.setHeader(
    'Content-Disposition',
    `${disposition}; filename="${filename.replace(/"/g, '')}"`
  );
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Expires', '0');
  res.setHeader('X-Content-Type-Options', 'nosniff');
}

export async function uploadDocument(req, res, next) {
  let uploadedObject = null;

  try {
    const validation = validateUploadedFile(req.file);
    if (!validation.valid) {
      return next(new AppError(validation.error, 400, 'INVALID_FILE'));
    }

    const documentUid = uuidv4();
    uploadedObject = await uploadPrivateObject({
      buffer: req.file.buffer,
      documentUid,
      extension: validation.extension,
      mimeType: validation.mimeType
    });

    const createdDoc = await runInTransaction(async (session) => {
      const opts = session ? { session } : {};
      const [doc] = await Document.create(
        [
          {
            documentUid,
            originalName: validation.sanitizedName,
            extension: validation.extension,
            storageProvider: uploadedObject.storageProvider,
            storageKey: uploadedObject.storageKey,
            resourceType: uploadedObject.resourceType,
            mimeType: validation.mimeType,
            size: req.file.buffer.length,
            sha256: uploadedObject.sha256,
            ownerId: req.user._id
          }
        ],
        opts
      );

      await recordAuditEvent(
        {
          actorId: req.user._id,
          action: 'UPLOAD',
          documentId: doc._id,
          metadata: {
            documentUid: doc.documentUid,
            originalName: doc.originalName,
            mimeType: doc.mimeType,
            size: doc.size,
            sha256: doc.sha256,
            ...getRequestMeta(req)
          }
        },
        session
      );

      return doc;
    });

    return res.status(201).json({
      success: true,
      message: 'Document uploaded and encrypted in private storage.',
      document: createdDoc.toSafeJSON()
    });
  } catch (err) {
    // Roll back cloud object if database transaction failed
    if (uploadedObject) {
      await deletePrivateObject(uploadedObject).catch(() => {});
    }
    return next(err);
  }
}

function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function buildSortSpec(sortParam) {
  switch (sortParam) {
    case 'oldest':
      return { createdAt: 1 };
    case 'name_asc':
      return { originalName: 1 };
    case 'name_desc':
      return { originalName: -1 };
    case 'size_desc':
      return { size: -1 };
    case 'size_asc':
      return { size: 1 };
    case 'newest':
    default:
      return { createdAt: -1 };
  }
}

export async function getMyDocuments(req, res, next) {
  try {
    const page = Math.max(1, Number(req.query.page || 1));
    const limit = Math.min(100, Math.max(1, Number(req.query.limit || 20)));
    const { search, type, startDate, endDate, sort } = req.query;

    const filter = { ownerId: req.user._id };

    if (search && search.trim()) {
      filter.originalName = new RegExp(escapeRegex(search.trim()), 'i');
    }
    if (type && type !== 'ALL') {
      const normalized = type.toLowerCase();
      filter.extension = normalized === 'jpg' ? { $in: ['jpg', 'jpeg'] } : normalized;
    }
    if (startDate || endDate) {
      filter.createdAt = {};
      if (startDate) filter.createdAt.$gte = new Date(startDate);
      if (endDate) {
        const end = new Date(endDate);
        end.setHours(23, 59, 59, 999);
        filter.createdAt.$lte = end;
      }
    }

    const [total, docs] = await Promise.all([
      Document.countDocuments(filter),
      Document.find(filter)
        .sort(buildSortSpec(sort))
        .skip((page - 1) * limit)
        .limit(limit)
        .lean()
    ]);

    const docIds = docs.map((d) => d._id);

    const activeShares = await Share.find({
      documentId: { $in: docIds },
      status: 'ACTIVE'
    })
      .populate('recipientId', 'name email')
      .lean();

    const sharesByDoc = new Map();
    for (const share of activeShares) {
      const key = share.documentId.toString();
      if (!sharesByDoc.has(key)) sharesByDoc.set(key, []);
      sharesByDoc.get(key).push({
        id: share.shareUid,
        permission: share.permission,
        status: share.status,
        createdAt: share.createdAt,
        recipient: share.recipientId
          ? {
              id: share.recipientId._id.toString(),
              name: share.recipientId.name,
              email: share.recipientId.email
            }
          : null
      });
    }

    return res.status(200).json({
      success: true,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit) || 1
      },
      documents: docs.map((d) => {
        const docShares = sharesByDoc.get(d._id.toString()) || [];
        return {
          id: d.documentUid,
          originalName: d.originalName,
          extension: d.extension,
          mimeType: d.mimeType,
          size: d.size,
          createdAt: d.createdAt,
          updatedAt: d.updatedAt,
          sharingStatus: docShares.length > 0 ? 'SHARED' : 'PRIVATE',
          sharedCount: docShares.length,
          activeShares: docShares
        };
      })
    });
  } catch (err) {
    return next(err);
  }
}

export async function getSharedWithMe(req, res, next) {
  try {
    const page = Math.max(1, Number(req.query.page || 1));
    const limit = Math.min(100, Math.max(1, Number(req.query.limit || 20)));
    const search = (req.query.search || '').trim().toLowerCase();
    const type = (req.query.type || 'ALL').toLowerCase();
    const permissionFilter = req.query.permission || 'ALL';

    const shareFilter = {
      recipientId: req.user._id,
      status: 'ACTIVE'
    };
    if (permissionFilter === 'VIEW' || permissionFilter === 'DOWNLOAD') {
      shareFilter.permission = permissionFilter;
    }

    const shares = await Share.find(shareFilter)
      .populate('documentId')
      .populate('ownerId', 'name email')
      .sort({ createdAt: -1 })
      .lean();

    let filtered = shares.filter((s) => s.documentId !== null);
    if (search) {
      filtered = filtered.filter(
        (s) =>
          s.documentId.originalName.toLowerCase().includes(search) ||
          (s.ownerId?.email || '').toLowerCase().includes(search)
      );
    }
    if (type && type !== 'all') {
      filtered = filtered.filter((s) =>
        type === 'jpg'
          ? s.documentId.extension === 'jpg' || s.documentId.extension === 'jpeg'
          : s.documentId.extension === type
      );
    }

    const total = filtered.length;
    const paged = filtered.slice((page - 1) * limit, page * limit);

    return res.status(200).json({
      success: true,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit) || 1
      },
      documents: paged.map((s) => ({
        shareId: s.shareUid,
        permission: s.permission,
        sharedAt: s.createdAt,
        owner: s.ownerId
          ? {
              id: s.ownerId._id.toString(),
              name: s.ownerId.name,
              email: s.ownerId.email
            }
          : null,
        document: {
          id: s.documentId.documentUid,
          originalName: s.documentId.originalName,
          extension: s.documentId.extension,
          mimeType: s.documentId.mimeType,
          size: s.documentId.size,
          createdAt: s.documentId.createdAt
        }
      }))
    });
  } catch (err) {
    return next(err);
  }
}

export async function getSharedByMe(req, res, next) {
  try {
    const page = Math.max(1, Number(req.query.page || 1));
    const limit = Math.min(100, Math.max(1, Number(req.query.limit || 20)));
    const search = (req.query.search || '').trim().toLowerCase();
    const statusFilter = req.query.status || 'ALL';

    const shareFilter = { ownerId: req.user._id };
    if (statusFilter === 'ACTIVE' || statusFilter === 'REVOKED') {
      shareFilter.status = statusFilter;
    }

    const shares = await Share.find(shareFilter)
      .populate('documentId')
      .populate('recipientId', 'name email')
      .sort({ createdAt: -1 })
      .lean();

    let filtered = shares.filter((s) => s.documentId !== null);
    if (search) {
      filtered = filtered.filter(
        (s) =>
          s.documentId.originalName.toLowerCase().includes(search) ||
          (s.recipientId?.email || '').toLowerCase().includes(search)
      );
    }

    const total = filtered.length;
    const paged = filtered.slice((page - 1) * limit, page * limit);

    return res.status(200).json({
      success: true,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit) || 1
      },
      shares: paged.map((s) => ({
        id: s.shareUid,
        permission: s.permission,
        status: s.status,
        createdAt: s.createdAt,
        revokedAt: s.revokedAt,
        recipient: s.recipientId
          ? {
              id: s.recipientId._id.toString(),
              name: s.recipientId.name,
              email: s.recipientId.email
            }
          : null,
        document: {
          id: s.documentId.documentUid,
          originalName: s.documentId.originalName,
          extension: s.documentId.extension,
          mimeType: s.documentId.mimeType,
          size: s.documentId.size
        }
      }))
    });
  } catch (err) {
    return next(err);
  }
}

export async function getDocumentDetails(req, res, next) {
  try {
    const { id } = req.params;
    if (!isValidUuid(id)) {
      return next(new AppError('Document not found.', 404, 'DOCUMENT_NOT_FOUND'));
    }

    const doc = await Document.findOne({ documentUid: id }).populate('ownerId', 'name email');
    if (!doc) {
      return next(new AppError('Document not found.', 404, 'DOCUMENT_NOT_FOUND'));
    }

    const isOwner = doc.ownerId._id.toString() === req.user._id.toString();
    let permission = isOwner ? 'OWNER' : null;

    if (!isOwner) {
      const activeShare = await Share.findOne({
        documentId: doc._id,
        recipientId: req.user._id,
        status: 'ACTIVE'
      }).lean();

      if (!activeShare) {
        await recordAuditEvent({
          actorId: req.user._id,
          action: 'FAILED_ACCESS_ATTEMPT',
          documentId: doc._id,
          metadata: {
            requestedAction: 'VIEW_METADATA',
            requestedDocumentUid: id,
            reason: 'NO_ACTIVE_SHARE',
            ...getRequestMeta(req)
          }
        });
        return next(new AppError('Access denied.', 403, 'FORBIDDEN'));
      }
      permission = activeShare.permission;
    }

    return res.status(200).json({
      success: true,
      document: {
        id: doc.documentUid,
        originalName: doc.originalName,
        extension: doc.extension,
        mimeType: doc.mimeType,
        size: doc.size,
        createdAt: doc.createdAt,
        updatedAt: doc.updatedAt,
        owner: {
          id: doc.ownerId._id.toString(),
          name: doc.ownerId.name,
          email: doc.ownerId.email
        }
      },
      access: {
        isOwner,
        permission,
        canView: true,
        canDownload: isOwner || permission === 'DOWNLOAD',
        canShare: isOwner,
        canDelete: isOwner
      }
    });
  } catch (err) {
    return next(err);
  }
}

export async function viewDocument(req, res, next) {
  try {
    const { document } = await authorizeDocumentAccess({
      user: req.user,
      documentUid: req.params.id,
      requestedAction: 'VIEW',
      requestMeta: getRequestMeta(req)
    });

    const stream = await getPrivateObjectStream({
      storageProvider: document.storageProvider,
      storageKey: document.storageKey,
      resourceType: document.resourceType,
      extension: document.extension
    });

    setSecureStreamHeaders(res, {
      mimeType: document.mimeType,
      filename: document.originalName,
      disposition: 'inline'
    });

    stream.on('error', (err) => {
      if (!res.headersSent) {
        next(new AppError('Failed to stream document content.', 502, 'STORAGE_STREAM_ERROR'));
      } else {
        res.destroy(err);
      }
    });

    return stream.pipe(res);
  } catch (err) {
    return next(err);
  }
}

export async function downloadDocument(req, res, next) {
  try {
    const { document } = await authorizeDocumentAccess({
      user: req.user,
      documentUid: req.params.id,
      requestedAction: 'DOWNLOAD',
      requestMeta: getRequestMeta(req)
    });

    const stream = await getPrivateObjectStream({
      storageProvider: document.storageProvider,
      storageKey: document.storageKey,
      resourceType: document.resourceType,
      extension: document.extension
    });

    setSecureStreamHeaders(res, {
      mimeType: document.mimeType,
      filename: document.originalName,
      disposition: 'attachment'
    });

    stream.on('error', (err) => {
      if (!res.headersSent) {
        next(new AppError('Failed to download document content.', 502, 'STORAGE_STREAM_ERROR'));
      } else {
        res.destroy(err);
      }
    });

    return stream.pipe(res);
  } catch (err) {
    return next(err);
  }
}

export async function deleteDocument(req, res, next) {
  try {
    const { document } = await authorizeOwnerOrAdmin({
      user: req.user,
      documentUid: req.params.id,
      operation: 'DELETE',
      requestMeta: getRequestMeta(req)
    });

    await runInTransaction(async (session) => {
      const opts = session ? { session } : {};

      await recordAuditEvent(
        {
          actorId: req.user._id,
          action: 'DELETE',
          documentId: document._id,
          metadata: {
            documentUid: document.documentUid,
            originalName: document.originalName,
            ...getRequestMeta(req)
          }
        },
        session
      );

      await Share.deleteMany({ documentId: document._id }, opts);
      await Document.deleteOne({ _id: document._id }, opts);
    });

    // Delete file from private storage after DB commit
    await deletePrivateObject({
      storageProvider: document.storageProvider,
      storageKey: document.storageKey,
      resourceType: document.resourceType
    });

    return res.status(200).json({
      success: true,
      message: 'Document and all active shares permanently deleted.'
    });
  } catch (err) {
    return next(err);
  }
}

export async function getDashboardSummary(req, res, next) {
  try {
    const userId = req.user._id;

    const myDocs = await Document.find({ ownerId: userId }).sort({ createdAt: -1 }).lean();
    const myDocIds = myDocs.map((d) => d._id);

    const [sharedWithOthersCount, sharedWithMeCount, recentActivity, failedAttemptsCount] =
      await Promise.all([
        Share.countDocuments({ ownerId: userId, status: 'ACTIVE' }),
        Share.countDocuments({ recipientId: userId, status: 'ACTIVE' }),
        AuditLog.find({
          $or: [{ actorId: userId }, { documentId: { $in: myDocIds } }]
        })
          .sort({ sequence: -1 })
          .limit(8)
          .populate('actorId', 'name email')
          .populate('documentId', 'documentUid originalName')
          .lean(),
        AuditLog.countDocuments({
          documentId: { $in: myDocIds },
          action: 'FAILED_ACCESS_ATTEMPT'
        })
      ]);

    return res.status(200).json({
      success: true,
      summary: {
        totalUploaded: myDocs.length,
        sharedWithOthers: sharedWithOthersCount,
        sharedWithMe: sharedWithMeCount,
        blockedAttemptsOnMyDocs: failedAttemptsCount,
        recentDocuments: myDocs.slice(0, 5).map((d) => ({
          id: d.documentUid,
          originalName: d.originalName,
          extension: d.extension,
          size: d.size,
          createdAt: d.createdAt
        })),
        recentActivity: recentActivity.map((log) => ({
          auditId: log.auditId,
          action: log.action,
          timestamp: log.timestamp,
          actor: log.actorId
            ? { name: log.actorId.name, email: log.actorId.email }
            : { name: 'System / Anonymous', email: log.metadata?.attemptedEmail || '' },
          document: log.documentId
            ? { id: log.documentId.documentUid, originalName: log.documentId.originalName }
            : log.metadata?.originalName
              ? { id: log.metadata?.documentUid || null, originalName: log.metadata.originalName }
              : null
        }))
      }
    });
  } catch (err) {
    return next(err);
  }
}
