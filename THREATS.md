# TrustVault Threat Model (`THREATS.md`)

This document analyzes the assets, trust boundaries, threat actors, and primary security threats against **TrustVault**, mapping each threat to its server-side mitigation, implementation location, automated security test, and residual risk.

---

## Assets
1. **Confidential Documents (Bytes & Metadata):** User-uploaded PDF, DOC, DOCX, TXT, PNG, and JPG files stored in Cloudinary (`type: 'authenticated'`) and metadata in MongoDB (`Document`).
2. **User Credentials & Sessions:** Bcrypt-hashed passwords (`User.passwordHash`), signed JWTs (`jti`, `tokenVersion`), `HttpOnly` session cookies, and server-side revocation records (`RevokedToken`).
3. **Authorization & Sharing State:** Document ownership (`Document.ownerId`) and live active/revoked permission records (`Share.permission`, `Share.status`).
4. **Tamper-Evident Audit Ledger:** Append-only SHA-256 hash-chained `AuditLog` entries and `AuditChainHead` state.
5. **Cloud Infrastructure Secrets:** `JWT_SECRET`, `MONGODB_URI`, and `CLOUDINARY_API_SECRET`.

## Trust Boundaries
1. **Browser Client <-> Express API (`HTTPS` + `CORS` + `Cookie/Bearer`):** Untrusted boundary. All client input, query parameters, JWTs, filenames, MIME headers, and UI permission states are treated as untrusted and re-validated on the server.
2. **Express Authorization Layer <-> Private Storage (`Cloudinary Authenticated` / `local_private`):** Only the backend holds storage credentials and generates short-lived (30s) server-only signed download URLs; bytes are streamed through Express after MongoDB permission checks pass.
3. **Application Layer <-> MongoDB Atlas:** Application enforces append-only Mongoose hooks and atomic `AuditChainHead` compare-and-swap updates inside transactions; production Atlas deployment should enforce least-privilege DB roles.

## Threat Actors
1. **External Unauthenticated Attacker:** Attempts brute-force logins, ID guessing, unauthenticated API access, or direct cloud storage URL enumeration.
2. **Malicious Registered User / Recipient (Insider):** Legitimate account holder (User B) attempting IDOR, role escalation, `VIEW`-to-`DOWNLOAD` bypass, or post-revocation replay against User A's documents.
3. **Privileged Infrastructure / DBA Insider:** Adversary with direct database write access attempting to alter historical audit logs.

---

## Attack Scenarios & Mitigations

## 1. Insecure Direct Object Reference (IDOR)
- **Attack Scenario:** User B logs in as a legitimate user and substitutes User A's document ID or share ID in API calls (`GET /api/documents/:id/view`, `PATCH /api/shares/:id`, `DELETE /api/documents/:id`).
- **How TrustVault Prevents It:** Every document and share request passes through centralized server-side authorization (`authorizeDocumentAccess` and `authorizeOwnerOrAdmin`). Identity is derived exclusively from the verified JWT + live MongoDB `User` record (`req.user._id`), never from client-supplied user/owner IDs.
- **Backend Implementation:** `backend/src/services/authorizationService.js`, `backend/src/controllers/shareController.js`, `backend/src/controllers/documentController.js`.
- **Automated Test:** `security.test.js` — *"enforces VIEW vs DOWNLOAD permissions, private defaults, immediate revocation, and owner-only controls"* (User B attempts to view, download, share, update, revoke, and delete User A's documents; all fail with `403`).
- **Remaining Limitation:** None at the application API layer; relies on MongoDB authorization checks remaining intact.

## 2. Document ID Guessing / Enumeration
- **Attack Scenario:** An attacker iterates sequential integers or predictable MongoDB ObjectIDs to probe for confidential files.
- **How TrustVault Prevents It:** Every document and share receives a cryptographically random UUID v4 (`documentUid`, `shareUid`). Endpoints reject non-UUIDv4 identifiers and return uniform `404 Document not found` responses without leaking existence, while recording `FAILED_ACCESS_ATTEMPT` audit events.
- **Backend Implementation:** `backend/src/models/Document.js` (`documentUid`), `backend/src/services/authorizationService.js` (`isValidUuid`).
- **Automated Test:** `security.test.js` — guessed UUID `00000000-0000-4000-8000-000000000000` returns `404`.
- **Remaining Limitation:** Probing valid UUIDs is computationally infeasible ($2^{122}$ entropy), though sustained probing requires rate limiting (enforced via `apiRateLimiter`).

## 3. Unauthorized API Access
- **Attack Scenario:** An unauthenticated client calls protected endpoints directly via `curl` or Postman, or accesses Admin endpoints with an ordinary `'User'` token.
- **How TrustVault Prevents It:** Global `authenticate` middleware verifies JWT signature, checks server-side `RevokedToken` collection, and loads the live user from MongoDB. Admin routes additionally enforce `requireRole('Admin')`.
- **Backend Implementation:** `backend/src/middleware/authMiddleware.js`, `backend/src/routes/*.js`.
- **Automated Test:** `security.test.js` — unauthenticated request returns `401`; non-admin request to `/api/admin/*` returns `403`.
- **Remaining Limitation:** Relies on `JWT_SECRET` confidentiality.

## 4. Permission Escalation (Role & Share Scope)
- **Attack Scenario:** (a) User submits `"role": "Admin"` during `/api/auth/register`. (b) A `VIEW`-only recipient tries to escalate or use a privilege they weren't granted.
- **How TrustVault Prevents It:** Registration ignores client-supplied `role` and hardcodes `role: 'User'`. Share modifications are restricted strictly to the document owner or Admin (`authorizeOwnerOrAdmin`), and `VIEW` recipients cannot re-share or download.
- **Backend Implementation:** `backend/src/controllers/authController.js` (`register`), `backend/src/services/authorizationService.js`.
- **Automated Test:** `security.test.js` — registering with `role: 'Admin'` produces `role: 'User'`; User B cannot update their own share from `VIEW` to `DOWNLOAD`.
- **Remaining Limitation:** Admin accounts must be provisioned out-of-band via `npm run db:init` or direct DB administration.

## 5. Download Bypass (VIEW-Only Enforcement)
- **Attack Scenario:** A recipient granted `VIEW` permission inspects browser network traffic or manually calls `GET /api/documents/:id/download` to export the file.
- **How TrustVault Prevents It:** View and download are separated into distinct authenticated endpoints (`/view` vs `/download`). `authorizeDocumentAccess` explicitly checks `requestedAction === 'DOWNLOAD'` against `share.permission === 'DOWNLOAD'` on the server, returning `403 DOWNLOAD_FORBIDDEN` and logging `FAILED_ACCESS_ATTEMPT` for `VIEW`-only shares.
- **Backend Implementation:** `backend/src/services/authorizationService.js`, `backend/src/controllers/documentController.js`.
- **Automated Test:** `security.test.js` — User B with `VIEW` receives `200` on `/view` and `403` on `/download`.
- **Remaining Limitation:** Any data rendered in a user's browser for viewing can inherently be captured via OS screenshots or browser DevTools memory inspection; DRM-level screen capture prevention is outside standard web browser capabilities.

## 6. Revocation Bypass
- **Attack Scenario:** After an owner revokes access, the former recipient replays their existing JWT or re-requests the document endpoint expecting cached permissions to succeed.
- **How TrustVault Prevents It:** Permissions are **never** embedded in JWT claims and **never** cached in memory. Every `/view`, `/download`, and metadata request queries `Share.findOne({ documentId, recipientId, status: 'ACTIVE' })` live in MongoDB. Revocation immediately sets `status = 'REVOKED'`.
- **Backend Implementation:** `backend/src/controllers/shareController.js` (`revokeShare`), `backend/src/services/authorizationService.js`.
- **Automated Test:** `security.test.js` — User A revokes User B's share; User B's immediate next `/view` and metadata requests return `403`.
- **Remaining Limitation:** If a client previously downloaded a file while holding `DOWNLOAD` permission, local copies already saved on the recipient's device cannot be remotely deleted.

## 7. Stale Links & Cloud Storage Exposure
- **Attack Scenario:** A user bookmarks a direct cloud storage URL or reuses an old application URL after revocation or deletion.
- **How TrustVault Prevents It:** Files are stored in Cloudinary using `type: 'authenticated'` (or isolated `local_private` outside webroot in dev/test). No permanent public URL is ever generated or sent to the frontend. Even internal backend signed URLs have a 30-second TTL and are consumed exclusively server-side; all client access goes through `/api/documents/:id/view` or `/download`.
- **Backend Implementation:** `backend/src/config/storage.js`, `backend/src/controllers/documentController.js`.
- **Automated Test:** `security.test.js` — document responses contain no `storageKey` or URL; previously working `/api/documents/:id/view` fails with `403` after revocation and `404` after deletion.
- **Remaining Limitation:** Relies on Cloudinary account security and keeping `CLOUDINARY_API_SECRET` confidential.

## 8. Owner Impersonation & Mass Assignment
- **Attack Scenario:** An attacker sends `ownerId`, `actorId`, or `status` in JSON request bodies to hijack ownership or manipulate shares.
- **How TrustVault Prevents It:** Ownership is always assigned server-side (`ownerId: req.user._id`) and validated with `express-validator` whitelisted fields. Authorization always compares `document.ownerId` from MongoDB against `req.user._id`.
- **Backend Implementation:** `backend/src/controllers/documentController.js`, `backend/src/validators/shareValidators.js`, `backend/src/services/authorizationService.js`.
- **Automated Test:** `security.test.js` — User B attempting to share, update, revoke, or delete User A's document fails with `403`.
- **Remaining Limitation:** None in application code.

## 9. Audit Log Tampering
- **Attack Scenario:** A malicious insider or compromised application route attempts to edit, forge, or delete audit history to hide unauthorized access.
- **How TrustVault Prevents It:**
  1. Zero update/delete REST APIs exist for audit logs.
  2. Mongoose schema hooks block `updateOne`, `updateMany`, `findOneAndUpdate`, `deleteOne`, `deleteMany`, `findOneAndDelete`, and `replaceOne`.
  3. Every audit record is deterministically serialized (`canonicalSerialize`) and SHA-256 hash-chained (`previousHash` -> `currentHash`) with monotonic `sequence` numbers.
  4. `verifyAuditChain` recomputes every hash and link to detect out-of-band modifications.
- **Backend Implementation:** `backend/src/models/AuditLog.js`, `backend/src/utils/canonicalHash.js`, `backend/src/services/auditService.js`.
- **Automated Test:** `security.test.js` — Mongoose update/delete throws error; API `PATCH`/`DELETE /api/audit/:id` returns `404`; direct raw MongoDB `AuditLog.collection.updateOne(...)` causes `GET /api/audit/verify/:documentId` to return `valid: false`.
- **Remaining Limitation:** Hash chaining alone is **tamper-evident**, not tamper-proof against a privileged DBA who has full write access to MongoDB and can rewrite all subsequent records and `AuditChainHead` from the point of modification onward. Stronger protection requires shipping signed chain-head anchors / WORM logs to an external immutable store (e.g., AWS S3 Object Lock, append-only syslog/SIEM, or periodic HMAC/public-key notarization).

## 10. Brute-Force Login Attacks
- **Attack Scenario:** An attacker performs credential stuffing or automated password guessing against `/api/auth/login`.
- **How TrustVault Prevents It:** `loginRateLimiter` restricts login attempts per IP window (`10` attempts per `15` minutes in production), passwords use `bcrypt` with cost factor `12`, and failed logins emit `FAILED_ACCESS_ATTEMPT` audit events.
- **Backend Implementation:** `backend/src/middleware/rateLimiter.js`, `backend/src/controllers/authController.js`.
- **Automated Test:** `rateLimiter` middleware configuration and `FAILED_ACCESS_ATTEMPT` logging verified.
- **Remaining Limitation:** Distributed botnets across many IPs can bypass per-IP rate limiting; account-level lockout or MFA would further harden production deployments.

## 11. Malicious File Upload Attacks
- **Attack Scenario:** An attacker uploads HTML/JS XSS payloads, executables, or oversized files disguised with a `.pdf` or `.png` filename/MIME header.
- **How TrustVault Prevents It:** Multer enforces a strict `10 MB` limit in memory (`LIMIT_FILE_SIZE` -> `413`). `validateUploadedFile` checks **extension**, **declared MIME type**, AND **binary magic-byte signatures** (`%PDF-`, PNG header, JPEG header, OLE2 DOC, OOXML ZIP+word DOCX, valid UTF-8 TXT without NUL bytes). Streamed responses include `X-Content-Type-Options: nosniff`.
- **Backend Implementation:** `backend/src/middleware/uploadMiddleware.js`, `backend/src/utils/fileValidation.js`.
- **Automated Test:** `security.test.js` — HTML payload claiming `application/pdf` with `.pdf` extension is rejected with `400 INVALID_FILE`.
- **Remaining Limitation:** Deep macro/active-content inspection inside valid Office/PDF files (antivirus/CDR scanning) is not performed; in high-assurance production, integrate ClamAV or cloud malware scanning before storage.

## 12. Path Traversal
- **Attack Scenario:** An attacker uploads a filename like `../../etc/passwd` or crafts a storage key containing `../` to read or overwrite server files.
- **How TrustVault Prevents It:** Uploaded filenames are stripped via `path.basename` and sanitized (`sanitizeFilename`). Storage keys are generated solely from server-side UUIDv4 (`documentUid`), and `resolveSafeLocalPath` validates strict regex matching and `resolved.startsWith(baseDir + path.sep)`.
- **Backend Implementation:** `backend/src/utils/fileValidation.js`, `backend/src/config/storage.js`.
- **Automated Test:** `security.test.js` — `../../evil.pdf` upload is sanitized/validated and never touches filesystem outside safe key rules.
- **Remaining Limitation:** None; production uses Cloudinary object storage rather than local filesystem paths.

## 13. Token Theft & Post-Logout Replay
- **Attack Scenario:** An attacker captures a JWT and replays it after the user logs out.
- **How TrustVault Prevents It:** Tokens are issued in `HttpOnly` cookies (mitigating XSS exfiltration) with `SameSite` and `Secure` flags in production, carry a unique `jti`, and `POST /api/auth/logout` stores the `jti` in `RevokedToken` (TTL-indexed). Every request checks `RevokedToken`.
- **Backend Implementation:** `backend/src/controllers/authController.js`, `backend/src/middleware/authMiddleware.js`, `backend/src/models/RevokedToken.js`.
- **Automated Test:** `security.test.js` — token used after `POST /api/auth/logout` is rejected with `401`.
- **Remaining Limitation:** Cross-origin deployments that rely on `sessionStorage` Bearer fallback (when third-party cookies are blocked by browsers) remain vulnerable if an XSS flaw were ever introduced; deploying frontend and API under the same parent domain (e.g. `app.domain.com` and `api.domain.com`) enables pure `HttpOnly` cookie mode without `sessionStorage`.

## 14. Database Exposure
- **Attack Scenario:** A read leak or API serialization bug exposes password hashes or internal storage keys.
- **How TrustVault Prevents It:** `User.passwordHash` has `select: false` in Mongoose and is excluded by `toSafeJSON()`. `Document` API DTOs omit `storageKey`, `storageProvider`, and `resourceType`. All secrets live strictly in environment variables (never committed to Git).
- **Backend Implementation:** `backend/src/models/User.js`, `backend/src/models/Document.js`, `.gitignore`.
- **Automated Test:** Verified via API response assertions across auth and document tests.
- **Remaining Limitation:** MongoDB Atlas network access allowlists, TLS enforcement, and Atlas encryption-at-rest must be configured in the cloud console.
