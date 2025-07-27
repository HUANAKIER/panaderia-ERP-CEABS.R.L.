import { Request, Response } from 'express';
import { 
  CreateInventoryItemRequest, 
  UpdateInventoryItemRequest,
  UpdateStockRequest,
  InventorySearchParams,
  InventoryCheckRequest
} from '@bakery-crm-erp/shared';
import inventoryService from '../services/inventory.service';
import { createLogger } from '../utils/logger';

const logger = createLogger('InventoryController');

/**
 * Controller for inventory management endpoints
 */
export class InventoryController {
  /**
   * Create a new inventory item
   * @route POST /api/inventory
   */
  async createInventoryItem(req: Request, res: Response): Promise<void> {
    try {
      const tenantId = req.user?.tenantId;
      
      if (!tenantId) {
        res.status(401).json({ 
          error: 'Unauthorized: Missing tenant context' 
        });
        return;
      }
      
      const data: CreateInventoryItemRequest = {
        ...req.body,
        tenantId
      };
      
      const inventoryItem = await inventoryService.createInventoryItem(data);
      
      res.status(201).json(inventoryItem);
    } catch (error) {
      logger.error('Error creating inventory item', { error });
      
      if (error instanceof Error && error.message.includes('Subscription does not include')) {
        res.status(403).json({ 
          error: error.message 
        });
        return;
      }
      
      if (error instanceof Error && error.message.includes('limit reached')) {
        res.status(403).json({ 
          error: error.message 
        });
        return;
      }
      
      res.status(500).json({ 
        error: 'Failed to create inventory item' 
      });
    }
  }
  
  /**
   * Update an existing inventory item
   * @route PUT /api/inventory/:id
   */
  async updateInventoryItem(req: Request, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const tenantId = req.user?.tenantId;
      
      if (!tenantId) {
        res.status(401).json({ 
          error: 'Unauthorized: Missing tenant context' 
        });
        return;
      }
      
      const data: UpdateInventoryItemRequest = req.body;
      
      const inventoryItem = await inventoryService.updateInventoryItem(id, data, tenantId);
      
      res.status(200).json(inventoryItem);
    } catch (error) {
      logger.error('Error updating inventory item', { error, id: req.params.id });
      
      if (error instanceof Error && error.message.includes('not found')) {
        res.status(404).json({ 
          error: error.message 
        });
        return;
      }
      
      if (error instanceof Error && error.message.includes('Subscription does not include')) {
        res.status(403).json({ 
          error: error.message 
        });
        return;
      }
      
      res.status(500).json({ 
        error: 'Failed to update inventory item' 
      });
    }
  }
  
  /**
   * Get an inventory item by ID
   * @route GET /api/inventory/:id
   */
  async getInventoryItem(req: Request, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const tenantId = req.user?.tenantId;
      
      if (!tenantId) {
        res.status(401).json({ 
          error: 'Unauthorized: Missing tenant context' 
        });
        return;
      }
      
      const inventoryItem = await inventoryService.getInventoryItem(id, tenantId);
      
      if (!inventoryItem) {
        res.status(404).json({ 
          error: `Inventory item with ID ${id} not found` 
        });
        return;
      }
      
      res.status(200).json(inventoryItem);
    } catch (error) {
      logger.error('Error getting inventory item', { error, id: req.params.id });
      
      if (error instanceof Error && error.message.includes('Subscription does not include')) {
        res.status(403).json({ 
          error: error.message 
        });
        return;
      }
      
      res.status(500).json({ 
        error: 'Failed to get inventory item' 
      });
    }
  }
  
  /**
   * Delete an inventory item
   * @route DELETE /api/inventory/:id
   */
  async deleteInventoryItem(req: Request, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const tenantId = req.user?.tenantId;
      
      if (!tenantId) {
        res.status(401).json({ 
          error: 'Unauthorized: Missing tenant context' 
        });
        return;
      }
      
      const deleted = await inventoryService.deleteInventoryItem(id, tenantId);
      
      if (!deleted) {
        res.status(404).json({ 
          error: `Inventory item with ID ${id} not found` 
        });
        return;
      }
      
      res.status(204).end();
    } catch (error) {
      logger.error('Error deleting inventory item', { error, id: req.params.id });
      
      if (error instanceof Error && error.message.includes('Subscription does not include')) {
        res.status(403).json({ 
          error: error.message 
        });
        return;
      }
      
      res.status(500).json({ 
        error: 'Failed to delete inventory item' 
      });
    }
  }
  
  /**
   * Update inventory stock
   * @route PUT /api/inventory/:id/stock
   */
  async updateStock(req: Request, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const tenantId = req.user?.tenantId;
      const userId = req.user?.userId;
      
      if (!tenantId) {
        res.status(401).json({ 
          error: 'Unauthorized: Missing tenant context' 
        });
        return;
      }
      
      const data: UpdateStockRequest = req.body;
      
      const inventoryItem = await inventoryService.updateStock(id, data, tenantId, userId);
      
      res.status(200).json(inventoryItem);
    } catch (error) {
      logger.error('Error updating inventory stock', { error, id: req.params.id });
      
      if (error instanceof Error && error.message.includes('not found')) {
        res.status(404).json({ 
          error: error.message 
        });
        return;
      }
      
      if (error instanceof Error && error.message.includes('Subscription does not include')) {
        res.status(403).json({ 
          error: error.message 
        });
        return;
      }
      
      if (error instanceof Error && error.message.includes('below zero')) {
        res.status(400).json({ 
          error: error.message 
        });
        return;
      }
      
      if (error instanceof Error && error.message.includes('Quantity must be greater than zero')) {
        res.status(400).json({ 
          error: error.message 
        });
        return;
      }
      
      res.status(500).json({ 
        error: 'Failed to update inventory stock' 
      });
    }
  }
  
  /**
   * Get stock movement history for an inventory item
   * @route GET /api/inventory/:id/stock-movements
   */
  async getStockMovements(req: Request, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const tenantId = req.user?.tenantId;
      
      if (!tenantId) {
        res.status(401).json({ 
          error: 'Unauthorized: Missing tenant context' 
        });
        return;
      }
      
      const limit = parseInt(req.query.limit as string || '20', 10);
      const offset = parseInt(req.query.offset as string || '0', 10);
      
      const movements = await inventoryService.getStockMovements(id, tenantId, limit, offset);
      
      res.status(200).json(movements);
    } catch (error) {
      logger.error('Error getting stock movements', { error, id: req.params.id });
      
      if (error instanceof Error && error.message.includes('Subscription does not include')) {
        res.status(403).json({ 
          error: error.message 
        });
        return;
      }
      
      res.status(500).json({ 
        error: 'Failed to get stock movements' 
      });
    }
  }
  
  /**
   * Get low stock alerts
   * @route GET /api/inventory/low-stock-alerts
   */
  async getLowStockAlerts(req: Request, res: Response): Promise<void> {
    try {
      const tenantId = req.user?.tenantId;
      
      if (!tenantId) {
        res.status(401).json({ 
          error: 'Unauthorized: Missing tenant context' 
        });
        return;
      }
      
      const alerts = await inventoryService.getLowStockAlerts(tenantId);
      
      res.status(200).json(alerts);
    } catch (error) {
      logger.error('Error getting low stock alerts', { error });
      
      if (error instanceof Error && error.message.includes('Subscription does not include')) {
        res.status(403).json({ 
          error: error.message 
        });
        return;
      }
      
      res.status(500).json({ 
        error: 'Failed to get low stock alerts' 
      });
    }
  }
  
  /**
   * Check inventory availability
   * @route POST /api/inventory/check-availability
   */
  async checkAvailability(req: Request, res: Response): Promise<void> {
    try {
      const tenantId = req.user?.tenantId;
      
      if (!tenantId) {
        res.status(401).json({ 
          error: 'Unauthorized: Missing tenant context' 
        });
        return;
      }
      
      const data: InventoryCheckRequest = req.body;
      
      const result = await inventoryService.checkAvailability(data, tenantId);
      
      res.status(200).json(result);
    } catch (error) {
      logger.error('Error checking inventory availability', { error });
      
      if (error instanceof Error && error.message.includes('Subscription does not include')) {
        res.status(403).json({ 
          error: error.message 
        });
        return;
      }
      
      res.status(500).json({ 
        error: 'Failed to check inventory availability' 
      });
    }
  }
  
  /**
   * Generate shopping list
   * @route GET /api/inventory/shopping-list
   */
  async generateShoppingList(req: Request, res: Response): Promise<void> {
    try {
      const tenantId = req.user?.tenantId;
      
      if (!tenantId) {
        res.status(401).json({ 
          error: 'Unauthorized: Missing tenant context' 
        });
        return;
      }
      
      const includeUpcomingOrders = req.query.includeUpcomingOrders !== 'false';
      
      const shoppingList = await inventoryService.generateShoppingList(tenantId, includeUpcomingOrders);
      
      res.status(200).json(shoppingList);
    } catch (error) {
      logger.error('Error generating shopping list', { error });
      
      if (error instanceof Error && error.message.includes('Subscription does not include')) {
        res.status(403).json({ 
          error: error.message 
        });
        return;
      }
      
      res.status(500).json({ 
        error: 'Failed to generate shopping list' 
      });
    }
  }
  
  /**
   * Search for inventory items
   * @route GET /api/inventory
   */
  async searchInventory(req: Request, res: Response): Promise<void> {
    try {
      const tenantId = req.user?.tenantId;
      
      if (!tenantId) {
        res.status(401).json({ 
          error: 'Unauthorized: Missing tenant context' 
        });
        return;
      }
      
      // Parse search parameters from query
      const params: InventorySearchParams = {
        query: req.query.query as string || '',
        name: req.query.name as string,
        category: req.query.category as string,
        tags: req.query.tags ? (req.query.tags as string).split(',') : undefined,
        lowStock: req.query.lowStock === 'true',
        supplier: req.query.supplier as string,
        pagination: {
          page: parseInt(req.query.page as string || '1', 10),
          limit: parseInt(req.query.limit as string || '20', 10)
        },
        sortBy: req.query.sortBy as string || 'name',
        sortDirection: (req.query.sortDirection as 'asc' | 'desc') || 'asc'
      };
      
      const result = await inventoryService.searchInventory(params, tenantId);
      
      res.status(200).json(result);
    } catch (error) {
      logger.error('Error searching inventory', { error });
      
      if (error instanceof Error && error.message.includes('Subscription does not include')) {
        res.status(403).json({ 
          error: error.message 
        });
        return;
      }
      
      res.status(500).json({ 
        error: 'Failed to search inventory' 
      });
    }
  }
}

// Export singleton instance
export default new InventoryController();