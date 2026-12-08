import crypto from 'crypto';
import { env } from '../config/env.js';

export const GENESIS_PREVIOUS_HASH = '0'.repeat(64);

/**
 * Recursively sort object keys to guarantee canonical deterministic JSON serialization.
 */
export function canonicalizeValue(value) {
  if (value === null || value === undefined) {
    return null;
  }
  if (value instanceof Date) {
    return value.toISOString();
  }
  if (Array.isArray(value)) {
    return value.map((item) => canonicalizeValue(item));
  }
  if (typeof value === 'object') {
    if (typeof value.toHexString === 'function') {
      return value.toHexString();
    }
    const sorted = {};
    const keys = Object.keys(value).sort();
    for (const key of keys) {
      const val = value[key];
      if (val !== undefined) {
        sorted[key] = canonicalizeValue(val);
      }
    }
    return sorted;
  }
  return value;
}

export function canonicalSerialize(payload) {
  return JSON.stringify(canonicalizeValue(payload));
}

export function computeAuditRecordHash({
  auditId,
  sequence,
  actorId,
  action,
  documentId,
  targetUserId,
  timestamp,
  metadata,
  previousHash
}) {
  const canonicalPayload = canonicalSerialize({
    namespace: env.auditHashNamespace,
    auditId,
    sequence,
    actorId: actorId ? actorId.toString() : null,
    action,
    documentId: documentId ? documentId.toString() : null,
    targetUserId: targetUserId ? targetUserId.toString() : null,
    timestamp: timestamp instanceof Date ? timestamp.toISOString() : new Date(timestamp).toISOString(),
    metadata: metadata || {},
    previousHash
  });

  return crypto.createHash('sha256').update(canonicalPayload, 'utf8').digest('hex');
}
