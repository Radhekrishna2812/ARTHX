import { Router } from 'express';
import * as priceController from '../controllers/priceController.js';
import { authenticate } from '../middleware/authenticate.js';
import { authorizeRole, authorizePermission } from '../middleware/authorizeRole.js';

const router = Router();

router.get('/', priceController.listPrices);

router.post('/', authenticate, authorizeRole('broker', 'admin'), authorizePermission('manage_prices'), priceController.addPrice);
router.put('/:id', authenticate, authorizeRole('broker', 'admin'), authorizePermission('manage_prices'), priceController.updatePrice);
router.delete('/:id', authenticate, authorizeRole('broker', 'admin'), authorizePermission('manage_prices'), priceController.deletePrice);

export default router;
