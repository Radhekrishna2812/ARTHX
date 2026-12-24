import { Router } from 'express';
import * as reportController from '../controllers/reportController.js';
import { authenticate } from '../middleware/authenticate.js';
import { authorizeRole, authorizePermission } from '../middleware/authorizeRole.js';

const router = Router();

router.use(authenticate, authorizeRole('broker', 'admin'), authorizePermission('view_reports'));

router.get('/dashboard', reportController.getDashboardStats);
router.get('/export/:type', reportController.exportReportCsv);

export default router;
