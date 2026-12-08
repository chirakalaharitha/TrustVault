import { Router } from 'express';
import {
  getAdminOverview,
  getAdminUsers,
  getAdminDocuments,
  getAdminAuditLogs
} from '../controllers/adminController.js';
import { authenticate, requireRole } from '../middleware/authMiddleware.js';

const router = Router();

router.use(authenticate, requireRole('Admin'));

router.get('/overview', getAdminOverview);
router.get('/users', getAdminUsers);
router.get('/documents', getAdminDocuments);
router.get('/audit-logs', getAdminAuditLogs);

export default router;
