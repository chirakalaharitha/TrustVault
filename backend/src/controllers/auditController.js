import { AuditLog } from '../models/AuditLog.js';
import { Document } from '../models/Document.js';
import { verifyAuditChain } from '../services/auditService.js';
import { authorizeOwnerOrAdmin } from '../services/authorizationService.js';

function formatAuditEntry(entry, verificationMap) {
  const verification = verificationMap?.get(entry.auditId) || {
    entryValid: true,
    sequenceValid: true,
    linkValid: true,
    hashValid: true
  };

  return {
    auditId: entry.auditId,
    sequence: entry.sequence,
    action: entry.action,
    timestamp: entry.timestamp,
    actor: entry.actorId
      ? {
          id: entry.actorId._id?.toString?.() || entry.actorId.toString(),
          name: entry.actorId.name,
          email: entry.actorId.email
        }
      : null,
    targetUser: entry.targetUserId
      ? {
          id: entry.targetUserId._id?.toString?.() || entry.targetUserId.toString(),
          name: entry.targetUserId.name,
          email: entry.targetUserId.email
        }
      : null,
    document: entry.documentId
      ? {
          id: entry.documentId.documentUid,
          originalName: entry.documentId.originalName
        }
      : entry.metadata?.documentUid
        ? {
            id: entry.metadata.documentUid,
            originalName: entry.metadata.originalName || '(Deleted Document)'
          }
        : null,
    metadata: entry.metadata || {},
    previousHash: entry.previousHash,
    currentHash: entry.currentHash,
    verification
  };
}

function buildAuditFilter({ baseFilter, action, startDate, endDate, search }) {
  const filter = { ...baseFilter };
  if (action && action !== 'ALL') {
    filter.action = action;
  }
  if (startDate || endDate) {
    filter.timestamp = {};
    if (startDate) filter.timestamp.$gte = new Date(startDate);
    if (endDate) {
      const end = new Date(endDate);
      end.setHours(23, 59, 59, 999);
      filter.timestamp.$lte = end;
    }
  }
  if (search && search.trim()) {
    const regex = new RegExp(search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    filter.$or = [
      { 'metadata.originalName': regex },
      { 'metadata.documentUid': regex },
      { 'metadata.recipientEmail': regex },
      { 'metadata.reason': regex },
      { auditId: regex }
    ];
  }
  return filter;
}

export async function getDocumentAuditLogs(req, res, next) {
  try {
    const { document } = await authorizeOwnerOrAdmin({
      user: req.user,
      documentUid: req.params.documentId,
      operation: 'VIEW_DOCUMENT_AUDIT_LOGS',
      requestMeta: { ip: req.ip, userAgent: req.get('user-agent') || '' }
    });

    const page = Math.max(1, Number(req.query.page || 1));
    const limit = Math.min(100, Math.max(1, Number(req.query.limit || 20)));
    const { action, startDate, endDate, search } = req.query;

    const filter = buildAuditFilter({
      baseFilter: { documentId: document._id },
      action,
      startDate,
      endDate,
      search
    });

    const [total, logs, chainResult] = await Promise.all([
      AuditLog.countDocuments(filter),
      AuditLog.find(filter)
        .sort({ sequence: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .populate('actorId', 'name email')
        .populate('targetUserId', 'name email')
        .populate('documentId', 'documentUid originalName')
        .lean(),
      verifyAuditChain({ documentObjectId: document._id })
    ]);

    return res.status(200).json({
      success: true,
      document: {
        id: document.documentUid,
        originalName: document.originalName
      },
      verification: {
        valid: chainResult.valid,
        documentChainValid: chainResult.documentChainValid,
        globalChainValid: chainResult.globalChainValid,
        documentEntriesChecked: chainResult.documentEntriesChecked
      },
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit) || 1
      },
      logs: logs.map((l) => formatAuditEntry(l, chainResult.perEntryVerification))
    });
  } catch (err) {
    return next(err);
  }
}

export async function verifyDocumentAuditLogs(req, res, next) {
  try {
    const { document } = await authorizeOwnerOrAdmin({
      user: req.user,
      documentUid: req.params.documentId,
      operation: 'VERIFY_DOCUMENT_AUDIT_LOGS',
      requestMeta: { ip: req.ip, userAgent: req.get('user-agent') || '' }
    });

    const result = await verifyAuditChain({ documentObjectId: document._id });

    return res.status(200).json({
      success: true,
      document: {
        id: document.documentUid,
        originalName: document.originalName
      },
      verification: {
        valid: result.valid,
        documentChainValid: result.documentChainValid,
        globalChainValid: result.globalChainValid,
        totalEntriesChecked: result.totalEntriesChecked,
        documentEntriesChecked: result.documentEntriesChecked,
        brokenEntries: result.brokenEntries
      }
    });
  } catch (err) {
    return next(err);
  }
}

export async function getMyAuditLogs(req, res, next) {
  try {
    const page = Math.max(1, Number(req.query.page || 1));
    const limit = Math.min(100, Math.max(1, Number(req.query.limit || 20)));
    const { action, startDate, endDate, search } = req.query;

    const myDocs = await Document.find({ ownerId: req.user._id }).select('_id').lean();
    const myDocIds = myDocs.map((d) => d._id);

    const scopeFilter = {
      $or: [{ documentId: { $in: myDocIds } }, { actorId: req.user._id }]
    };

    const filter = buildAuditFilter({
      baseFilter: scopeFilter,
      action,
      startDate,
      endDate,
      search
    });

    // Combine $or safely if search also added $or
    if (scopeFilter.$or && filter.$or && filter.$or !== scopeFilter.$or) {
      const searchOr = filter.$or;
      delete filter.$or;
      filter.$and = [{ $or: scopeFilter.$or }, { $or: searchOr }];
    }

    const [total, logs, chainResult] = await Promise.all([
      AuditLog.countDocuments(filter),
      AuditLog.find(filter)
        .sort({ sequence: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .populate('actorId', 'name email')
        .populate('targetUserId', 'name email')
        .populate('documentId', 'documentUid originalName')
        .lean(),
      verifyAuditChain()
    ]);

    return res.status(200).json({
      success: true,
      verification: {
        valid: chainResult.globalChainValid,
        totalEntriesChecked: chainResult.totalEntriesChecked,
        brokenCount: chainResult.brokenEntries.length
      },
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit) || 1
      },
      logs: logs.map((l) => formatAuditEntry(l, chainResult.perEntryVerification))
    });
  } catch (err) {
    return next(err);
  }
}

export { formatAuditEntry, buildAuditFilter };
