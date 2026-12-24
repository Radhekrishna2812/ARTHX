import { Router } from 'express';
import * as activityLogController from '../controllers/activityLogController.js';
import { authenticate } from '../middleware/authenticate.js';
import { authorizeRole, authorizePermission } from '../middleware/authorizeRole.js';

const router = Router();

router.use(authenticate, authorizeRole('broker', 'admin'), authorizePermission('view_logs'));

router.get('/', activityLogController.listActivityLogs);

export default router;
