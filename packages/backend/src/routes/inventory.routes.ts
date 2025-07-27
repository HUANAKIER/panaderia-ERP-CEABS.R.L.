import { Router } from 'express';
import inventoryController from '../controllers/inventory.controller';
import { authMiddleware } from '../middleware/mock-auth.middleware';

const router = Router();

// Apply authentication middleware to all inventory routes
router.use(authMiddleware);

// Inventory item CRUD operations
router.post('/', inventoryController.createInventoryItem);
router.get('/:id', inventoryController.getInventoryItem);
router.put('/:id', inventoryController.updateInventoryItem);
router.delete('/:id', inventoryController.deleteInventoryItem);

// Stock management
router.put('/:id/stock', inventoryController.updateStock);
router.get('/:id/stock-movements', inventoryController.getStockMovements);

// Inventory search
router.get('/', inventoryController.searchInventory);

// Low stock alerts
router.get('/low-stock-alerts', inventoryController.getLowStockAlerts);

// Inventory availability checking
router.post('/check-availability', inventoryController.checkAvailability);

// Shopping list generation
router.get('/shopping-list', inventoryController.generateShoppingList);

export default router;