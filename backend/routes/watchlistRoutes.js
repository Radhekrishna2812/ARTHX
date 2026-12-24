import { Router } from 'express';
import * as watchlistController from '../controllers/watchlistController.js';
import { authenticate } from '../middleware/authenticate.js';
import { authorizeRole } from '../middleware/authorizeRole.js';

const router = Router();

router.use(authenticate, authorizeRole('user'));

router.get('/', watchlistController.getMyWatchlist);
router.post('/items', watchlistController.addToWatchlist);
router.delete('/items/:stockId', watchlistController.removeFromWatchlist);
router.patch('/', watchlistController.renameWatchlist);

export default router;
