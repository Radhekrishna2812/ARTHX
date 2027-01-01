import { Router } from 'express';
import * as adminController from '../controllers/adminController.js';
import { authenticate } from '../middleware/authenticate.js';
import { authorizeRole } from '../middleware/authorizeRole.js';

const router = Router();

router.use(authenticate, authorizeRole('admin'));

router.get('/dashboard', adminController.getAdminDashboard);
router.get('/users', adminController.listAdminUsers);
router.get('/users/:id/details', adminController.getAdminUserDetails);
router.patch('/users/:id/status', adminController.toggleAdminUserStatus);
router.post('/users/:id/wallet-adjust', adminController.adjustUserWallet);
router.get('/brokers', adminController.listAdminBrokers);
router.post('/brokers', adminController.createAdminBroker);
router.patch('/brokers/:id/status', adminController.toggleAdminBrokerStatus);
router.get('/assignments', adminController.listAssignments);
router.post('/assignments', adminController.assignUserToBroker);
router.get('/transactions', adminController.listAdminTransactions);
router.get('/pnl', adminController.getAdminPnlReport);
router.get('/pnl/export', adminController.exportAdminPnlReport);
router.get('/schedule', adminController.getTradingSchedule);
router.put('/schedule', adminController.updateTradingSchedule);
router.get('/fluctuation', adminController.getFluctuationControl);
router.put('/fluctuation', adminController.updateFluctuationControl);
router.get('/audit-logs', adminController.getAdminAuditLogs);

export default router;
