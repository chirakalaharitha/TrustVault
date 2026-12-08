import { User } from '../models/User.js';
import { Document } from '../models/Document.js';
import { Share } from '../models/Share.js';
import { AuditLog } from '../models/AuditLog.js';
import { verifyAuditChain } from '../services/auditService.js';
import { formatAuditEntry, buildAuditFilter } from './auditController.js';

export async function getAdminOverview(req, res, next) {
  try {
    const [
      totalUsers,
      totalDocuments,
      activeShares,
      revokedShares,
      totalAuditLogs,
      failedAccessAttempts,
      chainResult
    ] = await Promise.all([
      User.countDocuments(),
      Document.countDocuments(),
      Share.countDocuments({ status: 'ACTIVE' }),
      Share.countDocuments({ status: 'REVOKED' }),
      AuditLog.countDocuments(),
      AuditLog.countDocuments({ action: 'FAILED_ACCESS_ATTEMPT' }),
      verifyAuditChain()
    ]);

    return res.status(200).json({
      success: true,
      overview: {
        totalUsers,
        totalDocuments,
        activeShares,
        revokedShares,
        totalAuditLogs,
        failedAccessAttempts,
        auditIntegrity: {
          valid: chainResult.globalChainValid,
          totalEntriesChecked: chainResult.totalEntriesChecked,
          brokenEntries: chainResult.brokenEntries
        }
      }
    });
  } catch (err) {
    return next(err);
  }
}

export async function getAdminUsers(req, res, next) {
  try {
    const users = await User.find({}).select('-passwordHash').sort({ createdAt: -1 }).lean();
    return res.status(200).json({
      success: true,
      users: users.map((u) => ({
        id: u._id.toString(),
        name: u.name,
        email: u.email,
        role: u.role,
        createdAt: u.createdAt
      }))
    });
  } catch (err) {
    return next(err);
  }
}

export async function getAdminDocuments(req, res, next) {
  try {
    const docs = await Document.find({})
      .populate('ownerId', 'name email')
      .sort({ createdAt: -1 })
      .lean();

    return res.status(200).json({
      success: true,
      documents: docs.map((d) => ({
        id: d.documentUid,
        originalName: d.originalName,
        extension: d.extension,
        mimeType: d.mimeType,
        size: d.size,
        createdAt: d.createdAt,
        owner: d.ownerId
          ? {
              id: d.ownerId._id.toString(),
              name: d.ownerId.name,
              email: d.ownerId.email
            }
          : null
      }))
    });
  } catch (err) {
    return next(err);
  }
}

export async function getAdminAuditLogs(req, res, next) {
  try {
    const page = Math.max(1, Number(req.query.page || 1));
    const limit = Math.min(100, Math.max(1, Number(req.query.limit || 25)));
    const { action, startDate, endDate, search } = req.query;

    const filter = buildAuditFilter({
      baseFilter: {},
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
      verifyAuditChain()
    ]);

    return res.status(200).json({
      success: true,
      verification: {
        valid: chainResult.globalChainValid,
        totalEntriesChecked: chainResult.totalEntriesChecked,
        brokenEntries: chainResult.brokenEntries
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
