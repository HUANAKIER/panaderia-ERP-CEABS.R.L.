import { Router } from 'express';
import orderController from '../controllers/order.controller';
import { authMiddleware } from '../middleware/mock-auth.middleware';

const router = Router();

// Apply authentication middleware to all order routes
router.use(authMiddleware.authenticate);

// Order management routes
router.post('/', orderController.createOrder);
router.get('/', orderController.searchOrders);
router.get('/:id', orderController.getOrder);
router.put('/:id', orderController.updateOrder);
router.delete('/:id', orderController.deleteOrder);

// Order status management
router.put('/:id/status', orderController.updateOrderStatus);
router.get('/:id/history', orderController.getOrderStatusHistory);

// Order items management
router.put('/:id/items', orderController.updateOrderItems);

// Inventory availability check
router.post('/check-inventory', orderController.checkInventoryAvailability);

export default router;