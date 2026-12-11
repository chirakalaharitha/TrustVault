# TrustVault AI Engineering & Security Prompt Log (`PROMPTS.md`)

This log documents the engineering prompts, AI-generated designs, identified gaps or defects, corrective actions, and corresponding Git commits created during the development of **TrustVault** on **2026-12-08**.

---

## Entry 1 — Authentication, Token Revocation, and Schema Indexing
- **Date:** 2026-12-08
- **Prompt Given to AI:** Design and implement the Express + Mongoose authentication layer (`User`, `RevokedToken`, JWT `HttpOnly` cookie + Bearer support, bcrypt hashing, and rate limiting) while preventing privilege escalation and ensuring clean MongoDB index definitions.
- **What AI Generated / Suggested:** Generated Mongoose schemas for `User`, `Document`, `Share`, `AuditLog`, and `RevokedToken`, plus JWT auth middleware (`authenticate`) that checks `RevokedToken` on every request and loads fresh user identity from MongoDB.
- **What Was Incorrect or Incomplete:** Initial Mongoose models declared `unique: true` inside the schema field definition *and* duplicated `schema.index({ field: 1 }, { unique: true })` below the schema, causing 6 Mongoose duplicate index warnings during test startup (`email`, `jti`, `auditId`, `sequence`, `documentUid`, `shareUid`).
- **How Implementation Was Corrected:** Removed the redundant single-field `schema.index()` calls while preserving `unique: true` on the fields and keeping compound/partial unique indexes (`Share` active share partial index, `RevokedToken` TTL index, `AuditLog` query indexes). Re-ran the test suite and confirmed zero Mongoose warnings.
- **Relevant Git Commit:** `86ea35f` (`feat(auth): implement JWT authentication, bcrypt hashing, token revocation, and MongoDB models`)

---

## Entry 2 — Private Object Storage & Upload Vulnerability Hardening
- **Date:** 2026-12-08
- **Prompt Given to AI:** Build private persistent file upload validation and storage (`backend/src/config/storage.js`, `fileValidation.js`, `uploadMiddleware.js`) supporting PDF, DOC, DOCX, TXT, PNG, and JPG without exposing permanent public URLs or trusting client MIME headers.
- **What AI Generated / Suggested:** Generated `uploadPrivateObject` using Cloudinary `type: 'authenticated'` (plus `local_private` test fallback outside webroot) and `validateUploadedFile` checking extension, MIME type, and binary magic bytes (`%PDF-`, PNG, JPEG, OLE2 DOC, OOXML DOCX, UTF-8 TXT).
- **What Was Incorrect or Incomplete:** `backend/package.json` initially specified `multer@^1.4.5-lts.1`, which triggered an `npm` deprecation and security vulnerability warning during dependency installation (`Multer 1.x is impacted by a number of vulnerabilities`).
- **How Implementation Was Corrected:** Upgraded `multer` to `2.x` (`npm install multer@latest`) and verified `uploadMiddleware.js` compatibility with Multer 2.x memory storage and `LIMIT_FILE_SIZE` handling.
- **Relevant Git Commit:** `7b5c630` (`feat(storage): add private object storage adapter and server-side magic-byte file validation`)

---

## Entry 3 — Centralized Server-Side Authorization & Immediate Access Revocation
- **Date:** 2026-12-08
- **Prompt Given to AI:** Implement centralized server-side authorization (`authorizationService.js`) and share management (`shareController.js`) enforcing `VIEW` vs `DOWNLOAD` permissions, owner-only controls, IDOR/ID-guessing prevention, and immediate revocation without relying on JWT claims or caches.
- **What AI Generated / Suggested:** Created `authorizeDocumentAccess` and `authorizeOwnerOrAdmin` using UUID v4 `documentUid` / `shareUid` identifiers, live MongoDB `Share.findOne({ documentId, recipientId, status: 'ACTIVE' })` lookups on every `/view` and `/download` request, and separate authenticated streaming endpoints.
- **What Was Incorrect or Incomplete:** Needed to ensure that even a malformed non-UUID document ID or a `VIEW`-only user calling `/download` directly emits a structured `FAILED_ACCESS_ATTEMPT` audit record and returns consistent HTTP `404` / `403` codes without leaking file metadata or storage keys.
- **How Implementation Was Corrected:** Added explicit `isValidUuid` checks, `FAILED_ACCESS_ATTEMPT` audit writes for invalid IDs, missing documents, missing active shares, and `VIEW`-to-`DOWNLOAD` escalation attempts, and ensured `Share` permission updates and revocations validate ownership against `document.ownerId` in MongoDB before committing.
- **Relevant Git Commit:** `4e570eb` (`feat(security): implement centralized server-side authorization, granular sharing, and immediate revocation`)

---

## Entry 4 — Tamper-Evident SHA-256 Hash-Chained Audit Trail
- **Date:** 2026-12-08
- **Prompt Given to AI:** Implement an append-only audit service (`auditService.js`, `canonicalHash.js`) using canonical JSON serialization and SHA-256 hash chaining, plus a verification endpoint that detects out-of-band database edits while explaining hash-chaining limitations.
- **What AI Generated / Suggested:** Built `computeAuditRecordHash` with recursive key sorting (`canonicalSerialize`), monotonic `sequence` tracking via `AuditChainHead`, Mongoose pre-hooks blocking updates/deletes, and `verifyAuditChain` to validate both individual record hashes and chain links.
- **What Was Incorrect or Incomplete:** Concurrent requests could race when reading `AuditChainHead.sequence` and `lastHash`, and single-document verification (`GET /api/audit/verify/:documentId`) needed to detect tampering without leaking foreign documents' audit metadata to an ordinary document owner.
- **How Implementation Was Corrected:** Serialized audit writes through an async in-process write queue (`enqueueAuditWrite`) paired with MongoDB transaction support (`runInTransaction`), and updated `verifyAuditChain({ documentObjectId })` to check the global chain while filtering `brokenEntries` details to the owner's document (and exposing `globalChainValid` status). Documented privileged-DBA hash-recomputation limitations in `THREATS.md`.
- **Relevant Git Commit:** `db5f315` (`feat(audit): add SHA-256 hash-chained tamper-evident audit service and admin endpoints`)

---

## Entry 5 — Accessible Enterprise Frontend & Automated Security Verification
- **Date:** 2026-12-08
- **Prompt Given to AI:** Build the React + Vite + Tailwind CSS enterprise dashboard (`DashboardLayout`, `ShareModal`, `ConfirmDialog`, `DocumentPreviewPage`, `AuditLogsPage`, `AdminDashboardPage`) and verify all mandatory security hard gates with automated Vitest + Supertest tests.
- **What AI Generated / Suggested:** Implemented all 14 views using native `<dialog>` modals (`showModal()`, `overscroll-behavior: contain`), container-query responsive tables, `:user-invalid` form validation, blob-streamed document previews, and `backend/tests/security.test.js`.
- **What Was Incorrect or Incomplete:** Initial `security.test.js` run failed with `MongooseServerSelectionError: connect EACCES 127.0.0.1` inside the restricted sandbox, and needed additional assertions covering `DELETE /api/documents/:id` cleanup, `DELETE` audit logging, `/api/health`, and `Admin` vs `User` RBAC boundaries.
- **How Implementation Was Corrected:** Expanded `backend/tests/security.test.js` with a 5th integration test covering document deletion cleanup, list isolation, health check, and Admin RBAC, and executed Vitest with port binding enabled (`BypassSandbox: true`). All 5 security test suites passed (`5 passed`) and the frontend production bundle compiled cleanly via `vite build`.
- **Relevant Git Commits:** `42bea9a` (`feat(frontend): build enterprise security dashboard, document preview, share modal, and audit UI`), `1928e76` (`test(security): add automated Supertest/Vitest suite for RBAC, revocation, IDOR, and audit integrity`)

---

## Entry 6 — Full-Project Security Audit, Cloudinary Raw-Format Fix, and Feature Hardening
- **Date:** 2026-12-08
- **Prompt Given to AI:** Inspect the entire existing TrustVault project, identify missing features, incomplete implementations, or subtle security/deployment bugs, harden concurrent audit writes and Cloudinary raw asset handling, add profile updates, search/filter/pagination, drag-and-drop upload progress, and verify all security gates end-to-end.
- **What AI Generated / Suggested:** Audited `storage.js`, `auditService.js`, `authController.js`, `documentController.js`, and all frontend pages against Phases 1–8. Added `PATCH /api/auth/profile`, `POST /api/auth/change-password` (with `tokenVersion` session rotation), `LOGOUT` & `PROFILE_UPDATE` audit events, optimistic compare-and-swap on `AuditChainHead`, document search/type/date/sort/pagination, drag-and-drop upload progress, and automatic 401 session-expiry handling.
- **What Was Incorrect or Incomplete:** Inspection of `cloudinary/lib/utils/index.js` revealed that passing `format: extension` for `resource_type: 'raw'` uploads causes Cloudinary to append the extension to `public_id` while `private_download_url(storageKey, extension)` could double-append `.ext`; additionally, `logout()` previously lacked an explicit `LOGOUT` audit record, and `AuditChainHead` lacked optimistic compare-and-swap protection across concurrent writers.
- **How Implementation Was Corrected:** Updated `backend/src/config/storage.js` to embed `.${extension}` in `public_id` for `raw` resources and omit duplicate `format` when generating `private_download_url`; updated `auditService.js` to perform optimistic compare-and-swap (`findOneAndUpdate` matching `sequence` and `lastHash`) inside `runInTransaction`; added `LOGOUT` audit logging, profile/password rotation endpoints, and expanded `security.test.js` (6/6 passing tests + live HTTP proxy smoke test).
- **Relevant Git Commit:** `c13ddd4` (`feat(hardening): add profile/password rotation, logout audit, CAS chain head, search/pagination, and drag-drop upload`)

---

## Entry 7 — Live Production Deployment Troubleshooting (Render Port Binding, CORS, URI `@`-Encoding, and Cloudinary Env Trimming)
- **Date:** 2026-12-11
- **Prompt Given to AI:** Diagnose Render `/api/health` timeouts (`0 bytes received`), `403 CORS_REJECTED` against Vercel (`https://trustvault-sepia-chi.vercel.app`), `querySrv ENOTFOUND _mongodb._tcp.fa7` on Atlas SRV parsing, and `500 INTERNAL_ERROR` on live Cloudinary uploads; verify end-to-end production flows.
- **What AI Generated / Suggested:** Identified four sequential production deployment issues and verified each fix live against Render, MongoDB Atlas (`trustvault`), Cloudinary, and Vercel.
- **What Was Incorrect or Incomplete:**
  1. `server.js` awaited `connectDB()` before calling `app.listen(...)` and omitted `'0.0.0.0'`, causing Render health probes to time out whenever Atlas failed to connect.
  2. `CORS_ORIGINS` on Render initially rejected `https://trustvault-sepia-chi.vercel.app`.
  3. An unescaped `@` inside the Atlas password in Render's `MONGODB_URI` split the URI host at `@fa7` (`querySrv ENOTFOUND _mongodb._tcp.fa7`).
  4. `CLOUDINARY_*` and `JWT_SECRET` environment variables lacked defensive `.trim()` / quote stripping and clean `502 STORAGE_UPLOAD_ERROR` handling.
- **How Implementation Was Corrected:** Updated `server.js` and `app.js` to bind `0.0.0.0:$PORT` immediately with `/api/health` reporting live DB status (`1728ab9`), configured `https://trustvault-sepia-chi.vercel.app` in `render.yaml` and `env.js` (`5f6763d`), added `normalizeMongoUri` with unit tests in `env.test.js` (`17b7923`), and trimmed `CLOUDINARY_*`/`JWT_SECRET` env vars with structured `storage.js` error logging (`86ba15d`). Verified live E2E production tests (`200` health with `database: connected`, registration, Cloudinary upload, `403` pre-share, `200` VIEW / `403` DOWNLOAD, `200` DOWNLOAD, immediate `403` revocation, SHA-256 audit verify `true`, delete cleanup, and `401` post-logout).
- **Relevant Git Commits:** `1728ab9`, `5f6763d`, `17b7923`, `86ba15d`
