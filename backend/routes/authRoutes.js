import { Router } from 'express';
import * as authController from '../controllers/authController.js';
import { authenticate } from '../middleware/authenticate.js';
import { rateLimit } from '../middleware/security.js';

const router = Router();
const authLimiter = rateLimit({ windowMs: 60000, max: 120, message: 'Too many authentication attempts. Please try again shortly.' });

router.post('/register', authLimiter, authController.register);
router.post('/login', authLimiter, authController.login);
router.post('/logout', authenticate, authController.logout);
router.get('/me', authenticate, authController.me);
router.patch('/profile', authenticate, authController.updateProfile);
router.patch('/password', authenticate, authController.changePassword);

export default router;
