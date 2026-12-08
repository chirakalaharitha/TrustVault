import { Router } from 'express';
import { searchUsersByEmail } from '../controllers/authController.js';
import { authenticate } from '../middleware/authMiddleware.js';
import { userSearchValidator } from '../validators/documentValidators.js';
import { validateRequest } from '../middleware/validateRequest.js';

const router = Router();

router.use(authenticate);
router.get('/search', userSearchValidator, validateRequest, searchUsersByEmail);

export default router;
