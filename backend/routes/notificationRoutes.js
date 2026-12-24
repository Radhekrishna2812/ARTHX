import { Router } from 'express';
import * as notificationController from '../controllers/notificationController.js';
import { authenticate } from '../middleware/authenticate.js';
import { authorizeRole, authorizePermission } from '../middleware/authorizeRole.js';

const router = Router();

router.use(authenticate);

router.get('/', notificationController.listNotifications);
router.patch('/:id/read', notificationController.markAsRead);

router.post('/', authorizeRole('broker', 'admin'), authorizePermission('manage_notifications'), notificationController.createNotification);
router.put('/:id', authorizeRole('broker', 'admin'), authorizePermission('manage_notifications'), notificationController.updateNotification);
router.delete('/:id', authorizeRole('broker', 'admin'), authorizePermission('manage_notifications'), notificationController.deleteNotification);

export default router;
