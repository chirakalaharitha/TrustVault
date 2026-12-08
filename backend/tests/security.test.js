import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { MongoMemoryServer } from 'mongodb-memory-server';
import fs from 'fs/promises';
import path from 'path';
import os from 'os';

process.env.NODE_ENV = 'test';
process.env.STORAGE_PROVIDER = 'local_private';
process.env.JWT_SECRET = 'vitest-super-secret-jwt-key-at-least-32-chars';

const tempStorageDir = path.join(os.tmpdir(), `trustvault-test-vault-${Date.now()}`);
process.env.LOCAL_PRIVATE_STORAGE_DIR = tempStorageDir;

const { connectDB, disconnectDB } = await import('../src/config/db.js');
const { createApp } = await import('../src/app.js');
const { User } = await import('../src/models/User.js');
const { Document } = await import('../src/models/Document.js');
const { Share } = await import('../src/models/Share.js');
const { AuditLog } = await import('../src/models/AuditLog.js');
const { AuditChainHead } = await import('../src/models/AuditChainHead.js');
const { RevokedToken } = await import('../src/models/RevokedToken.js');

const PDF_BUFFER = Buffer.from('%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\ntrailer\n<< /Root 1 0 R >>\n%%EOF\n');
const TXT_BUFFER = Buffer.from('Confidential M&A Integration Plan - Strictly Private');

let mongoServer;
let app;

async function registerUser({ name, email, password = 'Password123!' }) {
  const res = await request(app).post('/api/auth/register').send({ name, email, password });
  expect(res.status).toBe(201);
  return { user: res.body.user, token: res.body.token };
}

async function uploadSampleFile(token, filename, buffer, mimeType) {
  const res = await request(app)
    .post('/api/documents/upload')
    .set('Authorization', `Bearer ${token}`)
    .attach('file', buffer, { filename, contentType: mimeType });
  expect(res.status).toBe(201);
  return res.body.document;
}

describe('TrustVault Mandatory Security & Access Control Suite', () => {
  beforeAll(async () => {
    mongoServer = await MongoMemoryServer.create();
    await connectDB(mongoServer.getUri());
    app = createApp();
  });

  beforeEach(async () => {
    await Promise.all([
      User.deleteMany({}),
      Document.deleteMany({}),
      Share.deleteMany({}),
      AuditLog.collection.deleteMany({}),
      AuditChainHead.deleteMany({}),
      RevokedToken.deleteMany({})
    ]);
  });

  afterAll(async () => {
    await disconnectDB();
    if (mongoServer) {
      await mongoServer.stop();
    }
    await fs.rm(tempStorageDir, { recursive: true, force: true });
  });

  it('enforces authentication, prevents duplicate/role-escalation registration, and revokes tokens on logout', async () => {
    // Unauthenticated access rejected with 401
    const unauth = await request(app).get('/api/documents/my-documents');
    expect(unauth.status).toBe(401);

    // Attempt mass-assignment of role: 'Admin' during registration
    const reg = await request(app).post('/api/auth/register').send({
      name: 'Alice Owner',
      email: 'alice@trustvault.test',
      password: 'Password123!',
      role: 'Admin'
    });
    expect(reg.status).toBe(201);
    expect(reg.body.user.role).toBe('User');

    // Duplicate account prevented
    const dup = await request(app).post('/api/auth/register').send({
      name: 'Alice Duplicate',
      email: 'alice@trustvault.test',
      password: 'Password123!'
    });
    expect(dup.status).toBe(409);

    const token = reg.body.token;
    const meBefore = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${token}`);
    expect(meBefore.status).toBe(200);

    // Logout immediately revokes token server-side
    const logoutRes = await request(app)
      .post('/api/auth/logout')
      .set('Authorization', `Bearer ${token}`);
    expect(logoutRes.status).toBe(200);

    const meAfter = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${token}`);
    expect(meAfter.status).toBe(401);
  });

  it('rejects spoofed MIME/magic-byte uploads and path-traversal filenames', async () => {
    const alice = await registerUser({ name: 'Alice', email: 'alice@test.com' });

    // Executable/HTML disguised with .pdf extension and application/pdf MIME
    const spoofed = await request(app)
      .post('/api/documents/upload')
      .set('Authorization', `Bearer ${alice.token}`)
      .attach('file', Buffer.from('<script>alert(1)</script>'), {
        filename: '../../evil.pdf',
        contentType: 'application/pdf'
      });
    expect(spoofed.status).toBe(400);
    expect(spoofed.body.code).toBe('INVALID_FILE');
  });

  it('enforces VIEW vs DOWNLOAD permissions, private defaults, immediate revocation, and owner-only controls', async () => {
    const userA = await registerUser({ name: 'User A', email: 'usera@test.com' });
    const userB = await registerUser({ name: 'User B', email: 'userb@test.com' });
    const userC = await registerUser({ name: 'User C', email: 'userc@test.com' });

    // USER A uploads Doc 1 (PDF) and Doc 2 (TXT)
    const doc1 = await uploadSampleFile(userA.token, 'board-pack.pdf', PDF_BUFFER, 'application/pdf');
    const doc2 = await uploadSampleFile(userA.token, 'acquisition.txt', TXT_BUFFER, 'text/plain');

    // Private by default: User B cannot view or download unshared Doc 1
    expect(
      (await request(app).get(`/api/documents/${doc1.id}/view`).set('Authorization', `Bearer ${userB.token}`)).status
    ).toBe(403);
    expect(
      (await request(app).get(`/api/documents/${doc1.id}/download`).set('Authorization', `Bearer ${userB.token}`)).status
    ).toBe(403);

    // USER A shares Doc 1 with USER B (VIEW) and Doc 2 with USER C (DOWNLOAD)
    const shareBRes = await request(app)
      .post('/api/shares')
      .set('Authorization', `Bearer ${userA.token}`)
      .send({ documentId: doc1.id, recipientEmail: 'userb@test.com', permission: 'VIEW' });
    expect(shareBRes.status).toBe(201);
    const shareBId = shareBRes.body.share.id;

    const shareCRes = await request(app)
      .post('/api/shares')
      .set('Authorization', `Bearer ${userA.token}`)
      .send({ documentId: doc2.id, recipientEmail: 'userc@test.com', permission: 'DOWNLOAD' });
    expect(shareCRes.status).toBe(201);

    // USER B: Can view Doc 1, CANNOT download Doc 1, CANNOT access Doc 2
    const bViewDoc1 = await request(app)
      .get(`/api/documents/${doc1.id}/view`)
      .set('Authorization', `Bearer ${userB.token}`);
    expect(bViewDoc1.status).toBe(200);
    expect(bViewDoc1.headers['content-disposition']).toContain('inline');

    const bDownloadDoc1 = await request(app)
      .get(`/api/documents/${doc1.id}/download`)
      .set('Authorization', `Bearer ${userB.token}`);
    expect(bDownloadDoc1.status).toBe(403);

    const bViewDoc2 = await request(app)
      .get(`/api/documents/${doc2.id}/view`)
      .set('Authorization', `Bearer ${userB.token}`);
    expect(bViewDoc2.status).toBe(403);

    // USER C: Can view AND download Doc 2, CANNOT access Doc 1
    const cViewDoc2 = await request(app)
      .get(`/api/documents/${doc2.id}/view`)
      .set('Authorization', `Bearer ${userC.token}`);
    expect(cViewDoc2.status).toBe(200);

    const cDownloadDoc2 = await request(app)
      .get(`/api/documents/${doc2.id}/download`)
      .set('Authorization', `Bearer ${userC.token}`);
    expect(cDownloadDoc2.status).toBe(200);
    expect(cDownloadDoc2.headers['content-disposition']).toContain('attachment');

    const cViewDoc1 = await request(app)
      .get(`/api/documents/${doc1.id}/view`)
      .set('Authorization', `Bearer ${userC.token}`);
    expect(cViewDoc1.status).toBe(403);

    // OWNER CONTROL: USER B attempts IDOR share, permission update, revoke, and delete on Doc 1
    const bTryShare = await request(app)
      .post('/api/shares')
      .set('Authorization', `Bearer ${userB.token}`)
      .send({ documentId: doc1.id, recipientEmail: 'userc@test.com', permission: 'DOWNLOAD' });
    expect(bTryShare.status).toBe(403);

    const bTryUpdate = await request(app)
      .patch(`/api/shares/${shareBId}`)
      .set('Authorization', `Bearer ${userB.token}`)
      .send({ permission: 'DOWNLOAD' });
    expect(bTryUpdate.status).toBe(403);

    const bTryRevoke = await request(app)
      .delete(`/api/shares/${shareBId}`)
      .set('Authorization', `Bearer ${userB.token}`);
    expect(bTryRevoke.status).toBe(403);

    const bTryDelete = await request(app)
      .delete(`/api/documents/${doc1.id}`)
      .set('Authorization', `Bearer ${userB.token}`);
    expect(bTryDelete.status).toBe(403);

    // IMMEDIATE REVOCATION: USER A revokes USER B's access
    const revokeRes = await request(app)
      .delete(`/api/shares/${shareBId}`)
      .set('Authorization', `Bearer ${userA.token}`);
    expect(revokeRes.status).toBe(200);

    // USER B immediately loses access to previously working document ID and routes
    const bViewAfterRevoke = await request(app)
      .get(`/api/documents/${doc1.id}/view`)
      .set('Authorization', `Bearer ${userB.token}`);
    expect(bViewAfterRevoke.status).toBe(403);

    const bMetaAfterRevoke = await request(app)
      .get(`/api/documents/${doc1.id}`)
      .set('Authorization', `Bearer ${userB.token}`);
    expect(bMetaAfterRevoke.status).toBe(403);

    // ID Guessing returns 404
    const guessedId = await request(app)
      .get('/api/documents/00000000-0000-4000-8000-000000000000/view')
      .set('Authorization', `Bearer ${userB.token}`);
    expect(guessedId.status).toBe(404);
  });

  it('creates exactly one audit entry per security event, records failed attempts, blocks audit mutation APIs, and detects hash tampering', async () => {
    const userA = await registerUser({ name: 'User A', email: 'audita@test.com' });
    const userB = await registerUser({ name: 'User B', email: 'auditb@test.com' });

    const doc = await uploadSampleFile(userA.token, 'audit-target.pdf', PDF_BUFFER, 'application/pdf');

    // Share -> Update Permission -> View -> Failed Download -> Revoke
    const shareRes = await request(app)
      .post('/api/shares')
      .set('Authorization', `Bearer ${userA.token}`)
      .send({ documentId: doc.id, recipientEmail: 'auditb@test.com', permission: 'VIEW' });
    const shareId = shareRes.body.share.id;

    await request(app)
      .patch(`/api/shares/${shareId}`)
      .set('Authorization', `Bearer ${userA.token}`)
      .send({ permission: 'DOWNLOAD' });

    await request(app)
      .patch(`/api/shares/${shareId}`)
      .set('Authorization', `Bearer ${userA.token}`)
      .send({ permission: 'VIEW' });

    await request(app)
      .get(`/api/documents/${doc.id}/view`)
      .set('Authorization', `Bearer ${userB.token}`);

    // Unauthorized download by VIEW-only User B
    const deniedDownload = await request(app)
      .get(`/api/documents/${doc.id}/download`)
      .set('Authorization', `Bearer ${userB.token}`);
    expect(deniedDownload.status).toBe(403);

    await request(app)
      .delete(`/api/shares/${shareId}`)
      .set('Authorization', `Bearer ${userA.token}`);

    // User B cannot view User A's document audit history
    const bAuditTry = await request(app)
      .get(`/api/audit/documents/${doc.id}`)
      .set('Authorization', `Bearer ${userB.token}`);
    expect(bAuditTry.status).toBe(403);

    // Owner User A inspects document audit history
    const auditRes = await request(app)
      .get(`/api/audit/documents/${doc.id}`)
      .set('Authorization', `Bearer ${userA.token}`);
    expect(auditRes.status).toBe(200);
    expect(auditRes.body.verification.valid).toBe(true);

    const actions = auditRes.body.logs.map((l) => l.action);
    expect(actions.filter((a) => a === 'UPLOAD')).toHaveLength(1);
    expect(actions.filter((a) => a === 'SHARE')).toHaveLength(1);
    expect(actions.filter((a) => a === 'PERMISSION_UPDATE')).toHaveLength(2);
    expect(actions.filter((a) => a === 'VIEW')).toHaveLength(1);
    expect(actions.filter((a) => a === 'REVOKE')).toHaveLength(1);
    // 1 failed download + 1 failed audit-log access attempt = 2 FAILED_ACCESS_ATTEMPT events
    expect(actions.filter((a) => a === 'FAILED_ACCESS_ATTEMPT')).toHaveLength(2);

    // Verify endpoint confirms intact chain
    const verifyOk = await request(app)
      .get(`/api/audit/verify/${doc.id}`)
      .set('Authorization', `Bearer ${userA.token}`);
    expect(verifyOk.status).toBe(200);
    expect(verifyOk.body.verification.valid).toBe(true);

    // Verify no edit or delete API routes exist for audit logs
    const firstAuditId = auditRes.body.logs[0].auditId;
    expect(
      (await request(app).delete(`/api/audit/${firstAuditId}`).set('Authorization', `Bearer ${userA.token}`)).status
    ).toBe(404);
    expect(
      (await request(app).patch(`/api/audit/${firstAuditId}`).set('Authorization', `Bearer ${userA.token}`)).status
    ).toBe(404);

    // Verify Mongoose ODM blocks updates/deletes on AuditLog
    await expect(AuditLog.updateOne({ auditId: firstAuditId }, { $set: { action: 'VIEW' } })).rejects.toThrow(
      /append-only/
    );
    await expect(AuditLog.deleteOne({ auditId: firstAuditId })).rejects.toThrow(/append-only/);

    // Simulate privileged out-of-band DB tampering directly on raw Mongo collection
    await AuditLog.collection.updateOne(
      { auditId: firstAuditId },
      { $set: { action: 'DELETE' } }
    );

    const verifyTampered = await request(app)
      .get(`/api/audit/verify/${doc.id}`)
      .set('Authorization', `Bearer ${userA.token}`);
    expect(verifyTampered.status).toBe(200);
    expect(verifyTampered.body.verification.valid).toBe(false);
    expect(verifyTampered.body.verification.documentChainValid).toBe(false);
    expect(verifyTampered.body.verification.brokenEntries.length).toBeGreaterThanOrEqual(1);
  });

  it('enforces document deletion cleanup, list isolation, health check, and Admin RBAC', async () => {
    const health = await request(app).get('/api/health');
    expect(health.status).toBe(200);
    expect(health.body.status).toBe('healthy');

    const userA = await registerUser({ name: 'Owner A', email: 'ownera@test.com' });
    const userB = await registerUser({ name: 'Recipient B', email: 'recipb@test.com' });

    // Provision an Admin directly in DB (never possible via public register endpoint)
    const bcrypt = (await import('bcryptjs')).default;
    const adminUser = await User.create({
      name: 'Sec Admin',
      email: 'admin@test.com',
      passwordHash: await bcrypt.hash('AdminPass123!', 8),
      role: 'Admin'
    });
    const adminLogin = await request(app)
      .post('/api/auth/login')
      .send({ email: 'admin@test.com', password: 'AdminPass123!' });
    expect(adminLogin.status).toBe(200);
    const adminToken = adminLogin.body.token;

    const doc = await uploadSampleFile(userA.token, 'delete-me.txt', TXT_BUFFER, 'text/plain');
    await request(app)
      .post('/api/shares')
      .set('Authorization', `Bearer ${userA.token}`)
      .send({ documentId: doc.id, recipientEmail: 'recipb@test.com', permission: 'DOWNLOAD' });

    // Server-filtered list checks
    const aDocs = await request(app)
      .get('/api/documents/my-documents')
      .set('Authorization', `Bearer ${userA.token}`);
    expect(aDocs.body.documents).toHaveLength(1);

    const bDocs = await request(app)
      .get('/api/documents/my-documents')
      .set('Authorization', `Bearer ${userB.token}`);
    expect(bDocs.body.documents).toHaveLength(0);

    const bSharedWithMe = await request(app)
      .get('/api/documents/shared-with-me')
      .set('Authorization', `Bearer ${userB.token}`);
    expect(bSharedWithMe.body.documents).toHaveLength(1);

    // Ordinary user blocked from Admin routes
    const userAdminTry = await request(app)
      .get('/api/admin/overview')
      .set('Authorization', `Bearer ${userA.token}`);
    expect(userAdminTry.status).toBe(403);

    // Admin can inspect system overview and audit logs
    const adminOverview = await request(app)
      .get('/api/admin/overview')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(adminOverview.status).toBe(200);
    expect(adminOverview.body.overview.auditIntegrity.valid).toBe(true);

    // Owner deletes document
    const delRes = await request(app)
      .delete(`/api/documents/${doc.id}`)
      .set('Authorization', `Bearer ${userA.token}`);
    expect(delRes.status).toBe(200);

    // Subsequent view/download return 404
    expect(
      (await request(app).get(`/api/documents/${doc.id}/view`).set('Authorization', `Bearer ${userB.token}`)).status
    ).toBe(404);
    expect(
      (await request(app).get(`/api/documents/${doc.id}/download`).set('Authorization', `Bearer ${userA.token}`)).status
    ).toBe(404);

    // DELETE event recorded in immutable audit logs
    const deleteLogs = await AuditLog.find({ action: 'DELETE' }).lean();
    expect(deleteLogs).toHaveLength(1);
    expect(deleteLogs[0].metadata.documentUid).toBe(doc.id);
  });

  it('audits logout, enforces profile mass-assignment protection, rotates sessions on password change, and preserves hash chain under concurrency', async () => {
    const user = await registerUser({ name: 'Carol User', email: 'carol@test.com' });

    // Attempt role escalation via profile update
    const profRes = await request(app)
      .patch('/api/auth/profile')
      .set('Authorization', `Bearer ${user.token}`)
      .send({ name: 'Carol Updated', role: 'Admin' });
    expect(profRes.status).toBe(200);
    expect(profRes.body.user.name).toBe('Carol Updated');
    expect(profRes.body.user.role).toBe('User');

    // Change password and verify old token is immediately invalidated via tokenVersion
    const pwRes = await request(app)
      .post('/api/auth/change-password')
      .set('Authorization', `Bearer ${user.token}`)
      .send({ currentPassword: 'Password123!', newPassword: 'NewPassword456!' });
    expect(pwRes.status).toBe(200);
    const freshToken = pwRes.body.token;
    expect(freshToken).toBeTruthy();

    const oldTokenCheck = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${user.token}`);
    expect(oldTokenCheck.status).toBe(401);

    const freshTokenCheck = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${freshToken}`);
    expect(freshTokenCheck.status).toBe(200);

    // Search, type filter, and pagination on my-documents
    await uploadSampleFile(freshToken, 'alpha-contract.pdf', PDF_BUFFER, 'application/pdf');
    await uploadSampleFile(freshToken, 'beta-notes.txt', TXT_BUFFER, 'text/plain');
    await uploadSampleFile(freshToken, 'gamma-notes.txt', TXT_BUFFER, 'text/plain');

    const pdfOnly = await request(app)
      .get('/api/documents/my-documents?type=pdf&search=alpha')
      .set('Authorization', `Bearer ${freshToken}`);
    expect(pdfOnly.status).toBe(200);
    expect(pdfOnly.body.documents).toHaveLength(1);
    expect(pdfOnly.body.documents[0].originalName).toBe('alpha-contract.pdf');

    const pageOne = await request(app)
      .get('/api/documents/my-documents?page=1&limit=2')
      .set('Authorization', `Bearer ${freshToken}`);
    expect(pageOne.status).toBe(200);
    expect(pageOne.body.documents).toHaveLength(2);
    expect(pageOne.body.pagination.total).toBe(3);
    expect(pageOne.body.pagination.totalPages).toBe(2);

    // Concurrent audit writes via parallel view requests must keep strict monotonic SHA-256 chain
    const docId = pdfOnly.body.documents[0].id;
    const views = await Promise.all(
      Array.from({ length: 8 }, () =>
        request(app)
          .get(`/api/documents/${docId}/view`)
          .set('Authorization', `Bearer ${freshToken}`)
      )
    );
    views.forEach((v) => expect(v.status).toBe(200));

    // Logout must record LOGOUT audit event
    const logoutRes = await request(app)
      .post('/api/auth/logout')
      .set('Authorization', `Bearer ${freshToken}`);
    expect(logoutRes.status).toBe(200);

    const logoutLogs = await AuditLog.find({ action: 'LOGOUT' }).lean();
    expect(logoutLogs).toHaveLength(1);

    const { verifyAuditChain } = await import('../src/services/auditService.js');
    const chain = await verifyAuditChain();
    expect(chain.globalChainValid).toBe(true);
    expect(chain.brokenEntries).toHaveLength(0);
  });
});
