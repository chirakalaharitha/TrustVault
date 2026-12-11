# TrustVault — Zero-Trust Secure Document Sharing System

**TrustVault** is a production-quality, security-first document vault and sharing platform built for the Snovasys Individual Hackathon. It enforces strict owner-only document governance, real-time server-side authorization on every view/download stream, immediate access revocation, private cloud object storage, and a SHA-256 hash-chained tamper-evident audit ledger.

## Live Deployment

- **Frontend (Vercel):** https://trustvault-sepia-chi.vercel.app
- **Backend API (Render):** https://trustvault-api-bof7.onrender.com
- **Health Check:** https://trustvault-api-bof7.onrender.com/api/health
- **Database:** MongoDB Atlas (`trustvault`)
- **Private Storage:** Cloudinary Authenticated Storage (`type: 'authenticated'`)

---

## Key Features

- **Zero-Trust Server Authorization:** Every `/view` and `/download` request authenticates the user via signed JWT + server-side token revocation check, reads live permissions from MongoDB, logs exactly one audit event, and streams bytes exclusively through the backend.
- **Private Cloud Object Storage:** Files are stored in Cloudinary using `type: 'authenticated'` (or isolated `local_private` storage outside webroot in local dev/test). No permanent public URLs are ever exposed to clients.
- **Granular Permissions (`VIEW` vs `DOWNLOAD`):** `VIEW` recipients can preview inline via authenticated streams but are blocked (`403 DOWNLOAD_FORBIDDEN`) from calling the download endpoint.
- **Immediate Access Revocation:** Revoking a share updates MongoDB immediately; subsequent view, download, and metadata requests fail immediately without waiting for JWT expiration.
- **Owner-Only Governance:** Only the document owner (or an authorized Admin) can share, modify permissions, revoke shares, delete documents, or inspect document audit logs.
- **Tamper-Evident Audit Trail:** All security events (`LOGIN`, `UPLOAD`, `SHARE`, `PERMISSION_UPDATE`, `REVOKE`, `VIEW`, `DOWNLOAD`, `DELETE`, `FAILED_ACCESS_ATTEMPT`) are recorded in an append-only collection chained with canonical SHA-256 hashes.
- **Enterprise SaaS Dashboard:** Modern dark navy & blue UI built with React 19, Vite, Tailwind CSS v4, accessible native `<dialog>` modals, and container-query responsive tables.

---

## Technology Stack

- **Frontend:** React 19, Vite 6, React Router 7, Axios, Tailwind CSS v4, React Icons, React Toastify
- **Backend:** Node.js, Express 4, Mongoose 8, JWT (`jsonwebtoken`), `bcryptjs`, Multer 2, Helmet, CORS, `express-rate-limit`, `express-validator`
- **Database:** MongoDB Atlas (with ACID transaction support on replica sets)
- **File Storage:** Cloudinary Private/Authenticated Storage (`type: 'authenticated'`)
- **Testing:** Vitest, Supertest, `mongodb-memory-server`
- **Deployment:** Vercel (Frontend), Render (Backend), MongoDB Atlas (Database), Cloudinary (Storage)

---

## Project Structure

```text
trustvault/
├── backend/
│   ├── src/
│   │   ├── config/          # env.js, db.js, storage.js
│   │   ├── controllers/     # auth, document, share, audit, admin controllers
│   │   ├── middleware/      # authMiddleware, rateLimiter, uploadMiddleware, validateRequest, errorHandler
│   │   ├── models/          # User, Document, Share, AuditLog, AuditChainHead, RevokedToken
│   │   ├── routes/          # auth, user, document, share, audit, admin routes
│   │   ├── scripts/         # initDb.js (index sync & optional Admin bootstrap)
│   │   ├── services/        # authorizationService.js, auditService.js
│   │   ├── utils/           # canonicalHash.js, fileValidation.js, errors.js
│   │   ├── validators/      # express-validator schemas
│   │   ├── app.js
│   │   └── server.js
│   ├── tests/
│   │   └── security.test.js # Automated security & hard-gate tests
│   ├── package.json
│   └── vitest.config.js
├── frontend/
│   ├── src/
│   │   ├── components/      # ProtectedRoute, ConfirmDialog, ShareModal
│   │   ├── context/         # AuthContext
│   │   ├── layouts/         # DashboardLayout
│   │   ├── pages/           # Landing, Login, Register, Dashboard, Upload, MyDocs, SharedWithMe, SharedByMe, Preview, AuditLogs, Profile, Admin, 404
│   │   ├── services/        # api.js (Axios client)
│   │   ├── styles/          # index.css
│   │   └── utils/           # formatters.js
│   ├── index.html
│   ├── package.json
│   ├── vercel.json
│   └── vite.config.js
├── .env.example
├── .gitignore
├── render.yaml
├── README.md
├── THREATS.md
└── PROMPTS.md
```

---

## Installation & Local Development

### 1. Prerequisites
- Node.js >= 20
- MongoDB Atlas connection string (or local MongoDB)
- Cloudinary account (for `STORAGE_PROVIDER=cloudinary`; or use `STORAGE_PROVIDER=local_private` for local testing)

### 2. Install Dependencies
```bash
cd backend && npm install
cd ../frontend && npm install
```

### 3. Configure Environment Variables
Copy `.env.example` to `backend/.env` and `frontend/.env` and fill in your values:

**`backend/.env`:**
```env
PORT=5000
NODE_ENV=development
FRONTEND_URL=http://localhost:5173
CORS_ORIGINS=http://localhost:5173
MONGODB_URI=mongodb+srv://<user>:<password>@<cluster>.mongodb.net/trustvault?retryWrites=true&w=majority
JWT_SECRET=replace_with_at_least_64_random_hex_characters
JWT_EXPIRES_IN=1d
COOKIE_NAME=trustvault_token
COOKIE_SECURE=false
COOKIE_SAMESITE=lax
STORAGE_PROVIDER=cloudinary
CLOUDINARY_CLOUD_NAME=your_cloud_name
CLOUDINARY_API_KEY=your_api_key
CLOUDINARY_API_SECRET=your_api_secret
CLOUDINARY_FOLDER=trustvault_private
MAX_FILE_SIZE_MB=10
```

**`frontend/.env`:**
```env
VITE_API_BASE_URL=http://localhost:5000/api
```

### 4. Initialize Database Indexes & Optional Admin Account
```bash
cd backend
# Optional: set ADMIN_BOOTSTRAP_EMAIL & ADMIN_BOOTSTRAP_PASSWORD in backend/.env first
npm run db:init
```

### 5. Run Locally
```bash
# Terminal 1 - Backend
cd backend && npm run dev

# Terminal 2 - Frontend
cd frontend && npm run dev
```

---

## API Documentation

### Health
- `GET /api/health` — Returns service health status.

### Authentication
- `POST /api/auth/register` — Register a new `User` account (`name`, `email`, `password`). Ignores any client-supplied `role`.
- `POST /api/auth/login` — Rate-limited login; sets `HttpOnly` cookie and returns JWT + user.
- `POST /api/auth/logout` — Revokes current JWT `jti` in `RevokedToken`, records `LOGOUT` audit log, and clears cookie.
- `GET /api/auth/me` — Returns authenticated user profile from MongoDB.
- `PATCH /api/auth/profile` — Updates authenticated user's `name` (strictly ignores `role` / mass-assignment) and records `PROFILE_UPDATE`.
- `POST /api/auth/change-password` — Verifies current password, hashes new password, increments `tokenVersion` to invalidate all prior sessions, and issues a fresh session.
- `GET /api/users/search?email=...` — Authenticated user email search for sharing.

### Documents (All Authenticated)
- `GET /api/documents/dashboard/summary` — Vault metrics & recent activity for current user.
- `POST /api/documents/upload` — Multipart file upload (`file`, max 10 MB; PDF, DOC, DOCX, TXT, PNG, JPG).
- `GET /api/documents/my-documents` — List documents owned by authenticated user (supports `search`, `type`, `startDate`, `endDate`, `sort`, `page`, `limit`).
- `GET /api/documents/shared-with-me` — List active shares received by authenticated user (supports `search`, `type`, `permission`, `page`, `limit`).
- `GET /api/documents/shared-by-me` — List shares created by authenticated user (supports `search`, `status`, `page`, `limit`).
- `GET /api/documents/:id` — Metadata & effective permissions (owner or active recipient only).
- `GET /api/documents/:id/view` — Authenticated inline file stream (`VIEW` or `DOWNLOAD` or Owner).
- `GET /api/documents/:id/download` — Authenticated attachment stream (`DOWNLOAD` or Owner only; `403` for `VIEW`).
- `DELETE /api/documents/:id` — Owner/Admin permanent deletion (MongoDB + private storage + `DELETE` audit).

### Sharing (Owner / Admin Only)
- `POST /api/shares` — Share document (`documentId`, `recipientId` or `recipientEmail`, `permission`: `VIEW` | `DOWNLOAD`).
- `PATCH /api/shares/:id` — Update active share permission (`VIEW` | `DOWNLOAD`).
- `DELETE /api/shares/:id` — Immediately revoke share (`status = 'REVOKED'`).

### Audit Logs (Read-Only)
- `GET /api/audit/my-logs` — Paginated, filterable audit logs for user's own documents/actions + hash-chain status.
- `GET /api/audit/documents/:documentId` — Owner/Admin document audit history + verification.
- `GET /api/audit/verify/:documentId` — Cryptographic SHA-256 chain verification report.

### Admin (`Admin` Role Required)
- `GET /api/admin/overview` — System counts & global audit integrity report.
- `GET /api/admin/users` — Registered user directory (without password hashes).
- `GET /api/admin/documents` — Document metadata inventory (without file bytes/keys).
- `GET /api/admin/audit-logs` — System-wide audit log explorer.

---

## Testing Instructions

The backend includes automated security tests using Vitest, Supertest, and `mongodb-memory-server`:

```bash
cd backend
npm test
```

Verified scenarios include:
1. Unauthenticated access rejection (`401`), role mass-assignment prevention, duplicate registration (`409`), and immediate post-logout JWT revocation.
2. Server-side file validation rejecting MIME/extension spoofing and path-traversal filenames.
3. Multi-user isolation (`User A`, `User B` with `VIEW`, `User C` with `DOWNLOAD`), blocking `VIEW` downloads (`403`), and blocking access to unshared documents (`403`).
4. Immediate access revocation causing previously working document IDs and routes to fail immediately (`403`).
5. Owner-only enforcement against IDOR share/update/revoke/delete attempts (`403`) and document ID guessing (`404`).
6. Exactly-once audit event creation, `FAILED_ACCESS_ATTEMPT` recording, immutability via Mongoose hooks & missing mutation APIs, and SHA-256 hash-chain tamper detection against raw MongoDB edits.

---

## Deployment Instructions

### Database (MongoDB Atlas)
1. Create a MongoDB Atlas M0/dedicated cluster.
2. Create a database user with least-privilege read/write access on the `trustvault` database (for production hardening, restrict audit log modifications using Atlas custom roles allowing only `insert` and `find` on `auditlogs`).
3. Copy the SRV connection string into `MONGODB_URI`.

### File Storage (Cloudinary Private Mode)
1. Create a Cloudinary account and obtain `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, and `CLOUDINARY_API_SECRET`.
2. TrustVault automatically uploads all assets with `type: 'authenticated'` so unsigned public URLs cannot retrieve files.

### Backend (Render)
1. Connect your private GitHub repository to Render (or use `render.yaml` Blueprint).
2. Set Root Directory to `backend`, Build Command to `npm install`, Start Command to `npm start`.
3. Configure all secret environment variables (`MONGODB_URI`, `JWT_SECRET`, `CORS_ORIGINS=https://your-vercel-app.vercel.app`, `CLOUDINARY_*`, `COOKIE_SECURE=true`, `COOKIE_SAMESITE=none`).
4. Verify `GET https://<your-render-url>/api/health` returns `200 OK`.

### Frontend (Vercel)
1. Import the repository in Vercel with Root Directory set to `frontend`.
2. Vercel auto-detects Vite (`npm run build` -> `dist`) and `frontend/vercel.json` handles SPA rewrites.
3. Set `VITE_API_BASE_URL=https://<your-render-url>/api` in Vercel Environment Variables.
4. Deploy and verify end-to-end authentication, upload, sharing, revocation, and audit verification.

---

## Known Limitations

- **Database Privileged Insider Threat:** SHA-256 hash chaining is tamper-evident, not tamper-proof against a privileged DBA who modifies both an `AuditLog` entry and all subsequent hashes + `AuditChainHead`. External WORM log shipping (e.g., S3 Object Lock / external SIEM) is recommended for high-compliance environments.
- **Browser-Rendered Content:** Once a `VIEW`-only user renders a PDF or image in their browser, OS-level screenshots cannot be prevented by web standards.
- **Malware Scanning:** Magic-byte validation verifies file structure, not embedded macros/malware; production deployments should add ClamAV or cloud malware scanning.
