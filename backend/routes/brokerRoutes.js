import { Router } from 'express';
import * as brokerController from '../controllers/brokerController.js';
import { authenticate } from '../middleware/authenticate.js';
import { authorizeRole, authorizePermission } from '../middleware/authorizeRole.js';

const router = Router();

router.use(authenticate, authorizeRole('broker', 'admin'), authorizePermission('manage_brokers'));

router.get('/', brokerController.listBrokers);
router.post('/', brokerController.createBroker);
router.put('/:id', brokerController.updateBroker);
router.patch('/:id/status', brokerController.toggleBrokerStatus);
router.delete('/:id', brokerController.deleteBroker);

export default router;
