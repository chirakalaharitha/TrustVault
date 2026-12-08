import { v4 as uuidv4 } from 'uuid';
import { runInTransaction } from '../config/db.js';
import { AuditLog } from '../models/AuditLog.js';
import { AuditChainHead } from '../models/AuditChainHead.js';
import { computeAuditRecordHash, GENESIS_PREVIOUS_HASH } from '../utils/canonicalHash.js';

const CHAIN_HEAD_ID = 'GLOBAL_AUDIT_CHAIN';

// Serialize audit appends inside this Node process to preserve strict monotonic sequence order
let writeQueue = Promise.resolve();

function enqueueAuditWrite(task) {
  const next = writeQueue.then(task, task);
  writeQueue = next.catch(() => {});
  return next;
}

async function appendAuditWithSession(
  { actorId = null, action, documentId = null, targetUserId = null, metadata = {} },
  session
) {
  const maxAttempts = 5;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const queryOpts = session ? { session } : {};

    let head = await AuditChainHead.findById(CHAIN_HEAD_ID, null, queryOpts);
    if (!head) {
      const latestLog = await AuditLog.findOne({}, null, { ...queryOpts, sort: { sequence: -1 } });
      const initialSeq = latestLog ? latestLog.sequence : 0;
      const initialHash = latestLog ? latestLog.currentHash : GENESIS_PREVIOUS_HASH;

      try {
        const created = await AuditChainHead.create(
          [{ _id: CHAIN_HEAD_ID, sequence: initialSeq, lastHash: initialHash }],
          queryOpts
        );
        head = created[0];
      } catch (err) {
        if (err.code === 11000) {
          head = await AuditChainHead.findById(CHAIN_HEAD_ID, null, queryOpts);
        } else {
          throw err;
        }
      }
    }

    const nextSequence = head.sequence + 1;
    const previousHash = head.lastHash;
    const auditId = uuidv4();
    const timestamp = new Date();
    const safeMetadata = metadata && typeof metadata === 'object' ? metadata : {};

    const currentHash = computeAuditRecordHash({
      auditId,
      sequence: nextSequence,
      actorId,
      action,
      documentId,
      targetUserId,
      timestamp,
      metadata: safeMetadata,
      previousHash
    });

    // Optimistic compare-and-swap on AuditChainHead protects against concurrent multi-instance writes
    const updatedHead = await AuditChainHead.findOneAndUpdate(
      { _id: CHAIN_HEAD_ID, sequence: head.sequence, lastHash: head.lastHash },
      { $set: { sequence: nextSequence, lastHash: currentHash } },
      { ...queryOpts, new: true }
    );

    if (!updatedHead) {
      if (attempt < maxAttempts) continue;
      throw new Error('Failed to acquire atomic audit chain head lock after retries.');
    }

    const [createdLog] = await AuditLog.create(
      [
        {
          auditId,
          sequence: nextSequence,
          actorId,
          action,
          documentId,
          targetUserId,
          timestamp,
          metadata: safeMetadata,
          previousHash,
          currentHash
        }
      ],
      queryOpts
    );

    return createdLog;
  }
}

/**
 * Append a single tamper-evident, hash-chained audit record.
 * Uses process serialization + atomic AuditChainHead CAS + MongoDB transaction when supported.
 */
export async function recordAuditEvent(payload, externalSession = null) {
  return enqueueAuditWrite(async () => {
    if (externalSession) {
      return appendAuditWithSession(payload, externalSession);
    }
    return runInTransaction((txSession) => appendAuditWithSession(payload, txSession));
  });
}

/**
 * Verify hash-chain integrity across all audit entries (or verify a specific document's entries
 * while also checking the global chain integrity without leaking foreign document metadata).
 */
export async function verifyAuditChain({ documentObjectId = null } = {}) {
  const allEntries = await AuditLog.find({}).sort({ sequence: 1 }).lean();

  let globalChainValid = true;
  let documentChainValid = true;
  let expectedSequence = 1;
  let expectedPrevHash = GENESIS_PREVIOUS_HASH;
  const brokenEntries = [];
  const perEntryVerification = new Map();

  for (const entry of allEntries) {
    const sequenceValid = entry.sequence === expectedSequence;
    const linkValid = entry.previousHash === expectedPrevHash;
    const recomputedHash = computeAuditRecordHash({
      auditId: entry.auditId,
      sequence: entry.sequence,
      actorId: entry.actorId,
      action: entry.action,
      documentId: entry.documentId,
      targetUserId: entry.targetUserId,
      timestamp: entry.timestamp,
      metadata: entry.metadata,
      previousHash: entry.previousHash
    });
    const hashValid = recomputedHash === entry.currentHash;
    const entryValid = sequenceValid && linkValid && hashValid;

    if (!entryValid) {
      globalChainValid = false;
      const isTargetDoc =
        documentObjectId && entry.documentId && entry.documentId.toString() === documentObjectId.toString();

      if (!documentObjectId || isTargetDoc) {
        if (isTargetDoc) documentChainValid = false;
        brokenEntries.push({
          auditId: entry.auditId,
          sequence: entry.sequence,
          sequenceValid,
          linkValid,
          hashValid
        });
      }
    }

    perEntryVerification.set(entry.auditId, {
      entryValid,
      sequenceValid,
      linkValid,
      hashValid
    });

    expectedSequence = entry.sequence + 1;
    expectedPrevHash = entry.currentHash;
  }

  const documentEntriesCount = documentObjectId
    ? allEntries.filter(
        (e) => e.documentId && e.documentId.toString() === documentObjectId.toString()
      ).length
    : allEntries.length;

  return {
    valid: documentObjectId ? documentChainValid && globalChainValid : globalChainValid,
    globalChainValid,
    documentChainValid: documentObjectId ? documentChainValid : globalChainValid,
    totalEntriesChecked: allEntries.length,
    documentEntriesChecked: documentEntriesCount,
    brokenEntries,
    perEntryVerification
  };
}
