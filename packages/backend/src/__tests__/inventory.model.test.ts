import { Pool } from 'pg';
import { InventoryModel } from '../models/inventory.model';
import { 
  CreateInventoryItemRequest, 
  UpdateInventoryItemRequest, 
  UpdateStockRequest,
  InventoryCheckRequest
} from '@bakery-crm-erp/shared';
import { mockPool, mockClient } from './setup';

// Mock the database pool
jest.mock('pg', () => {
  const mockPool = {
    connect: jest.fn().mockResolvedValue(mockClient)
  };
  return { Pool: jest.fn(() => mockPool) };
});

describe('InventoryModel', () => {
  let inventoryModel: InventoryModel;
  const tenantId = '123e4567-e89b-12d3-a456-426614174000';
  
  beforeEach(() => {
    jest.clearAllMocks();
    inventoryModel = new InventoryModel(new Pool());
  });
  
  describe('createInventoryItem', () => {
    it('should create an inventory item', async () => {
      // Mock database responses
      mockClient.query
        // Set tenant context
        .mockResolvedValueOnce({ rows: [] })
        // Insert inventory item
        .mockResolvedValueOnce({ 
          rows: [{ 
            id: '123e4567-e89b-12d3-a456-426614174001',
            tenant_id: tenantId,
            name: 'Flour',
            description: 'All-purpose flour',
            category: 'Baking Ingredients',
            current_stock: 10,
            minimum_threshold: 5,
            unit: 'kg',
            unit_cost: 1.5,
            supplier: 'Supplier Inc.',
            sku: 'FLOUR-001',
            location: 'Shelf A1',
            expiry_date: null,
            allergens: JSON.stringify([{ name: 'gluten', severity: 'moderate' }]),
            tags: JSON.stringify(['baking', 'staple']),
            image_url: null,
            last_stock_update: new Date(),
            created_at: new Date(),
            updated_at: new Date()
          }] 
        })
        // Record initial stock movement
        .mockResolvedValueOnce({ rows: [{ update_inventory_stock: '123e4567-e89b-12d3-a456-426614174002' }] });
      
      const createItemData: CreateInventoryItemRequest = {
        tenantId,
        name: 'Flour',
        description: 'All-purpose flour',
        category: 'Baking Ingredients',
        currentStock: 10,
        minimumThreshold: 5,
        unit: 'kg',
        unitCost: 1.5,
        supplier: 'Supplier Inc.',
        sku: 'FLOUR-001',
        location: 'Shelf A1',
        allergens: [{ name: 'gluten', severity: 'moderate' }],
        tags: ['baking', 'staple']
      };
      
      const result = await inventoryModel.createInventoryItem(createItemData);
      
      expect(result).toBeDefined();
      expect(result.id).toBe('123e4567-e89b-12d3-a456-426614174001');
      expect(result.name).toBe('Flour');
      expect(result.currentStock).toBe(10);
      expect(result.allergens).toHaveLength(1);
      expect(result.allergens[0].name).toBe('gluten');
      expect(mockClient.query).toHaveBeenCalledTimes(3);
      expect(mockClient.release).toHaveBeenCalled();
    });
  });
  
  describe('updateInventoryItem', () => {
    it('should update an inventory item', async () => {
      // Mock database responses
      mockClient.query
        // Set tenant context
        .mockResolvedValueOnce({ rows: [] })
        // Get current inventory item
        .mockResolvedValueOnce({ 
          rows: [{ 
            id: '123e4567-e89b-12d3-a456-426614174001',
            tenant_id: tenantId,
            name: 'Flour',
            description: 'All-purpose flour',
            category: 'Baking Ingredients',
            current_stock: 10,
            minimum_threshold: 5,
            unit: 'kg',
            unit_cost: 1.5,
            supplier: 'Supplier Inc.',
            sku: 'FLOUR-001',
            location: 'Shelf A1',
            expiry_date: null,
            allergens: JSON.stringify([{ name: 'gluten', severity: 'moderate' }]),
            tags: JSON.stringify(['baking', 'staple']),
            image_url: null,
            last_stock_update: new Date(),
            created_at: new Date(),
            updated_at: new Date()
          }] 
        })
        // Update inventory item
        .mockResolvedValueOnce({ 
          rows: [{ 
            id: '123e4567-e89b-12d3-a456-426614174001',
            tenant_id: tenantId,
            name: 'Organic Flour',
            description: 'Organic all-purpose flour',
            category: 'Baking Ingredients',
            current_stock: 10,
            minimum_threshold: 8,
            unit: 'kg',
            unit_cost: 2.5,
            supplier: 'Organic Supplier Inc.',
            sku: 'FLOUR-001',
            location: 'Shelf A1',
            expiry_date: null,
            allergens: JSON.stringify([{ name: 'gluten', severity: 'moderate' }]),
            tags: JSON.stringify(['baking', 'staple', 'organic']),
            image_url: null,
            last_stock_update: new Date(),
            created_at: new Date(),
            updated_at: new Date()
          }] 
        });
      
      const updateItemData: UpdateInventoryItemRequest = {
        name: 'Organic Flour',
        description: 'Organic all-purpose flour',
        minimumThreshold: 8,
        unitCost: 2.5,
        supplier: 'Organic Supplier Inc.',
        tags: ['baking', 'staple', 'organic']
      };
      
      const result = await inventoryModel.updateInventoryItem('123e4567-e89b-12d3-a456-426614174001', updateItemData, tenantId);
      
      expect(result).toBeDefined();
      expect(result.name).toBe('Organic Flour');
      expect(result.description).toBe('Organic all-purpose flour');
      expect(result.minimumThreshold).toBe(8);
      expect(result.unitCost).toBe(2.5);
      expect(result.supplier).toBe('Organic Supplier Inc.');
      expect(result.tags).toContain('organic');
      expect(mockClient.query).toHaveBeenCalledTimes(3);
      expect(mockClient.release).toHaveBeenCalled();
    });
  });
  
  describe('updateStock', () => {
    it('should update inventory stock', async () => {
      // Mock database responses
      mockClient.query
        // Set tenant context
        .mockResolvedValueOnce({ rows: [] })
        // Update stock using database function
        .mockResolvedValueOnce({ rows: [{ update_inventory_stock: '123e4567-e89b-12d3-a456-426614174002' }] })
        // Get updated inventory item
        .mockResolvedValueOnce({ 
          rows: [{ 
            id: '123e4567-e89b-12d3-a456-426614174001',
            tenant_id: tenantId,
            name: 'Flour',
            description: 'All-purpose flour',
            category: 'Baking Ingredients',
            current_stock: 15,
            minimum_threshold: 5,
            unit: 'kg',
            unit_cost: 1.5,
            supplier: 'Supplier Inc.',
            sku: 'FLOUR-001',
            location: 'Shelf A1',
            expiry_date: null,
            allergens: JSON.stringify([{ name: 'gluten', severity: 'moderate' }]),
            tags: JSON.stringify(['baking', 'staple']),
            image_url: null,
            last_stock_update: new Date(),
            created_at: new Date(),
            updated_at: new Date()
          }] 
        });
      
      const updateStockData: UpdateStockRequest = {
        quantity: 5,
        operation: 'add',
        reason: 'Restocking',
        reference: 'PO-12345'
      };
      
      const result = await inventoryModel.updateStock('123e4567-e89b-12d3-a456-426614174001', updateStockData, tenantId, '123e4567-e89b-12d3-a456-426614174099');
      
      expect(result).toBeDefined();
      expect(result.currentStock).toBe(15);
      expect(mockClient.query).toHaveBeenCalledTimes(3);
      expect(mockClient.release).toHaveBeenCalled();
    });
  });
  
  describe('getStockMovements', () => {
    it('should get stock movement history', async () => {
      // Mock database responses
      mockClient.query
        // Set tenant context
        .mockResolvedValueOnce({ rows: [] })
        // Get stock movements
        .mockResolvedValueOnce({ 
          rows: [
            { 
              id: '123e4567-e89b-12d3-a456-426614174002',
              tenant_id: tenantId,
              inventory_item_id: '123e4567-e89b-12d3-a456-426614174001',
              quantity: 5,
              operation: 'add',
              previous_stock: 10,
              new_stock: 15,
              reason: 'Restocking',
              reference: 'PO-12345',
              user_id: '123e4567-e89b-12d3-a456-426614174099',
              user_email: 'user@example.com',
              created_at: new Date()
            },
            { 
              id: '123e4567-e89b-12d3-a456-426614174003',
              tenant_id: tenantId,
              inventory_item_id: '123e4567-e89b-12d3-a456-426614174001',
              quantity: 10,
              operation: 'set',
              previous_stock: 0,
              new_stock: 10,
              reason: 'Initial stock',
              reference: null,
              user_id: null,
              user_email: null,
              created_at: new Date(Date.now() - 86400000) // 1 day ago
            }
          ] 
        });
      
      const result = await inventoryModel.getStockMovements('123e4567-e89b-12d3-a456-426614174001', tenantId);
      
      expect(result).toBeDefined();
      expect(result).toHaveLength(2);
      expect(result[0].operation).toBe('add');
      expect(result[0].quantity).toBe(5);
      expect(result[0].previousStock).toBe(10);
      expect(result[0].newStock).toBe(15);
      expect(result[1].operation).toBe('set');
      expect(result[1].reason).toBe('Initial stock');
      expect(mockClient.query).toHaveBeenCalledTimes(2);
      expect(mockClient.release).toHaveBeenCalled();
    });
  });
  
  describe('getLowStockAlerts', () => {
    it('should get low stock alerts', async () => {
      // Mock database responses
      mockClient.query
        // Set tenant context
        .mockResolvedValueOnce({ rows: [] })
        // Get low stock alerts
        .mockResolvedValueOnce({ 
          rows: [
            { 
              inventory_item_id: '123e4567-e89b-12d3-a456-426614174001',
              name: 'Flour',
              current_stock: 2,
              minimum_threshold: 5,
              unit: 'kg',
              deficit_amount: 3,
              category: 'Baking Ingredients',
              supplier: 'Supplier Inc.'
            },
            { 
              inventory_item_id: '123e4567-e89b-12d3-a456-426614174004',
              name: 'Sugar',
              current_stock: 1,
              minimum_threshold: 3,
              unit: 'kg',
              deficit_amount: 2,
              category: 'Baking Ingredients',
              supplier: 'Supplier Inc.'
            }
          ] 
        });
      
      const result = await inventoryModel.getLowStockAlerts(tenantId);
      
      expect(result).toBeDefined();
      expect(result).toHaveLength(2);
      expect(result[0].name).toBe('Flour');
      expect(result[0].deficitAmount).toBe(3);
      expect(result[1].name).toBe('Sugar');
      expect(result[1].deficitAmount).toBe(2);
      expect(mockClient.query).toHaveBeenCalledTimes(2);
      expect(mockClient.release).toHaveBeenCalled();
    });
  });
  
  describe('checkAvailability', () => {
    it('should check inventory availability', async () => {
      // Mock database responses
      mockClient.query
        // Set tenant context
        .mockResolvedValueOnce({ rows: [] })
        // Check availability
        .mockResolvedValueOnce({ 
          rows: [{ 
            result: {
              available: false,
              items: [
                {
                  inventoryItemId: '123e4567-e89b-12d3-a456-426614174001',
                  name: 'Flour',
                  available: true,
                  requiredQuantity: 2,
                  availableQuantity: 10,
                  unit: 'kg'
                },
                {
                  inventoryItemId: '123e4567-e89b-12d3-a456-426614174004',
                  name: 'Sugar',
                  available: false,
                  requiredQuantity: 5,
                  availableQuantity: 3,
                  unit: 'kg',
                  deficitAmount: 2
                }
              ]
            }
          }] 
        });
      
      const checkRequest: InventoryCheckRequest = {
        items: [
          { inventoryItemId: '123e4567-e89b-12d3-a456-426614174001', requiredQuantity: 2 },
          { inventoryItemId: '123e4567-e89b-12d3-a456-426614174004', requiredQuantity: 5 }
        ]
      };
      
      const result = await inventoryModel.checkAvailability(checkRequest, tenantId);
      
      expect(result).toBeDefined();
      expect(result.available).toBe(false);
      expect(result.items).toHaveLength(2);
      expect(result.items[0].available).toBe(true);
      expect(result.items[1].available).toBe(false);
      expect(result.items[1].deficitAmount).toBe(2);
      expect(mockClient.query).toHaveBeenCalledTimes(2);
      expect(mockClient.release).toHaveBeenCalled();
    });
  });
  
  describe('generateShoppingList', () => {
    it('should generate a shopping list', async () => {
      // Mock database responses
      mockClient.query
        // Set tenant context
        .mockResolvedValueOnce({ rows: [] })
        // Generate shopping list
        .mockResolvedValueOnce({ 
          rows: [{ 
            result: {
              items: [
                {
                  inventoryItemId: '123e4567-e89b-12d3-a456-426614174001',
                  name: 'Flour',
                  currentStock: 2,
                  minimumThreshold: 5,
                  suggestedOrderQuantity: 3,
                  unit: 'kg',
                  unitCost: 1.5,
                  estimatedCost: 4.5,
                  supplier: 'Supplier Inc.',
                  category: 'Baking Ingredients',
                  priority: 'medium'
                },
                {
                  inventoryItemId: '123e4567-e89b-12d3-a456-426614174004',
                  name: 'Sugar',
                  currentStock: 0,
                  minimumThreshold: 3,
                  suggestedOrderQuantity: 3,
                  unit: 'kg',
                  unitCost: 1.2,
                  estimatedCost: 3.6,
                  supplier: 'Supplier Inc.',
                  category: 'Baking Ingredients',
                  priority: 'high'
                }
              ],
              totalEstimatedCost: 8.1,
              generatedAt: new Date()
            }
          }] 
        });
      
      const result = await inventoryModel.generateShoppingList(tenantId, true);
      
      expect(result).toBeDefined();
      expect(result.items).toHaveLength(2);
      expect(result.totalEstimatedCost).toBe(8.1);
      expect(result.items[0].name).toBe('Flour');
      expect(result.items[0].suggestedOrderQuantity).toBe(3);
      expect(result.items[1].name).toBe('Sugar');
      expect(result.items[1].priority).toBe('high');
      expect(mockClient.query).toHaveBeenCalledTimes(2);
      expect(mockClient.release).toHaveBeenCalled();
    });
  });
  
  describe('searchInventory', () => {
    it('should search for inventory items with filtering and pagination', async () => {
      // Mock database responses
      mockClient.query
        // Set tenant context
        .mockResolvedValueOnce({ rows: [] })
        // Get count
        .mockResolvedValueOnce({ rows: [{ count: '2' }] })
        // Get data
        .mockResolvedValueOnce({ 
          rows: [
            { 
              id: '123e4567-e89b-12d3-a456-426614174001',
              tenant_id: tenantId,
              name: 'Flour',
              description: 'All-purpose flour',
              category: 'Baking Ingredients',
              current_stock: 10,
              minimum_threshold: 5,
              unit: 'kg',
              unit_cost: 1.5,
              supplier: 'Supplier Inc.',
              sku: 'FLOUR-001',
              location: 'Shelf A1',
              expiry_date: null,
              allergens: JSON.stringify([{ name: 'gluten', severity: 'moderate' }]),
              tags: JSON.stringify(['baking', 'staple']),
              image_url: null,
              last_stock_update: new Date(),
              created_at: new Date(),
              updated_at: new Date()
            },
            { 
              id: '123e4567-e89b-12d3-a456-426614174004',
              tenant_id: tenantId,
              name: 'Sugar',
              description: 'White granulated sugar',
              category: 'Baking Ingredients',
              current_stock: 3,
              minimum_threshold: 3,
              unit: 'kg',
              unit_cost: 1.2,
              supplier: 'Supplier Inc.',
              sku: 'SUGAR-001',
              location: 'Shelf A2',
              expiry_date: null,
              allergens: JSON.stringify([]),
              tags: JSON.stringify(['baking', 'staple']),
              image_url: null,
              last_stock_update: new Date(),
              created_at: new Date(),
              updated_at: new Date()
            }
          ] 
        });
      
      const result = await inventoryModel.searchInventory({
        category: 'Baking Ingredients',
        tags: ['baking'],
        pagination: { page: 1, limit: 10 },
        sortBy: 'name',
        sortDirection: 'asc'
      }, tenantId);
      
      expect(result).toBeDefined();
      expect(result.data).toHaveLength(2);
      expect(result.total).toBe(2);
      expect(result.page).toBe(1);
      expect(result.limit).toBe(10);
      expect(result.totalPages).toBe(1);
      expect(result.data[0].name).toBe('Flour');
      expect(result.data[1].name).toBe('Sugar');
      expect(mockClient.query).toHaveBeenCalledTimes(3);
      expect(mockClient.release).toHaveBeenCalled();
    });
  });
});