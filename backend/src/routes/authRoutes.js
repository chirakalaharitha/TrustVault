import { Router } from 'express';
import { register, login, logout, getMe } from '../controllers/authController.js';
import { authenticate } from '../middleware/authMiddleware.js';
import { loginRateLimiter, registerRateLimiter } from '../middleware/rateLimiter.js';
import { registerValidator, loginValidator } from '../validators/authValidators.js';
import { validateRequest } from '../middleware/validateRequest.js';

const router = Router();

router.post('/register', registerRateLimiter, registerValidator, validateRequest, register);
router.post('/login', loginRateLimiter, loginValidator, validateRequest, login);
router.post('/logout', authenticate, logout);
router.get('/me', authenticate, getMe);

export default router;
