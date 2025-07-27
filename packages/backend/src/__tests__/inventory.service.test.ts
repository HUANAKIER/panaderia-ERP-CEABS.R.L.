import inventoryService from '../services/inventory.service';
import { InventoryModel } from '../models/inventory.model';
import subscriptionService from '../services/subscription.service';
import { 
  CreateInventoryItemRequest, 
  UpdateInventoryItemRequest, 
  UpdateStockRequest,
  InventoryCheckRequest
} from '@bakery-crm-erp/shared';

// Mock dependencies
jest.mock('../models/inventory.model');
jest.mock('../services/subscription.service');
jest.mock('../utils/database', () => ({
  pool: {}
}));

describe('InventoryService', () => {
  const tenantId = '123e4567-e89b-12d3-a456-426614174000';
  const userId = '123e4567-e89b-12d3-a456-426614174099';
  
  beforeEach(() => {
    jest.clearAllMocks();
    
    // Mock subscription service
    (subscriptionService.validateFeatureAccess as jest.Mock).mockResolvedValue(true);
    (subscriptionService.checkQuota as jest.Mock).mockResolvedValue({ allowed: true, currentUsage: 5, limit: 10 });
  });
  
  describe('createInventoryItem', () => {
    it('should create an inventory item when subscription allows', async () => {
      // Mock inventory model
      const mockItem = {
        id: '123e4567-e89b-12d3-a456-426614174001',
        name: 'Flour',
        tenantId
      };
      
      (InventoryModel.prototype.createInventoryItem as jest.Mock).mockResolvedValue(mockItem);
      
      const createItemData: CreateInventoryItemRequest = {
        tenantId,
        name: 'Flour',
        description: 'All-purpose flour',
        category: 'Baking Ingredients',
        currentStock: 10,
        minimumThreshold: 5,
        unit: 'kg',
        unitCost: 1.5,
        allergens: [{ name: 'gluten', severity: 'moderate' }],
        tags: ['baking', 'staple']
      };
      
      const result = await inventoryService.createInventoryItem(createItemData);
      
      expect(result).toBe(mockItem);
      expect(subscriptionService.validateFeatureAccess).toHaveBeenCalledWith(tenantId, 'inventory');
      expect(subscriptionService.checkQuota).toHaveBeenCalledWith(tenantId, 'inventory_items');
      expect(InventoryModel.prototype.createInventoryItem).toHaveBeenCalledWith(createItemData);
    });
    
    it('should throw error when subscription does not include inventory feature', async () => {
      (subscriptionService.validateFeatureAccess as jest.Mock).mockResolvedValue(false);
      
      const createItemData: CreateInventoryItemRequest = {
        tenantId,
        name: 'Flour',
        description: 'All-purpose flour',
        category: 'Baking Ingredients',
        currentStock: 10,
        minimumThreshold: 5,
        unit: 'kg',
        unitCost: 1.5,
        allergens: [{ name: 'gluten', severity: 'moderate' }],
        tags: ['baking', 'staple']
      };
      
      await expect(inventoryService.createInventoryItem(createItemData)).rejects.toThrow(
        'Subscription does not include inventory management feature'
      );
      
      expect(InventoryModel.prototype.createInventoryItem).not.toHaveBeenCalled();
    });
    
    it('should throw error when quota is exceeded', async () => {
      (subscriptionService.checkQuota as jest.Mock).mockResolvedValue({ allowed: false, currentUsage: 10, limit: 10 });
      
      const createItemData: CreateInventoryItemRequest = {
        tenantId,
        name: 'Flour',
        description: 'All-purpose flour',
        category: 'Baking Ingredients',
        currentStock: 10,
        minimumThreshold: 5,
        unit: 'kg',
        unitCost: 1.5,
        allergens: [{ name: 'gluten', severity: 'moderate' }],
        tags: ['baking', 'staple']
      };
      
      await expect(inventoryService.createInventoryItem(createItemData)).rejects.toThrow(
        'Inventory item limit reached: 10/10'
      );
      
      expect(InventoryModel.prototype.createInventoryItem).not.toHaveBeenCalled();
    });
  });
  
  describe('updateInventoryItem', () => {
    it('should update an inventory item when subscription allows', async () => {
      // Mock inventory model
      const mockItem = {
        id: '123e4567-e89b-12d3-a456-426614174001',
        name: 'Organic Flour',
        tenantId
      };
      
      (InventoryModel.prototype.updateInventoryItem as jest.Mock).mockResolvedValue(mockItem);
      
      const updateItemData: UpdateInventoryItemRequest = {
        name: 'Organic Flour',
        description: 'Organic all-purpose flour',
        minimumThreshold: 8
      };
      
      const result = await inventoryService.updateInventoryItem('123e4567-e89b-12d3-a456-426614174001', updateItemData, tenantId);
      
      expect(result).toBe(mockItem);
      expect(subscriptionService.validateFeatureAccess).toHaveBeenCalledWith(tenantId, 'inventory');
      expect(InventoryModel.prototype.updateInventoryItem).toHaveBeenCalledWith('123e4567-e89b-12d3-a456-426614174001', updateItemData, tenantId);
    });
  });
  
  describe('getInventoryItem', () => {
    it('should get an inventory item when subscription allows', async () => {
      // Mock inventory model
      const mockItem = {
        id: '123e4567-e89b-12d3-a456-426614174001',
        name: 'Flour',
        tenantId
      };
      
      (InventoryModel.prototype.findById as jest.Mock).mockResolvedValue(mockItem);
      
      const result = await inventoryService.getInventoryItem('123e4567-e89b-12d3-a456-426614174001', tenantId);
      
      expect(result).toBe(mockItem);
      expect(subscriptionService.validateFeatureAccess).toHaveBeenCalledWith(tenantId, 'inventory');
      expect(InventoryModel.prototype.findById).toHaveBeenCalledWith('123e4567-e89b-12d3-a456-426614174001', tenantId);
    });
  });
  
  describe('deleteInventoryItem', () => {
    it('should delete an inventory item when subscription allows', async () => {
      // Mock inventory model
      (InventoryModel.prototype.delete as jest.Mock).mockResolvedValue(true);
      
      const result = await inventoryService.deleteInventoryItem('123e4567-e89b-12d3-a456-426614174001', tenantId);
      
      expect(result).toBe(true);
      expect(subscriptionService.validateFeatureAccess).toHaveBeenCalledWith(tenantId, 'inventory');
      expect(InventoryModel.prototype.delete).toHaveBeenCalledWith('123e4567-e89b-12d3-a456-426614174001', tenantId);
    });
  });
  
  describe('updateStock', () => {
    it('should update inventory stock when subscription allows', async () => {
      // Mock inventory model
      const mockItem = {
        id: '123e4567-e89b-12d3-a456-426614174001',
        name: 'Flour',
        currentStock: 15,
        tenantId
      };
      
      (InventoryModel.prototype.updateStock as jest.Mock).mockResolvedValue(mockItem);
      
      const updateStockData: UpdateStockRequest = {
        quantity: 5,
        operation: 'add',
        reason: 'Restocking'
      };
      
      const result = await inventoryService.updateStock('123e4567-e89b-12d3-a456-426614174001', updateStockData, tenantId, userId);
      
      expect(result).toBe(mockItem);
      expect(subscriptionService.validateFeatureAccess).toHaveBeenCalledWith(tenantId, 'inventory');
      expect(InventoryModel.prototype.updateStock).toHaveBeenCalledWith('123e4567-e89b-12d3-a456-426614174001', updateStockData, tenantId, userId);
    });
    
    it('should throw error when quantity is not positive', async () => {
      const updateStockData: UpdateStockRequest = {
        quantity: 0,
        operation: 'add',
        reason: 'Restocking'
      };
      
      await expect(inventoryService.updateStock('123e4567-e89b-12d3-a456-426614174001', updateStockData, tenantId)).rejects.toThrow(
        'Quantity must be greater than zero'
      );
      
      expect(InventoryModel.prototype.updateStock).not.toHaveBeenCalled();
    });
  });
  
  describe('getStockMovements', () => {
    it('should get stock movements when subscription allows', async () => {
      // Mock inventory model
      const mockMovements = [
        {
          id: '123e4567-e89b-12d3-a456-426614174002',
          inventoryItemId: '123e4567-e89b-12d3-a456-426614174001',
          quantity: 5,
          operation: 'add'
        }
      ];
      
      (InventoryModel.prototype.getStockMovements as jest.Mock).mockResolvedValue(mockMovements);
      
      const result = await inventoryService.getStockMovements('123e4567-e89b-12d3-a456-426614174001', tenantId, 20, 0);
      
      expect(result).toBe(mockMovements);
      expect(subscriptionService.validateFeatureAccess).toHaveBeenCalledWith(tenantId, 'inventory');
      expect(InventoryModel.prototype.getStockMovements).toHaveBeenCalledWith('123e4567-e89b-12d3-a456-426614174001', tenantId, 20, 0);
    });
  });
  
  describe('getLowStockAlerts', () => {
    it('should get low stock alerts when subscription allows', async () => {
      // Mock inventory model
      const mockAlerts = [
        {
          inventoryItemId: '123e4567-e89b-12d3-a456-426614174001',
          name: 'Flour',
          currentStock: 2,
          minimumThreshold: 5,
          deficitAmount: 3
        }
      ];
      
      (InventoryModel.prototype.getLowStockAlerts as jest.Mock).mockResolvedValue(mockAlerts);
      
      const result = await inventoryService.getLowStockAlerts(tenantId);
      
      expect(result).toBe(mockAlerts);
      expect(subscriptionService.validateFeatureAccess).toHaveBeenCalledWith(tenantId, 'inventory');
      expect(InventoryModel.prototype.getLowStockAlerts).toHaveBeenCalledWith(tenantId);
    });
  });
  
  describe('checkAvailability', () => {
    it('should check inventory availability when subscription allows', async () => {
      // Mock inventory model
      const mockResult = {
        available: true,
        items: [
          {
            inventoryItemId: '123e4567-e89b-12d3-a456-426614174001',
            name: 'Flour',
            available: true,
            requiredQuantity: 2,
            availableQuantity: 10
          }
        ]
      };
      
      (InventoryModel.prototype.checkAvailability as jest.Mock).mockResolvedValue(mockResult);
      
      const checkRequest: InventoryCheckRequest = {
        items: [
          { inventoryItemId: '123e4567-e89b-12d3-a456-426614174001', requiredQuantity: 2 }
        ]
      };
      
      const result = await inventoryService.checkAvailability(checkRequest, tenantId);
      
      expect(result).toBe(mockResult);
      expect(subscriptionService.validateFeatureAccess).toHaveBeenCalledWith(tenantId, 'inventory');
      expect(InventoryModel.prototype.checkAvailability).toHaveBeenCalledWith(checkRequest, tenantId);
    });
  });
  
  describe('generateShoppingList', () => {
    it('should generate shopping list when subscription allows', async () => {
      // Mock inventory model
      const mockList = {
        items: [
          {
            inventoryItemId: '123e4567-e89b-12d3-a456-426614174001',
            name: 'Flour',
            suggestedOrderQuantity: 3
          }
        ],
        totalEstimatedCost: 4.5,
        generatedAt: new Date()
      };
      
      (InventoryModel.prototype.generateShoppingList as jest.Mock).mockResolvedValue(mockList);
      
      const result = await inventoryService.generateShoppingList(tenantId, true);
      
      expect(result).toBe(mockList);
      expect(subscriptionService.validateFeatureAccess).toHaveBeenCalledWith(tenantId, 'inventory');
      expect(InventoryModel.prototype.generateShoppingList).toHaveBeenCalledWith(tenantId, true);
    });
  });
  
  describe('searchInventory', () => {
    it('should search inventory when subscription allows', async () => {
      // Mock inventory model
      const mockResult = {
        data: [
          {
            id: '123e4567-e89b-12d3-a456-426614174001',
            name: 'Flour'
          }
        ],
        total: 1,
        page: 1,
        limit: 20,
        totalPages: 1
      };
      
      (InventoryModel.prototype.searchInventory as jest.Mock).mockResolvedValue(mockResult);
      
      const searchParams = {
        category: 'Baking Ingredients',
        pagination: { page: 1, limit: 20 }
      };
      
      const result = await inventoryService.searchInventory(searchParams, tenantId);
      
      expect(result).toBe(mockResult);
      expect(subscriptionService.validateFeatureAccess).toHaveBeenCalledWith(tenantId, 'inventory');
      expect(InventoryModel.prototype.searchInventory).toHaveBeenCalledWith(searchParams, tenantId);
    });
  });
});