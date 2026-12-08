import { Router } from 'express';
import {
  getDocumentAuditLogs,
  verifyDocumentAuditLogs,
  getMyAuditLogs
} from '../controllers/auditController.js';
import { authenticate } from '../middleware/authMiddleware.js';

const router = Router();

router.use(authenticate);

// Strictly read-only audit endpoints: NO PUT/PATCH/DELETE APIs exist
router.get('/my-logs', getMyAuditLogs);
router.get('/documents/:documentId', getDocumentAuditLogs);
router.get('/verify/:documentId', verifyDocumentAuditLogs);

export default router;
