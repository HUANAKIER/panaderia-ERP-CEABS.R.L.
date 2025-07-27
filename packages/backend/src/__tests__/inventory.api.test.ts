import request from 'supertest';
import express from 'express';
import inventoryController from '../controllers/inventory.controller';
import inventoryService from '../services/inventory.service';
import { authMiddleware } from '../middleware/auth.middleware';

// Mock dependencies
jest.mock('../services/inventory.service');
jest.mock('../middleware/auth.middleware', () => ({
  authMiddleware: jest.fn((req, res, next) => {
    req.user = {
      id: '123e4567-e89b-12d3-a456-426614174099',
      tenantId: '123e4567-e89b-12d3-a456-426614174000',
      email: 'user@example.com',
      role: 'admin'
    };
    next();
  })
}));

// Create Express app for testing
const app = express();
app.use(express.json());

// Setup routes
app.post('/api/inventory', inventoryController.createInventoryItem);
app.get('/api/inventory/:id', inventoryController.getInventoryItem);
app.put('/api/inventory/:id', inventoryController.updateInventoryItem);
app.delete('/api/inventory/:id', inventoryController.deleteInventoryItem);
app.put('/api/inventory/:id/stock', inventoryController.updateStock);
app.get('/api/inventory/:id/stock-movements', inventoryController.getStockMovements);
app.get('/api/inventory', inventoryController.searchInventory);
app.get('/api/inventory/low-stock-alerts', inventoryController.getLowStockAlerts);
app.post('/api/inventory/check-availability', inventoryController.checkAvailability);
app.get('/api/inventory/shopping-list', inventoryController.generateShoppingList);

describe('Inventory API', () => {
  const tenantId = '123e4567-e89b-12d3-a456-426614174000';
  
  beforeEach(() => {
    jest.clearAllMocks();
  });
  
  describe('POST /api/inventory', () => {
    it('should create a new inventory item', async () => {
      const mockItem = {
        id: '123e4567-e89b-12d3-a456-426614174001',
        name: 'Flour',
        description: 'All-purpose flour',
        category: 'Baking Ingredients',
        currentStock: 10,
        minimumThreshold: 5,
        unit: 'kg',
        unitCost: 1.5,
        tenantId
      };
      
      (inventoryService.createInventoryItem as jest.Mock).mockResolvedValue(mockItem);
      
      const response = await request(app)
        .post('/api/inventory')
        .send({
          name: 'Flour',
          description: 'All-purpose flour',
          category: 'Baking Ingredients',
          currentStock: 10,
          minimumThreshold: 5,
          unit: 'kg',
          unitCost: 1.5,
          allergens: [{ name: 'gluten', severity: 'moderate' }],
          tags: ['baking', 'staple']
        });
      
      expect(response.status).toBe(201);
      expect(response.body).toEqual(mockItem);
      expect(inventoryService.createInventoryItem).toHaveBeenCalledWith(expect.objectContaining({
        name: 'Flour',
        tenantId
      }));
    });
    
    it('should return 403 when subscription does not include inventory feature', async () => {
      (inventoryService.createInventoryItem as jest.Mock).mockRejectedValue(
        new Error('Subscription does not include inventory management feature')
      );
      
      const response = await request(app)
        .post('/api/inventory')
        .send({
          name: 'Flour',
          description: 'All-purpose flour',
          category: 'Baking Ingredients',
          currentStock: 10,
          minimumThreshold: 5,
          unit: 'kg',
          unitCost: 1.5
        });
      
      expect(response.status).toBe(403);
      expect(response.body.error).toContain('Subscription does not include');
    });
  });
  
  describe('PUT /api/inventory/:id', () => {
    it('should update an inventory item', async () => {
      const mockItem = {
        id: '123e4567-e89b-12d3-a456-426614174001',
        name: 'Organic Flour',
        description: 'Organic all-purpose flour',
        tenantId
      };
      
      (inventoryService.updateInventoryItem as jest.Mock).mockResolvedValue(mockItem);
      
      const response = await request(app)
        .put('/api/inventory/123e4567-e89b-12d3-a456-426614174001')
        .send({
          name: 'Organic Flour',
          description: 'Organic all-purpose flour'
        });
      
      expect(response.status).toBe(200);
      expect(response.body).toEqual(mockItem);
      expect(inventoryService.updateInventoryItem).toHaveBeenCalledWith(
        '123e4567-e89b-12d3-a456-426614174001',
        {
          name: 'Organic Flour',
          description: 'Organic all-purpose flour'
        },
        tenantId
      );
    });
    
    it('should return 404 when inventory item is not found', async () => {
      (inventoryService.updateInventoryItem as jest.Mock).mockRejectedValue(
        new Error('Inventory item with ID 123e4567-e89b-12d3-a456-426614174001 not found')
      );
      
      const response = await request(app)
        .put('/api/inventory/123e4567-e89b-12d3-a456-426614174001')
        .send({
          name: 'Organic Flour'
        });
      
      expect(response.status).toBe(404);
      expect(response.body.error).toContain('not found');
    });
  });
  
  describe('GET /api/inventory/:id', () => {
    it('should get an inventory item by ID', async () => {
      const mockItem = {
        id: '123e4567-e89b-12d3-a456-426614174001',
        name: 'Flour',
        tenantId
      };
      
      (inventoryService.getInventoryItem as jest.Mock).mockResolvedValue(mockItem);
      
      const response = await request(app)
        .get('/api/inventory/123e4567-e89b-12d3-a456-426614174001');
      
      expect(response.status).toBe(200);
      expect(response.body).toEqual(mockItem);
      expect(inventoryService.getInventoryItem).toHaveBeenCalledWith(
        '123e4567-e89b-12d3-a456-426614174001',
        tenantId
      );
    });
    
    it('should return 404 when inventory item is not found', async () => {
      (inventoryService.getInventoryItem as jest.Mock).mockResolvedValue(null);
      
      const response = await request(app)
        .get('/api/inventory/123e4567-e89b-12d3-a456-426614174001');
      
      expect(response.status).toBe(404);
      expect(response.body.error).toContain('not found');
    });
  });
  
  describe('DELETE /api/inventory/:id', () => {
    it('should delete an inventory item', async () => {
      (inventoryService.deleteInventoryItem as jest.Mock).mockResolvedValue(true);
      
      const response = await request(app)
        .delete('/api/inventory/123e4567-e89b-12d3-a456-426614174001');
      
      expect(response.status).toBe(204);
      expect(inventoryService.deleteInventoryItem).toHaveBeenCalledWith(
        '123e4567-e89b-12d3-a456-426614174001',
        tenantId
      );
    });
    
    it('should return 404 when inventory item is not found', async () => {
      (inventoryService.deleteInventoryItem as jest.Mock).mockResolvedValue(false);
      
      const response = await request(app)
        .delete('/api/inventory/123e4567-e89b-12d3-a456-426614174001');
      
      expect(response.status).toBe(404);
      expect(response.body.error).toContain('not found');
    });
  });
  
  describe('PUT /api/inventory/:id/stock', () => {
    it('should update inventory stock', async () => {
      const mockItem = {
        id: '123e4567-e89b-12d3-a456-426614174001',
        name: 'Flour',
        currentStock: 15,
        tenantId
      };
      
      (inventoryService.updateStock as jest.Mock).mockResolvedValue(mockItem);
      
      const response = await request(app)
        .put('/api/inventory/123e4567-e89b-12d3-a456-426614174001/stock')
        .send({
          quantity: 5,
          operation: 'add',
          reason: 'Restocking'
        });
      
      expect(response.status).toBe(200);
      expect(response.body).toEqual(mockItem);
      expect(inventoryService.updateStock).toHaveBeenCalledWith(
        '123e4567-e89b-12d3-a456-426614174001',
        {
          quantity: 5,
          operation: 'add',
          reason: 'Restocking'
        },
        tenantId,
        '123e4567-e89b-12d3-a456-426614174099'
      );
    });
    
    it('should return 400 when trying to reduce stock below zero', async () => {
      (inventoryService.updateStock as jest.Mock).mockRejectedValue(
        new Error('Cannot reduce stock below zero. Current stock: 2, Requested reduction: 5')
      );
      
      const response = await request(app)
        .put('/api/inventory/123e4567-e89b-12d3-a456-426614174001/stock')
        .send({
          quantity: 5,
          operation: 'subtract',
          reason: 'Production'
        });
      
      expect(response.status).toBe(400);
      expect(response.body.error).toContain('below zero');
    });
  });
  
  describe('GET /api/inventory/:id/stock-movements', () => {
    it('should get stock movement history', async () => {
      const mockMovements = [
        {
          id: '123e4567-e89b-12d3-a456-426614174002',
          inventoryItemId: '123e4567-e89b-12d3-a456-426614174001',
          quantity: 5,
          operation: 'add',
          previousStock: 10,
          newStock: 15
        }
      ];
      
      (inventoryService.getStockMovements as jest.Mock).mockResolvedValue(mockMovements);
      
      const response = await request(app)
        .get('/api/inventory/123e4567-e89b-12d3-a456-426614174001/stock-movements?limit=10&offset=0');
      
      expect(response.status).toBe(200);
      expect(response.body).toEqual(mockMovements);
      expect(inventoryService.getStockMovements).toHaveBeenCalledWith(
        '123e4567-e89b-12d3-a456-426614174001',
        tenantId,
        10,
        0
      );
    });
  });
  
  describe('GET /api/inventory/low-stock-alerts', () => {
    it('should get low stock alerts', async () => {
      const mockAlerts = [
        {
          inventoryItemId: '123e4567-e89b-12d3-a456-426614174001',
          name: 'Flour',
          currentStock: 2,
          minimumThreshold: 5,
          deficitAmount: 3
        }
      ];
      
      (inventoryService.getLowStockAlerts as jest.Mock).mockResolvedValue(mockAlerts);
      
      const response = await request(app)
        .get('/api/inventory/low-stock-alerts');
      
      expect(response.status).toBe(200);
      expect(response.body).toEqual(mockAlerts);
      expect(inventoryService.getLowStockAlerts).toHaveBeenCalledWith(tenantId);
    });
  });
  
  describe('POST /api/inventory/check-availability', () => {
    it('should check inventory availability', async () => {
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
      
      (inventoryService.checkAvailability as jest.Mock).mockResolvedValue(mockResult);
      
      const response = await request(app)
        .post('/api/inventory/check-availability')
        .send({
          items: [
            { inventoryItemId: '123e4567-e89b-12d3-a456-426614174001', requiredQuantity: 2 }
          ]
        });
      
      expect(response.status).toBe(200);
      expect(response.body).toEqual(mockResult);
      expect(inventoryService.checkAvailability).toHaveBeenCalledWith(
        {
          items: [
            { inventoryItemId: '123e4567-e89b-12d3-a456-426614174001', requiredQuantity: 2 }
          ]
        },
        tenantId
      );
    });
  });
  
  describe('GET /api/inventory/shopping-list', () => {
    it('should generate shopping list', async () => {
      const mockList = {
        items: [
          {
            inventoryItemId: '123e4567-e89b-12d3-a456-426614174001',
            name: 'Flour',
            suggestedOrderQuantity: 3
          }
        ],
        totalEstimatedCost: 4.5,
        generatedAt: new Date().toISOString()
      };
      
      (inventoryService.generateShoppingList as jest.Mock).mockResolvedValue(mockList);
      
      const response = await request(app)
        .get('/api/inventory/shopping-list?includeUpcomingOrders=true');
      
      expect(response.status).toBe(200);
      expect(response.body).toEqual(mockList);
      expect(inventoryService.generateShoppingList).toHaveBeenCalledWith(tenantId, true);
    });
  });
  
  describe('GET /api/inventory', () => {
    it('should search inventory items', async () => {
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
      
      (inventoryService.searchInventory as jest.Mock).mockResolvedValue(mockResult);
      
      const response = await request(app)
        .get('/api/inventory?category=Baking%20Ingredients&lowStock=true&page=1&limit=20');
      
      expect(response.status).toBe(200);
      expect(response.body).toEqual(mockResult);
      expect(inventoryService.searchInventory).toHaveBeenCalledWith(
        expect.objectContaining({
          category: 'Baking Ingredients',
          lowStock: true,
          pagination: { page: 1, limit: 20 }
        }),
        tenantId
      );
    });
  });
});