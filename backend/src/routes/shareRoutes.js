import { Router } from 'express';
import {
  createShare,
  updateSharePermission,
  revokeShare
} from '../controllers/shareController.js';
import { authenticate } from '../middleware/authMiddleware.js';
import {
  createShareValidator,
  updateShareValidator,
  shareIdParamValidator
} from '../validators/shareValidators.js';
import { validateRequest } from '../middleware/validateRequest.js';

const router = Router();

router.use(authenticate);

router.post('/', createShareValidator, validateRequest, createShare);
router.patch('/:id', updateShareValidator, validateRequest, updateSharePermission);
router.delete('/:id', shareIdParamValidator, validateRequest, revokeShare);

export default router;
