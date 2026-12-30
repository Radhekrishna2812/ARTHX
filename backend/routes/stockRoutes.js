import { Router } from 'express';
import * as stockController from '../controllers/stockController.js';
import { authenticate } from '../middleware/authenticate.js';
import { authorizeRole, authorizePermission } from '../middleware/authorizeRole.js';

const router = Router();

router.get('/', stockController.listStocks);
router.get('/gainers', stockController.getGainers);
router.get('/losers', stockController.getLosers);
router.get('/:symbol', stockController.getStockDetails);

router.post('/', authenticate, authorizeRole('broker', 'admin'), authorizePermission('manage_stocks'), stockController.createStock);
router.put('/:id/fluctuation', authenticate, authorizeRole('broker', 'admin'), authorizePermission('manage_stocks'), stockController.setStockFluctuation);
router.delete('/:id/fluctuation', authenticate, authorizeRole('broker', 'admin'), authorizePermission('manage_stocks'), stockController.clearStockFluctuation);
router.put('/:id', authenticate, authorizeRole('broker', 'admin'), authorizePermission('manage_stocks'), stockController.updateStock);
router.delete('/:id', authenticate, authorizeRole('broker', 'admin'), authorizePermission('manage_stocks'), stockController.deleteStock);

export default router;
