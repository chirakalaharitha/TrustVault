import { v4 as uuidv4 } from 'uuid';
import { User } from '../models/User.js';
import { Document } from '../models/Document.js';
import { Share } from '../models/Share.js';
import { runInTransaction } from '../config/db.js';
import { recordAuditEvent } from '../services/auditService.js';
import { authorizeOwnerOrAdmin, isValidUuid } from '../services/authorizationService.js';
import { AppError } from '../utils/errors.js';

function getRequestMeta(req) {
  return {
    ip: req.ip,
    userAgent: req.get('user-agent') || ''
  };
}

export async function createShare(req, res, next) {
  try {
    const { documentId: documentUid, recipientId, recipientEmail, permission } = req.body;

    if (!recipientId && !recipientEmail) {
      return next(new AppError('Either recipientId or recipientEmail is required.', 400, 'VALIDATION_ERROR'));
    }

    const { document } = await authorizeOwnerOrAdmin({
      user: req.user,
      documentUid,
      operation: 'SHARE',
      requestMeta: getRequestMeta(req)
    });

    const recipient = recipientId
      ? await User.findById(recipientId)
      : await User.findOne({ email: recipientEmail.toLowerCase().trim() });

    if (!recipient) {
      return next(new AppError('Recipient user not found.', 404, 'RECIPIENT_NOT_FOUND'));
    }

    if (recipient._id.toString() === document.ownerId.toString()) {
      return next(new AppError('Document owner already has full access.', 400, 'CANNOT_SHARE_WITH_OWNER'));
    }

    const existingActive = await Share.findOne({
      documentId: document._id,
      recipientId: recipient._id,
      status: 'ACTIVE'
    });

    if (existingActive) {
      return next(
        new AppError(
          'An active share already exists for this recipient. Update the existing share permission instead.',
          409,
          'SHARE_ALREADY_EXISTS'
        )
      );
    }

    const share = await runInTransaction(async (session) => {
      const opts = session ? { session } : {};
      const [created] = await Share.create(
        [
          {
            shareUid: uuidv4(),
            documentId: document._id,
            ownerId: document.ownerId,
            recipientId: recipient._id,
            permission,
            status: 'ACTIVE'
          }
        ],
        opts
      );

      await recordAuditEvent(
        {
          actorId: req.user._id,
          action: 'SHARE',
          documentId: document._id,
          targetUserId: recipient._id,
          metadata: {
            shareUid: created.shareUid,
            documentUid: document.documentUid,
            originalName: document.originalName,
            permission,
            recipientEmail: recipient.email,
            ...getRequestMeta(req)
          }
        },
        session
      );

      return created;
    });

    return res.status(201).json({
      success: true,
      message: `Document shared with ${recipient.email} (${permission}).`,
      share: {
        id: share.shareUid,
        documentId: document.documentUid,
        permission: share.permission,
        status: share.status,
        createdAt: share.createdAt,
        recipient: {
          id: recipient._id.toString(),
          name: recipient.name,
          email: recipient.email
        }
      }
    });
  } catch (err) {
    return next(err);
  }
}

async function resolveShareWithOwnerCheck({ user, shareUid, operation, req }) {
  if (!isValidUuid(shareUid)) {
    throw new AppError('Share record not found.', 404, 'SHARE_NOT_FOUND');
  }

  const share = await Share.findOne({ shareUid });
  if (!share) {
    throw new AppError('Share record not found.', 404, 'SHARE_NOT_FOUND');
  }

  const document = await Document.findById(share.documentId);
  if (!document) {
    throw new AppError('Associated document not found.', 404, 'DOCUMENT_NOT_FOUND');
  }

  const isOwner = document.ownerId.toString() === user._id.toString();
  const isAdmin = user.role === 'Admin';

  if (!isOwner && !isAdmin) {
    await recordAuditEvent({
      actorId: user._id,
      action: 'FAILED_ACCESS_ATTEMPT',
      documentId: document._id,
      targetUserId: share.recipientId,
      metadata: {
        operation,
        shareUid,
        documentUid: document.documentUid,
        reason: 'NOT_OWNER_OR_ADMIN',
        ...getRequestMeta(req)
      }
    });
    throw new AppError('Access denied. Only the document owner or an admin can manage sharing.', 403, 'FORBIDDEN');
  }

  return { share, document };
}

export async function updateSharePermission(req, res, next) {
  try {
    const { permission } = req.body;
    const { share, document } = await resolveShareWithOwnerCheck({
      user: req.user,
      shareUid: req.params.id,
      operation: 'PERMISSION_UPDATE',
      req
    });

    if (share.status !== 'ACTIVE') {
      return next(
        new AppError('Cannot update a revoked share. Create a new share instead.', 400, 'SHARE_REVOKED')
      );
    }

    const previousPermission = share.permission;

    await runInTransaction(async (session) => {
      const opts = session ? { session } : {};
      await Share.updateOne({ _id: share._id }, { $set: { permission } }, opts);

      await recordAuditEvent(
        {
          actorId: req.user._id,
          action: 'PERMISSION_UPDATE',
          documentId: document._id,
          targetUserId: share.recipientId,
          metadata: {
            shareUid: share.shareUid,
            documentUid: document.documentUid,
            originalName: document.originalName,
            previousPermission,
            newPermission: permission,
            ...getRequestMeta(req)
          }
        },
        session
      );
    });

    return res.status(200).json({
      success: true,
      message: `Share permission updated from ${previousPermission} to ${permission}.`,
      share: {
        id: share.shareUid,
        documentId: document.documentUid,
        permission,
        status: share.status
      }
    });
  } catch (err) {
    return next(err);
  }
}

export async function revokeShare(req, res, next) {
  try {
    const { share, document } = await resolveShareWithOwnerCheck({
      user: req.user,
      shareUid: req.params.id,
      operation: 'REVOKE',
      req
    });

    if (share.status === 'REVOKED') {
      return next(new AppError('Access has already been revoked for this share.', 400, 'ALREADY_REVOKED'));
    }

    const revokedAt = new Date();

    await runInTransaction(async (session) => {
      const opts = session ? { session } : {};
      await Share.updateOne(
        { _id: share._id },
        { $set: { status: 'REVOKED', revokedAt } },
        opts
      );

      await recordAuditEvent(
        {
          actorId: req.user._id,
          action: 'REVOKE',
          documentId: document._id,
          targetUserId: share.recipientId,
          metadata: {
            shareUid: share.shareUid,
            documentUid: document.documentUid,
            originalName: document.originalName,
            revokedPermission: share.permission,
            ...getRequestMeta(req)
          }
        },
        session
      );
    });

    return res.status(200).json({
      success: true,
      message: 'Access revoked immediately.',
      share: {
        id: share.shareUid,
        documentId: document.documentUid,
        status: 'REVOKED',
        revokedAt
      }
    });
  } catch (err) {
    return next(err);
  }
}
