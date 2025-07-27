import { Pool } from 'pg';
import { 
  OrderStatus, 
  PaymentStatus, 
  CreateOrderRequest,
  UpdateOrderRequest,
  OrderStatusUpdateRequest,
  UpdateOrderItemsRequest
} from '@bakery-crm-erp/shared';
import { OrderModel } from '../models/order.model';

// Mock pg Pool
jest.mock('pg', () => {
  const mockPool = {
    connect: jest.fn().mockReturnValue({
      query: jest.fn(),
      release: jest.fn()
    }),
    query: jest.fn(),
    end: jest.fn()
  };
  
  return {
    Pool: jest.fn(() => mockPool)
  };
});

// Mock logger
jest.mock('../utils/logger', () => ({
  createLogger: jest.fn().mockReturnValue({
    info: jest.fn(),
    error: jest.fn(),
    warn: jest.fn(),
    debug: jest.fn()
  })
}));

// Mock data
const mockTenantId = '123e4567-e89b-12d3-a456-426614174000';
const mockCustomerId = '123e4567-e89b-12d3-a456-426614174001';
const mockRecipeId = '123e4567-e89b-12d3-a456-426614174002';
const mockUserId = '123e4567-e89b-12d3-a456-426614174003';
const mockOrderId = '123e4567-e89b-12d3-a456-426614174004';

describe('Order Model', () => {
  let orderModel: OrderModel;
  let mockClient: any;
  let mockPool: any;
  
  beforeEach(() => {
    jest.clearAllMocks();
    
    mockPool = new Pool();
    mockClient = mockPool.connect();
    orderModel = new OrderModel(mockPool);
    
    // Default mock implementation for client.query
    mockClient.query.mockImplementation((query: string, params: any[]) => {
      if (query.includes('INSERT INTO orders')) {
        return {
          rows: [{
            id: mockOrderId,
            tenant_id: mockTenantId,
            customer_id: mockCustomerId,
            status: 'pending',
            total_amount: '100.00',
            delivery_date: new Date(),
            special_instructions: 'Test instructions',
            payment_status: 'pending',
            payment_details: null,
            is_custom_order: false,
            created_at: new Date(),
            updated_at: new Date()
          }]
        };
      }
      
      if (query.includes('INSERT INTO order_items')) {
        return {
          rows: [{
            id: 'item-1',
            order_id: mockOrderId,
            recipe_id: params[1],
            name: params[2],
            quantity: params[3],
            unit_price: params[4],
            total_price: params[5],
            notes: params[6],
            is_custom: params[7],
            custom_specifications: params[8],
            created_at: new Date(),
            updated_at: new Date()
          }]
        };
      }
      
      if (query.includes('SELECT personal_info')) {
        return {
          rows: [{
            first_name: 'John',
            last_name: 'Doe'
          }]
        };
      }
      
      if (query.includes('SELECT * FROM orders')) {
        return {
          rows: [{
            id: mockOrderId,
            tenant_id: mockTenantId,
            customer_id: mockCustomerId,
            status: 'pending',
            total_amount: '100.00',
            delivery_date: new Date(),
            special_instructions: 'Test instructions',
            payment_status: 'pending',
            payment_details: null,
            is_custom_order: false,
            created_at: new Date(),
            updated_at: new Date(),
            customer_first_name: 'John',
            customer_last_name: 'Doe'
          }]
        };
      }
      
      if (query.includes('SELECT * FROM order_items')) {
        return {
          rows: [{
            id: 'item-1',
            order_id: mockOrderId,
            recipe_id: mockRecipeId,
            name: 'Chocolate Cake',
            quantity: '2.00',
            unit_price: '25.00',
            total_price: '50.00',
            notes: null,
            is_custom: false,
            custom_specifications: null
          }]
        };
      }
      
      if (query.includes('SELECT * FROM order_status_history')) {
        return {
          rows: [{
            id: 'history-1',
            order_id: mockOrderId,
            status: 'pending',
            timestamp: new Date(),
            notes: 'Order created',
            user_id: null,
            user_email: null
          }]
        };
      }
      
      if (query.includes('COUNT(*)')) {
        return {
          rows: [{ count: '1' }]
        };
      }
      
      if (query.includes('check_inventory_availability')) {
        return {
          rows: [{
            result: {
              available: true
            }
          }]
        };
      }
      
      return { rows: [] };
    });
  });

  describe('createOrder', () => {
    it('should create a new order with items', async () => {
      const orderData: CreateOrderRequest = {
        tenantId: mockTenantId,
        customerId: mockCustomerId,
        items: [
          {
            recipeId: mockRecipeId,
            name: 'Chocolate Cake',
            quantity: 2,
            unitPrice: 25,
            isCustom: false
          }
        ],
        deliveryDate: new Date(),
        specialInstructions: 'Test instructions'
      };

      const result = await orderModel.createOrder(orderData);

      expect(result).toBeDefined();
      expect(result.id).toBe(mockOrderId);
      expect(result.customerId).toBe(mockCustomerId);
      expect(result.status).toBe(OrderStatus.PENDING);
      expect(result.items).toHaveLength(1);
      expect(result.items[0].name).toBe('Chocolate Cake');
      expect(mockClient.query).toHaveBeenCalledWith(
        expect.stringContaining('INSERT INTO orders'),
        expect.arrayContaining([mockTenantId, mockCustomerId])
      );
      expect(mockClient.query).toHaveBeenCalledWith(
        expect.stringContaining('INSERT INTO order_items'),
        expect.arrayContaining([mockOrderId, mockRecipeId, 'Chocolate Cake'])
      );
      expect(mockClient.query).toHaveBeenCalledWith(
        expect.stringContaining('INSERT INTO order_status_history'),
        expect.arrayContaining([mockOrderId, OrderStatus.PENDING])
      );
    });
  });

  describe('updateOrder', () => {
    it('should update an existing order', async () => {
      const updateData: UpdateOrderRequest = {
        status: OrderStatus.CONFIRMED,
        deliveryDate: new Date(),
        specialInstructions: 'Updated instructions'
      };

      // Mock getOrderWithItems to return an order first
      jest.spyOn(orderModel, 'getOrderWithItems').mockResolvedValueOnce({
        id: mockOrderId,
        tenantId: mockTenantId,
        customerId: mockCustomerId,
        customerName: 'John Doe',
        status: OrderStatus.PENDING,
        items: [],
        totalAmount: 100,
        deliveryDate: new Date(),
        specialInstructions: 'Test instructions',
        paymentStatus: PaymentStatus.PENDING,
        paymentDetails: null,
        isCustomOrder: false,
        createdAt: new Date(),
        updatedAt: new Date()
      });

      // Mock the transaction method
      jest.spyOn(orderModel as any, 'transaction').mockImplementation(async (callback) => {
        return await callback(mockClient);
      });

      const result = await orderModel.updateOrder(mockOrderId, updateData, mockTenantId);

      expect(result).toBeDefined();
      expect(mockClient.query).toHaveBeenCalledWith(
        expect.stringContaining('UPDATE orders'),
        expect.arrayContaining([OrderStatus.CONFIRMED])
      );
    });
  });

  describe('updateOrderStatus', () => {
    it('should update order status', async () => {
      const statusData: OrderStatusUpdateRequest = {
        status: OrderStatus.CONFIRMED,
        notes: 'Order confirmed'
      };

      // Mock getOrderWithItems to return an order first
      jest.spyOn(orderModel, 'getOrderWithItems').mockResolvedValueOnce({
        id: mockOrderId,
        tenantId: mockTenantId,
        customerId: mockCustomerId,
        customerName: 'John Doe',
        status: OrderStatus.PENDING,
        items: [],
        totalAmount: 100,
        deliveryDate: new Date(),
        specialInstructions: 'Test instructions',
        paymentStatus: PaymentStatus.PENDING,
        paymentDetails: null,
        isCustomOrder: false,
        createdAt: new Date(),
        updatedAt: new Date()
      });

      // Mock the transaction method
      jest.spyOn(orderModel as any, 'transaction').mockImplementation(async (callback) => {
        return await callback(mockClient);
      });

      const result = await orderModel.updateOrderStatus(
        mockOrderId, 
        statusData, 
        mockTenantId, 
        mockUserId
      );

      expect(result).toBeDefined();
      expect(mockClient.query).toHaveBeenCalledWith(
        expect.stringContaining('UPDATE orders'),
        expect.arrayContaining([statusData.status, mockOrderId, mockTenantId])
      );
      expect(mockClient.query).toHaveBeenCalledWith(
        expect.stringContaining('INSERT INTO order_status_history'),
        expect.arrayContaining([mockOrderId, statusData.status, statusData.notes, mockUserId])
      );
    });
  });

  describe('updateOrderItems', () => {
    it('should update order items', async () => {
      const itemsData: UpdateOrderItemsRequest = {
        items: [
          {
            recipeId: mockRecipeId,
            name: 'Chocolate Cake',
            quantity: 3,
            unitPrice: 25,
            isCustom: false
          }
        ]
      };

      // Mock getOrderWithItems to return an order first
      jest.spyOn(orderModel, 'getOrderWithItems').mockResolvedValueOnce({
        id: mockOrderId,
        tenantId: mockTenantId,
        customerId: mockCustomerId,
        customerName: 'John Doe',
        status: OrderStatus.PENDING,
        items: [],
        totalAmount: 100,
        deliveryDate: new Date(),
        specialInstructions: 'Test instructions',
        paymentStatus: PaymentStatus.PENDING,
        paymentDetails: null,
        isCustomOrder: false,
        createdAt: new Date(),
        updatedAt: new Date()
      });

      // Mock the transaction method
      jest.spyOn(orderModel as any, 'transaction').mockImplementation(async (callback) => {
        return await callback(mockClient);
      });

      const result = await orderModel.updateOrderItems(mockOrderId, itemsData, mockTenantId);

      expect(result).toBeDefined();
      expect(mockClient.query).toHaveBeenCalledWith(
        expect.stringContaining('DELETE FROM order_items'),
        expect.arrayContaining([mockOrderId])
      );
      expect(mockClient.query).toHaveBeenCalledWith(
        expect.stringContaining('INSERT INTO order_items'),
        expect.arrayContaining([mockOrderId, mockRecipeId, 'Chocolate Cake'])
      );
    });
  });

  describe('getOrderItems', () => {
    it('should get order items', async () => {
      const result = await orderModel.getOrderItems(mockOrderId, mockTenantId);

      expect(result).toBeDefined();
      expect(result).toHaveLength(1);
      expect(result[0].name).toBe('Chocolate Cake');
      expect(mockClient.query).toHaveBeenCalledWith(
        expect.stringContaining('SELECT * FROM order_items'),
        expect.arrayContaining([mockOrderId])
      );
    });
  });

  describe('getOrderWithItems', () => {
    it('should get order with items', async () => {
      const result = await orderModel.getOrderWithItems(mockOrderId, mockTenantId);

      expect(result).toBeDefined();
      expect(result?.id).toBe(mockOrderId);
      expect(result?.items).toHaveLength(1);
      expect(result?.customerName).toBe('John Doe');
      expect(mockClient.query).toHaveBeenCalledWith(
        expect.stringContaining('SELECT o.*, c.personal_info'),
        expect.arrayContaining([mockOrderId])
      );
      expect(mockClient.query).toHaveBeenCalledWith(
        expect.stringContaining('SELECT * FROM order_items'),
        expect.arrayContaining([mockOrderId])
      );
    });
  });

  describe('getOrderStatusHistory', () => {
    it('should get order status history', async () => {
      const result = await orderModel.getOrderStatusHistory(mockOrderId, mockTenantId);

      expect(result).toBeDefined();
      expect(result).toHaveLength(1);
      expect(result[0].orderId).toBe(mockOrderId);
      expect(result[0].status).toBe(OrderStatus.PENDING);
      expect(mockClient.query).toHaveBeenCalledWith(
        expect.stringContaining('SELECT * FROM order_status_history'),
        expect.arrayContaining([mockOrderId])
      );
    });
  });

  describe('searchOrders', () => {
    it('should search for orders', async () => {
      const params = {
        status: OrderStatus.PENDING,
        pagination: { page: 1, limit: 10 }
      };

      const result = await orderModel.searchOrders(params, mockTenantId);

      expect(result).toBeDefined();
      expect(result.data).toHaveLength(1);
      expect(result.total).toBe(1);
      expect(result.page).toBe(1);
      expect(mockClient.query).toHaveBeenCalledWith(
        expect.stringContaining('SELECT COUNT(*)'),
        expect.arrayContaining([mockTenantId])
      );
      expect(mockClient.query).toHaveBeenCalledWith(
        expect.stringContaining('SELECT o.*, c.personal_info'),
        expect.any(Array)
      );
    });
  });

  describe('checkInventoryAvailability', () => {
    it('should check inventory availability', async () => {
      const checkData = {
        orderId: mockOrderId,
        items: [
          {
            recipeId: mockRecipeId,
            quantity: 2
          }
        ]
      };

      const result = await orderModel.checkInventoryAvailability(checkData, mockTenantId);

      expect(result).toBeDefined();
      expect(result.available).toBe(true);
      expect(mockClient.query).toHaveBeenCalledWith(
        expect.stringContaining('check_inventory_availability'),
        expect.arrayContaining([mockTenantId, JSON.stringify(checkData.items)])
      );
    });
  });
});