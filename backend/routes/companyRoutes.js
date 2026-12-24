import { Router } from 'express';
import * as companyController from '../controllers/companyController.js';
import { authenticate } from '../middleware/authenticate.js';
import { authorizeRole, authorizePermission } from '../middleware/authorizeRole.js';

const router = Router();

router.get('/', companyController.listCompanies);
router.get('/:id', companyController.getCompany);

router.post('/', authenticate, authorizeRole('broker', 'admin'), authorizePermission('manage_companies'), companyController.createCompany);
router.put('/:id', authenticate, authorizeRole('broker', 'admin'), authorizePermission('manage_companies'), companyController.updateCompany);
router.delete('/:id', authenticate, authorizeRole('broker', 'admin'), authorizePermission('manage_companies'), companyController.deleteCompany);

export default router;
