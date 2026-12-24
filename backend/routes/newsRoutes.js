import { Router } from 'express';
import * as newsController from '../controllers/newsController.js';
import { authenticate, optionalAuth } from '../middleware/authenticate.js';
import { authorizeRole, authorizePermission } from '../middleware/authorizeRole.js';

const router = Router();

router.get('/', optionalAuth, newsController.listNews);
router.get('/:id', optionalAuth, newsController.getNewsById);

router.post('/', authenticate, authorizeRole('broker', 'admin'), authorizePermission('manage_news'), newsController.createNews);
router.put('/:id', authenticate, authorizeRole('broker', 'admin'), authorizePermission('manage_news'), newsController.updateNews);
router.delete('/:id', authenticate, authorizeRole('broker', 'admin'), authorizePermission('manage_news'), newsController.deleteNews);

export default router;
