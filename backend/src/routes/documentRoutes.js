import { Router } from 'express';
import {
  uploadDocument,
  getMyDocuments,
  getSharedWithMe,
  getSharedByMe,
  getDocumentDetails,
  viewDocument,
  downloadDocument,
  deleteDocument,
  getDashboardSummary
} from '../controllers/documentController.js';
import { authenticate } from '../middleware/authMiddleware.js';
import { uploadSingleDocument } from '../middleware/uploadMiddleware.js';

const router = Router();

// All document endpoints require authentication
router.use(authenticate);

router.get('/dashboard/summary', getDashboardSummary);
router.post('/upload', uploadSingleDocument, uploadDocument);
router.get('/my-documents', getMyDocuments);
router.get('/shared-with-me', getSharedWithMe);
router.get('/shared-by-me', getSharedByMe);
router.get('/:id', getDocumentDetails);
router.get('/:id/view', viewDocument);
router.get('/:id/download', downloadDocument);
router.delete('/:id', deleteDocument);

export default router;
