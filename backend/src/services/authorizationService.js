import { Document } from '../models/Document.js';
import { Share } from '../models/Share.js';
import { recordAuditEvent } from './auditService.js';
import { AppError } from '../utils/errors.js';

const UUID_V4_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isValidUuid(value) {
  return typeof value === 'string' && UUID_V4_REGEX.test(value);
}

/**
 * Centralized server-side authorization service for document VIEW and DOWNLOAD.
 * Enforces:
 * 1. Authenticated user identity (from verified DB user, never client-supplied IDs)
 * 2. Document existence check
 * 3. Ownership check
 * 4. Real-time MongoDB active Share lookup (never cached/JWT claims)
 * 5. Permission capability check (VIEW vs DOWNLOAD)
 * 6. Exactly one audit event recorded (VIEW, DOWNLOAD, or FAILED_ACCESS_ATTEMPT)
 */
export async function authorizeDocumentAccess({ user, documentUid, requestedAction, requestMeta = {} }) {
  if (!user || !user._id) {
    throw new AppError('Authentication required.', 401, 'UNAUTHENTICATED');
  }

  if (!isValidUuid(documentUid)) {
    await recordAuditEvent({
      actorId: user._id,
      action: 'FAILED_ACCESS_ATTEMPT',
      documentId: null,
      metadata: {
        requestedAction,
        requestedDocumentUid: String(documentUid || '').slice(0, 64),
        reason: 'INVALID_DOCUMENT_ID_FORMAT',
        ip: requestMeta.ip,
        userAgent: requestMeta.userAgent
      }
    });
    throw new AppError('Document not found.', 404, 'DOCUMENT_NOT_FOUND');
  }

  const doc = await Document.findOne({ documentUid });
  if (!doc) {
    await recordAuditEvent({
      actorId: user._id,
      action: 'FAILED_ACCESS_ATTEMPT',
      documentId: null,
      metadata: {
        requestedAction,
        requestedDocumentUid: documentUid,
        reason: 'DOCUMENT_NOT_FOUND',
        ip: requestMeta.ip,
        userAgent: requestMeta.userAgent
      }
    });
    throw new AppError('Document not found.', 404, 'DOCUMENT_NOT_FOUND');
  }

  const isOwner = doc.ownerId.toString() === user._id.toString();
  let effectivePermission = isOwner ? 'OWNER' : null;
  let activeShare = null;

  if (!isOwner) {
    // Always query the latest active share in MongoDB - never rely on cached permissions or JWT claims
    activeShare = await Share.findOne({
      documentId: doc._id,
      recipientId: user._id,
      status: 'ACTIVE'
    });

    if (!activeShare) {
      await recordAuditEvent({
        actorId: user._id,
        action: 'FAILED_ACCESS_ATTEMPT',
        documentId: doc._id,
        metadata: {
          requestedAction,
          requestedDocumentUid: documentUid,
          reason: 'NO_ACTIVE_SHARE',
          ip: requestMeta.ip,
          userAgent: requestMeta.userAgent
        }
      });
      throw new AppError('Access denied. You do not have permission to access this document.', 403, 'FORBIDDEN');
    }

    effectivePermission = activeShare.permission;
  }

  // Enforce action vs permission level
  if (requestedAction === 'DOWNLOAD' && !isOwner && effectivePermission !== 'DOWNLOAD') {
    await recordAuditEvent({
      actorId: user._id,
      action: 'FAILED_ACCESS_ATTEMPT',
      documentId: doc._id,
      metadata: {
        requestedAction,
        requestedDocumentUid: documentUid,
        grantedPermission: effectivePermission,
        reason: 'DOWNLOAD_NOT_PERMITTED_FOR_VIEW_SHARE',
        ip: requestMeta.ip,
        userAgent: requestMeta.userAgent
      }
    });
    throw new AppError(
      'Access denied. Your current permission (VIEW) does not allow downloading this document.',
      403,
      'DOWNLOAD_FORBIDDEN'
    );
  }

  // Record exactly one corresponding success audit event
  await recordAuditEvent({
    actorId: user._id,
    action: requestedAction,
    documentId: doc._id,
    metadata: {
      documentUid: doc.documentUid,
      originalName: doc.originalName,
      accessVia: isOwner ? 'OWNER' : `SHARE_${effectivePermission}`,
      ip: requestMeta.ip,
      userAgent: requestMeta.userAgent
    }
  });

  return {
    document: doc,
    isOwner,
    effectivePermission,
    activeShare
  };
}

/**
 * Centralized server-side authorization for document owner/admin management operations:
 * - Sharing, updating permissions, revoking access, deleting documents, viewing document audit history.
 */
export async function authorizeOwnerOrAdmin({ user, documentUid, operation, requestMeta = {} }) {
  if (!user || !user._id) {
    throw new AppError('Authentication required.', 401, 'UNAUTHENTICATED');
  }

  if (!isValidUuid(documentUid)) {
    throw new AppError('Document not found.', 404, 'DOCUMENT_NOT_FOUND');
  }

  const doc = await Document.findOne({ documentUid });
  if (!doc) {
    throw new AppError('Document not found.', 404, 'DOCUMENT_NOT_FOUND');
  }

  const isOwner = doc.ownerId.toString() === user._id.toString();
  const isAdmin = user.role === 'Admin';

  if (!isOwner && !isAdmin) {
    await recordAuditEvent({
      actorId: user._id,
      action: 'FAILED_ACCESS_ATTEMPT',
      documentId: doc._id,
      metadata: {
        operation,
        requestedDocumentUid: documentUid,
        reason: 'NOT_OWNER_OR_ADMIN',
        ip: requestMeta.ip,
        userAgent: requestMeta.userAgent
      }
    });
    throw new AppError('Access denied. Only the document owner or an admin can perform this action.', 403, 'FORBIDDEN');
  }

  return {
    document: doc,
    isOwner,
    isAdmin
  };
}
