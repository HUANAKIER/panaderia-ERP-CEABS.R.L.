import { 
  InventoryItem, 
  CreateInventoryItemRequest, 
  UpdateInventoryItemRequest,
  UpdateStockRequest,
  StockMovement,
  LowStockAlert,
  InventorySearchParams,
  PaginatedInventoryResponse,
  InventoryCheckRequest,
  InventoryAvailabilityResult,
  ShoppingList
} from '@bakery-crm-erp/shared';
import { InventoryModel } from '../models/inventory.model';
import { NotificationService } from './notification.service';
import { EmailService } from './email.service';
import { createLogger } from '../utils/logger';
import database from '../utils/database';
import { SubscriptionService } from './subscription.service';

const logger = createLogger('InventoryService');
const inventoryModel = new InventoryModel(database.pool);

/**
 * Service for inventory management operations
 */
export class InventoryService {
  private notificationService: NotificationService;

  constructor() {
    const emailService = EmailService.createFromEnv();
    this.notificationService = new NotificationService(database.pool, emailService);
  }
  /**
   * Create a new inventory item
   * @param data Inventory item creation data
   * @returns Created inventory item
   */
  async createInventoryItem(data: CreateInventoryItemRequest): Promise<InventoryItem> {
    try {
      logger.info('Creating new inventory item', { 
        name: data.name, 
        tenantId: data.tenantId 
      });
      
      // Check if tenant has access to inventory feature
      const hasAccess = await subscriptionService.validateFeatureAccess(
        data.tenantId,
        'inventory'
      );
      
      if (!hasAccess) {
        throw new Error('Subscription does not include inventory management feature');
      }
      
      // Check inventory quota
      const quotaCheck = await subscriptionService.checkQuota(
        data.tenantId,
        'inventory_items'
      );
      
      if (!quotaCheck.allowed) {
        throw new Error(`Inventory item limit reached: ${quotaCheck.currentUsage}/${quotaCheck.limit}`);
      }
      
      return await inventoryModel.createInventoryItem(data);
    } catch (error) {
      logger.error('Failed to create inventory item', { 
        error, 
        name: data.name, 
        tenantId: data.tenantId 
      });
      throw error;
    }
  }
  
  /**
   * Update an existing inventory item
   * @param id Inventory item ID
   * @param data Updated inventory item data
   * @param tenantId Tenant ID
   * @returns Updated inventory item
   */
  async updateInventoryItem(
    id: string, 
    data: UpdateInventoryItemRequest, 
    tenantId: string
  ): Promise<InventoryItem> {
    try {
      logger.info('Updating inventory item', { id, tenantId });
      
      // Check if tenant has access to inventory feature
      const hasAccess = await subscriptionService.validateFeatureAccess(
        tenantId,
        'inventory'
      );
      
      if (!hasAccess) {
        throw new Error('Subscription does not include inventory management feature');
      }
      
      return await inventoryModel.updateInventoryItem(id, data, tenantId);
    } catch (error) {
      logger.error('Failed to update inventory item', { error, id, tenantId });
      throw error;
    }
  }
  
  /**
   * Get an inventory item by ID
   * @param id Inventory item ID
   * @param tenantId Tenant ID
   * @returns Inventory item or null if not found
   */
  async getInventoryItem(id: string, tenantId: string): Promise<InventoryItem | null> {
    try {
      logger.info('Getting inventory item by ID', { id, tenantId });
      
      // Check if tenant has access to inventory feature
      const hasAccess = await subscriptionService.validateFeatureAccess(
        tenantId,
        'inventory'
      );
      
      if (!hasAccess) {
        throw new Error('Subscription does not include inventory management feature');
      }
      
      return await inventoryModel.findById(id, tenantId);
    } catch (error) {
      logger.error('Failed to get inventory item', { error, id, tenantId });
      throw error;
    }
  }
  
  /**
   * Delete an inventory item
   * @param id Inventory item ID
   * @param tenantId Tenant ID
   * @returns True if deleted, false if not found
   */
  async deleteInventoryItem(id: string, tenantId: string): Promise<boolean> {
    try {
      logger.info('Deleting inventory item', { id, tenantId });
      
      // Check if tenant has access to inventory feature
      const hasAccess = await subscriptionService.validateFeatureAccess(
        tenantId,
        'inventory'
      );
      
      if (!hasAccess) {
        throw new Error('Subscription does not include inventory management feature');
      }
      
      return await inventoryModel.delete(id, tenantId);
    } catch (error) {
      logger.error('Failed to delete inventory item', { error, id, tenantId });
      throw error;
    }
  }
  
  /**
   * Update inventory stock
   * @param id Inventory item ID
   * @param data Stock update data
   * @param tenantId Tenant ID
   * @param userId User ID (optional)
   * @returns Updated inventory item
   */
  async updateStock(
    id: string, 
    data: UpdateStockRequest, 
    tenantId: string,
    userId?: string
  ): Promise<InventoryItem> {
    try {
      logger.info('Updating inventory stock', { 
        id, 
        tenantId, 
        operation: data.operation,
        quantity: data.quantity
      });
      
      // Check if tenant has access to inventory feature
      const hasAccess = await subscriptionService.validateFeatureAccess(
        tenantId,
        'inventory'
      );
      
      if (!hasAccess) {
        throw new Error('Subscription does not include inventory management feature');
      }
      
      // Validate quantity
      if (data.quantity <= 0) {
        throw new Error('Quantity must be greater than zero');
      }
      
      const updatedItem = await inventoryModel.updateStock(id, data, tenantId, userId);
      
      // Check if item is now below minimum threshold and send alert
      if (updatedItem.currentStock <= updatedItem.minimumThreshold) {
        await this.sendLowStockAlert(updatedItem, tenantId, userId);
      }
      
      return updatedItem;
    } catch (error) {
      logger.error('Failed to update inventory stock', { error, id, tenantId, data });
      throw error;
    }
  }
  
  /**
   * Get stock movement history for an inventory item
   * @param inventoryItemId Inventory item ID
   * @param tenantId Tenant ID
   * @param limit Maximum number of records to return
   * @param offset Offset for pagination
   * @returns Array of stock movements
   */
  async getStockMovements(
    inventoryItemId: string, 
    tenantId: string,
    limit: number = 20,
    offset: number = 0
  ): Promise<StockMovement[]> {
    try {
      logger.info('Getting stock movements', { inventoryItemId, tenantId });
      
      // Check if tenant has access to inventory feature
      const hasAccess = await subscriptionService.validateFeatureAccess(
        tenantId,
        'inventory'
      );
      
      if (!hasAccess) {
        throw new Error('Subscription does not include inventory management feature');
      }
      
      return await inventoryModel.getStockMovements(inventoryItemId, tenantId, limit, offset);
    } catch (error) {
      logger.error('Failed to get stock movements', { error, inventoryItemId, tenantId });
      throw error;
    }
  }
  
  /**
   * Get low stock alerts
   * @param tenantId Tenant ID
   * @returns Array of low stock alerts
   */
  async getLowStockAlerts(tenantId: string): Promise<LowStockAlert[]> {
    try {
      logger.info('Getting low stock alerts', { tenantId });
      
      // Check if tenant has access to inventory feature
      const hasAccess = await subscriptionService.validateFeatureAccess(
        tenantId,
        'inventory'
      );
      
      if (!hasAccess) {
        throw new Error('Subscription does not include inventory management feature');
      }
      
      return await inventoryModel.getLowStockAlerts(tenantId);
    } catch (error) {
      logger.error('Failed to get low stock alerts', { error, tenantId });
      throw error;
    }
  }

  /**
   * Get low stock items (inventory items that are below minimum threshold)
   * @param tenantId Tenant ID
   * @returns Array of inventory items that are low in stock
   */
  async getLowStockItems(tenantId: string): Promise<InventoryItem[]> {
    try {
      logger.info('Getting low stock items', { tenantId });
      
      // Check if tenant has access to inventory feature
      const hasAccess = await subscriptionService.validateFeatureAccess(
        tenantId,
        'inventory'
      );
      
      if (!hasAccess) {
        throw new Error('Subscription does not include inventory management feature');
      }
      
      return await inventoryModel.getLowStockItems(tenantId);
    } catch (error) {
      logger.error('Failed to get low stock items', { error, tenantId });
      throw error;
    }
  }
  
  /**
   * Check inventory availability
   * @param data Inventory check request
   * @param tenantId Tenant ID
   * @returns Inventory availability result
   */
  async checkAvailability(
    data: InventoryCheckRequest, 
    tenantId: string
  ): Promise<InventoryAvailabilityResult> {
    try {
      logger.info('Checking inventory availability', { 
        tenantId, 
        itemCount: data.items.length 
      });
      
      // Check if tenant has access to inventory feature
      const hasAccess = await subscriptionService.validateFeatureAccess(
        tenantId,
        'inventory'
      );
      
      if (!hasAccess) {
        throw new Error('Subscription does not include inventory management feature');
      }
      
      return await inventoryModel.checkAvailability(data, tenantId);
    } catch (error) {
      logger.error('Failed to check inventory availability', { error, tenantId });
      throw error;
    }
  }
  
  /**
   * Generate shopping list
   * @param tenantId Tenant ID
   * @param includeUpcomingOrders Whether to include upcoming orders in calculations
   * @returns Shopping list
   */
  async generateShoppingList(
    tenantId: string,
    includeUpcomingOrders: boolean = true
  ): Promise<ShoppingList> {
    try {
      logger.info('Generating shopping list', { 
        tenantId, 
        includeUpcomingOrders 
      });
      
      // Check if tenant has access to inventory feature
      const hasAccess = await subscriptionService.validateFeatureAccess(
        tenantId,
        'inventory'
      );
      
      if (!hasAccess) {
        throw new Error('Subscription does not include inventory management feature');
      }
      
      return await inventoryModel.generateShoppingList(tenantId, includeUpcomingOrders);
    } catch (error) {
      logger.error('Failed to generate shopping list', { error, tenantId });
      throw error;
    }
  }
  
  /**
   * Search for inventory items with advanced filtering and pagination
   * @param params Search parameters
   * @param tenantId Tenant ID
   * @returns Paginated inventory results
   */
  async searchInventory(
    params: InventorySearchParams,
    tenantId: string
  ): Promise<PaginatedInventoryResponse> {
    try {
      logger.info('Searching inventory', { params, tenantId });
      
      // Check if tenant has access to inventory feature
      const hasAccess = await subscriptionService.validateFeatureAccess(
        tenantId,
        'inventory'
      );
      
      if (!hasAccess) {
        throw new Error('Subscription does not include inventory management feature');
      }
      
      return await inventoryModel.searchInventory(params, tenantId);
    } catch (error) {
      logger.error('Failed to search inventory', { error, params, tenantId });
      throw error;
    }
  }

  /**
   * Send low stock alert notification
   * @param inventoryItem The inventory item that is low on stock
   * @param tenantId Tenant ID
   * @param userId User ID (optional)
   */
  private async sendLowStockAlert(
    inventoryItem: InventoryItem,
    tenantId: string,
    userId?: string
  ): Promise<void> {
    try {
      // Get tenant admin/manager email for notification
      // For now, we'll use a placeholder email - in a real implementation,
      // you would fetch the tenant admin/manager email from the user/tenant model
      const adminEmail = process.env.ADMIN_EMAIL || 'admin@bakery.com';

      await this.notificationService.sendLowStockAlert(
        adminEmail,
        {
          inventoryItem: inventoryItem.name,
          currentStock: inventoryItem.currentStock,
          minimumThreshold: inventoryItem.minimumThreshold
        },
        tenantId,
        userId
      );

      logger.info('Low stock alert sent', {
        inventoryItem: inventoryItem.name,
        currentStock: inventoryItem.currentStock,
        minimumThreshold: inventoryItem.minimumThreshold,
        tenantId
      });
    } catch (error) {
      logger.error('Failed to send low stock alert', {
        error,
        inventoryItem: inventoryItem.name,
        tenantId
      });
      // Don't throw error here to avoid breaking the stock update operation
    }
  }
}

// Export singleton instance
export default new InventoryService();