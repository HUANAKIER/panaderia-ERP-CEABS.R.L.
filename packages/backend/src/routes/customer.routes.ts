import { Router } from 'express';
import customerController from '../controllers/customer.controller';
import { authMiddleware } from '../middleware/mock-auth.middleware';

const router = Router();

// Apply authentication middleware to all customer routes
router.use(authMiddleware);

// Customer CRUD operations
router.post('/', customerController.createCustomer.bind(customerController));
router.get('/', customerController.searchCustomers.bind(customerController));
router.get('/:id', customerController.getCustomer.bind(customerController));
router.put('/:id', customerController.updateCustomer.bind(customerController));
router.delete('/:id', customerController.deleteCustomer.bind(customerController));

// Communication logs
router.post('/:id/communication-logs', customerController.addCommunicationLog.bind(customerController));
router.get('/:id/communication-logs', customerController.getCommunicationLogs.bind(customerController));

export default router;