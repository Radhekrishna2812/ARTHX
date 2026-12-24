import { Router } from 'express';
import * as marketController from '../controllers/marketController.js';
import { authenticate } from '../middleware/authenticate.js';
import { authorizeRole, authorizePermission } from '../middleware/authorizeRole.js';

const router = Router();

router.get('/overview', marketController.getMarketOverview);
router.get('/config', marketController.getMarketConfig);
router.get('/history', marketController.getMarketHistory);
router.post('/contact', marketController.submitContactInquiry);

router.put('/config', authenticate, authorizeRole('broker', 'admin'), authorizePermission('manage_markets'), marketController.updateMarketConfig);
router.post('/sync', authenticate, authorizeRole('broker', 'admin'), authorizePermission('manage_markets'), marketController.triggerMarketSync);

export default router;
