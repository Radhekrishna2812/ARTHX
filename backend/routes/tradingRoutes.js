import { Router } from 'express';
import * as tradingController from '../controllers/tradingController.js';
import { authenticate } from '../middleware/authenticate.js';
import { authorizeRole } from '../middleware/authorizeRole.js';

const router = Router();

router.use(authenticate);

// User read-only wallet, portfolio, and trading history
router.get('/my-wallet', authorizeRole('user'), tradingController.getMyWallet);
router.get('/my-portfolio', authorizeRole('user'), tradingController.getMyPortfolio);
router.get('/my-history', authorizeRole('user'), tradingController.getMyHistory);

// Broker-only trade execution & assigned users
router.get('/assigned-users', authorizeRole('broker'), tradingController.getAssignedUsers);
router.get('/assigned-users/:userId', authorizeRole('broker'), tradingController.getAssignedUserDetails);
router.get('/broker-history', authorizeRole('broker'), tradingController.getBrokerHistory);
router.post('/execute', authorizeRole('broker'), tradingController.executeTrade);

export default router;
