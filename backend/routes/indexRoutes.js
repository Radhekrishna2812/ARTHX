import { Router } from 'express';
import * as indexController from '../controllers/indexController.js';
import { authenticate } from '../middleware/authenticate.js';
import { authorizeRole, authorizePermission } from '../middleware/authorizeRole.js';

const router = Router();

router.get('/', indexController.listIndices);
router.get('/:id', indexController.getIndex);

router.post('/', authenticate, authorizeRole('broker', 'admin'), authorizePermission('manage_indices'), indexController.createIndex);
router.put('/:id', authenticate, authorizeRole('broker', 'admin'), authorizePermission('manage_indices'), indexController.updateIndex);
router.delete('/:id', authenticate, authorizeRole('broker', 'admin'), authorizePermission('manage_indices'), indexController.deleteIndex);

export default router;
