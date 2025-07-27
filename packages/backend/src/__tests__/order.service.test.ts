import { 
  OrderStatus, 
  PaymentStatus, 
  CreateOrderRequest,
  UpdateOrderRequest,
  OrderStatusUpdateRequest,
  UpdateOrderItemsRequest,
  OrderInventoryCheck
} from '@bakery-crm-erp/shared';
import orderService from '../services/order.service';
import { OrderModel } from '../models/order.model';
import subscriptionService from '../services/subscription.service';

// Mock dependencies
jest.mock('../models/order.model');
jest.mock('../services/subscription.service');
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

describe('Order Service', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    
    // Mock subscription service
    (subscriptionService.validateFeatureAccess as jest.Mock).mockResolvedValue(true);
    (subscriptionService.checkQuota as jest.Mock).mockResolvedValue({
      allowed: true,
      currentUsage: 5,
      limit: 100
    });
    
    // Mock order model methods
    (OrderModel.prototype.createOrder as jest.Mock).mockImplementation(async (data) => ({
      id: mockOrderId,
      tenantId: data.tenantId,
      customerId: data.customerId,
      customerName: 'John Doe',
      status: OrderStatus.PENDING,
      items: data.items.map((item, index) => ({
        id: `item-${index}`,
        orderId: mockOrderId,
        recipeId: item.recipeId,
        name: item.name,
        quantity: item.quantity,
        unitPrice: item.unitPrice,
        totalPrice: item.quantity * item.unitPrice,
        notes: item.notes,
        isCustom: item.isCustom,
        customSpecifications: item.customSpecifications
      })),
      totalAmount: data.items.reduce((sum, item) => sum + (item.quantity * item.unitPrice), 0),
      deliveryDate: data.deliveryDate,
      specialInstructions: data.specialInstructions,
      paymentStatus: data.paymentStatus || PaymentStatus.PENDING,
      paymentDetails: data.paymentDetails,
      isCustomOrder: data.items.some(item => item.isCustom),
      createdAt: new Date(),
      updatedAt: new Date()
    }));
    
    (OrderModel.prototype.updateOrder as jest.Mock).mockImplementation(async (id, data, tenantId) => ({
      id,
      tenantId,
      customerId: mockCustomerId,
      customerName: 'John Doe',
      status: data.status || OrderStatus.PENDING,
      items: [],
      totalAmount: 100,
      deliveryDate: data.deliveryDate || new Date(),
      specialInstructions: data.specialInstructions,
      paymentStatus: data.paymentStatus || PaymentStatus.PENDING,
      paymentDetails: data.paymentDetails,
      isCustomOrder: false,
      createdAt: new Date(),
      updatedAt: new Date()
    }));
    
    (OrderModel.prototype.updateOrderStatus as jest.Mock).mockImplementation(async (id, data, tenantId) => ({
      id,
      tenantId,
      customerId: mockCustomerId,
      customerName: 'John Doe',
      status: data.status,
      items: [],
      totalAmount: 100,
      deliveryDate: new Date(),
      specialInstructions: null,
      paymentStatus: PaymentStatus.PENDING,
      paymentDetails: null,
      isCustomOrder: false,
      createdAt: new Date(),
      updatedAt: new Date()
    }));
    
    (OrderModel.prototype.updateOrderItems as jest.Mock).mockImplementation(async (id, data, tenantId) => ({
      id,
      tenantId,
      customerId: mockCustomerId,
      customerName: 'John Doe',
      status: OrderStatus.PENDING,
      items: data.items.map((item, index) => ({
        id: `item-${index}`,
        orderId: id,
        recipeId: item.recipeId,
        name: item.name,
        quantity: item.quantity,
        unitPrice: item.unitPrice,
        totalPrice: item.quantity * item.unitPrice,
        notes: item.notes,
        isCustom: item.isCustom,
        customSpecifications: item.customSpecifications
      })),
      totalAmount: data.items.reduce((sum, item) => sum + (item.quantity * item.unitPrice), 0),
      deliveryDate: new Date(),
      specialInstructions: null,
      paymentStatus: PaymentStatus.PENDING,
      paymentDetails: null,
      isCustomOrder: data.items.some(item => item.isCustom),
      createdAt: new Date(),
      updatedAt: new Date()
    }));
    
    (OrderModel.prototype.getOrderWithItems as jest.Mock).mockImplementation(async (id, tenantId) => {
      if (id === 'not-found') {
        return null;
      }
      return {
        id,
        tenantId,
        customerId: mockCustomerId,
        customerName: 'John Doe',
        status: id === 'confirmed-order' ? OrderStatus.CONFIRMED : OrderStatus.PENDING,
        items: [],
        totalAmount: 100,
        deliveryDate: new Date(),
        specialInstructions: null,
        paymentStatus: PaymentStatus.PENDING,
        paymentDetails: null,
        isCustomOrder: false,
        createdAt: new Date(),
        updatedAt: new Date()
      };
    });
    
    (OrderModel.prototype.delete as jest.Mock).mockImplementation(async (id, tenantId) => {
      return id !== 'not-found';
    });
    
    (OrderModel.prototype.getOrderStatusHistory as jest.Mock).mockImplementation(async (orderId, tenantId) => {
      return [
        {
          id: 'history-1',
          orderId,
          status: OrderStatus.PENDING,
          timestamp: new Date(),
          notes: 'Order created',
          userId: null,
          userEmail: null
        }
      ];
    });
    
    (OrderModel.prototype.searchOrders as jest.Mock).mockImplementation(async (params, tenantId) => {
      return {
        data: [
          {
            id: mockOrderId,
            tenantId,
            customerId: mockCustomerId,
            customerName: 'John Doe',
            status: OrderStatus.PENDING,
            items: [],
            totalAmount: 100,
            deliveryDate: new Date(),
            specialInstructions: null,
            paymentStatus: PaymentStatus.PENDING,
            paymentDetails: null,
            isCustomOrder: false,
            createdAt: new Date(),
            updatedAt: new Date()
          }
        ],
        total: 1,
        page: params.pagination?.page || 1,
        limit: params.pagination?.limit || 20,
        totalPages: 1
      };
    });
    
    (OrderModel.prototype.checkInventoryAvailability as jest.Mock).mockImplementation(async (data, tenantId) => {
      return {
        available: true
      };
    });
  });

  describe('createOrder', () => {
    it('should create a new order', async () => {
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

      const result = await orderService.createOrder(orderData);

      expect(result).toBeDefined();
      expect(result.id).toBe(mockOrderId);
      expect(result.customerId).toBe(mockCustomerId);
      expect(result.status).toBe(OrderStatus.PENDING);
      expect(subscriptionService.validateFeatureAccess).toHaveBeenCalledWith(mockTenantId, 'orders');
      expect(subscriptionService.checkQuota).toHaveBeenCalledWith(mockTenantId, 'orders');
      expect(OrderModel.prototype.createOrder).toHaveBeenCalledWith(orderData);
    });

    it('should throw error if subscription does not include order feature', async () => {
      (subscriptionService.validateFeatureAccess as jest.Mock).mockResolvedValue(false);

      const orderData: CreateOrderRequest = {
        tenantId: mockTenantId,
        customerId: mockCustomerId,
        items: [],
        deliveryDate: new Date()
      };

      await expect(orderService.createOrder(orderData)).rejects.toThrow(
        'Subscription does not include order management feature'
      );
    });

    it('should throw error if order quota is exceeded', async () => {
      (subscriptionService.checkQuota as jest.Mock).mockResolvedValue({
        allowed: false,
        currentUsage: 100,
        limit: 100
      });

      const orderData: CreateOrderRequest = {
        tenantId: mockTenantId,
        customerId: mockCustomerId,
        items: [],
        deliveryDate: new Date()
      };

      await expect(orderService.createOrder(orderData)).rejects.toThrow(
        'Order limit reached: 100/100'
      );
    });

    it('should check inventory availability for recipe-based items', async () => {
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
        deliveryDate: new Date()
      };

      // Mock inventory check to return insufficient inventory
      (OrderModel.prototype.checkInventoryAvailability as jest.Mock).mockResolvedValue({
        available: false,
        missingItems: [
          {
            inventoryItemId: 'inventory-1',
            name: 'Flour',
            required: 5,
            available: 2,
            deficit: 3
          }
        ]
      });

      await expect(orderService.createOrder(orderData)).rejects.toThrow(
        'Insufficient inventory for order'
      );

      expect(OrderModel.prototype.checkInventoryAvailability).toHaveBeenCalledWith(
        expect.objectContaining({
          items: [{ recipeId: mockRecipeId, quantity: 2 }]
        }),
        mockTenantId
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

      const result = await orderService.updateOrder(mockOrderId, updateData, mockTenantId);

      expect(result).toBeDefined();
      expect(result.id).toBe(mockOrderId);
      expect(result.status).toBe(OrderStatus.CONFIRMED);
      expect(result.specialInstructions).toBe('Updated instructions');
      expect(subscriptionService.validateFeatureAccess).toHaveBeenCalledWith(mockTenantId, 'orders');
      expect(OrderModel.prototype.updateOrder).toHaveBeenCalledWith(mockOrderId, updateData, mockTenantId);
    });

    it('should throw error if subscription does not include order feature', async () => {
      (subscriptionService.validateFeatureAccess as jest.Mock).mockResolvedValue(false);

      const updateData: UpdateOrderRequest = {
        status: OrderStatus.CONFIRMED
      };

      await expect(orderService.updateOrder(mockOrderId, updateData, mockTenantId)).rejects.toThrow(
        'Subscription does not include order management feature'
      );
    });
  });

  describe('updateOrderStatus', () => {
    it('should update order status', async () => {
      const statusData: OrderStatusUpdateRequest = {
        status: OrderStatus.CONFIRMED,
        notes: 'Order confirmed'
      };

      const result = await orderService.updateOrderStatus(mockOrderId, statusData, mockTenantId);

      expect(result).toBeDefined();
      expect(result.id).toBe(mockOrderId);
      expect(result.status).toBe(OrderStatus.CONFIRMED);
      expect(subscriptionService.validateFeatureAccess).toHaveBeenCalledWith(mockTenantId, 'orders');
      expect(OrderModel.prototype.updateOrderStatus).toHaveBeenCalledWith(
        mockOrderId, statusData, mockTenantId, undefined
      );
    });

    it('should throw error for invalid status transition', async () => {
      // Mock a confirmed order
      (OrderModel.prototype.getOrderWithItems as jest.Mock).mockResolvedValueOnce({
        id: mockOrderId,
        tenantId: mockTenantId,
        status: OrderStatus.CONFIRMED,
        // ... other properties
      });

      const statusData: OrderStatusUpdateRequest = {
        status: OrderStatus.PENDING,
        notes: 'Invalid transition'
      };

      await expect(orderService.updateOrderStatus(mockOrderId, statusData, mockTenantId)).rejects.toThrow(
        'Invalid status transition from confirmed to pending'
      );
    });

    it('should throw error if order not found', async () => {
      const statusData: OrderStatusUpdateRequest = {
        status: OrderStatus.CONFIRMED
      };

      await expect(orderService.updateOrderStatus('not-found', statusData, mockTenantId)).rejects.toThrow(
        'Order with ID not-found not found'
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

      const result = await orderService.updateOrderItems(mockOrderId, itemsData, mockTenantId);

      expect(result).toBeDefined();
      expect(result.id).toBe(mockOrderId);
      expect(result.items).toHaveLength(1);
      expect(result.items[0].name).toBe('Chocolate Cake');
      expect(result.items[0].quantity).toBe(3);
      expect(subscriptionService.validateFeatureAccess).toHaveBeenCalledWith(mockTenantId, 'orders');
      expect(OrderModel.prototype.updateOrderItems).toHaveBeenCalledWith(mockOrderId, itemsData, mockTenantId);
    });

    it('should throw error if order not in PENDING status', async () => {
      // Mock a confirmed order
      (OrderModel.prototype.getOrderWithItems as jest.Mock).mockResolvedValueOnce({
        id: 'confirmed-order',
        tenantId: mockTenantId,
        status: OrderStatus.CONFIRMED,
        // ... other properties
      });

      const itemsData: UpdateOrderItemsRequest = {
        items: []
      };

      await expect(orderService.updateOrderItems('confirmed-order', itemsData, mockTenantId)).rejects.toThrow(
        'Cannot update items for order in confirmed status'
      );
    });

    it('should check inventory availability for recipe-based items', async () => {
      const itemsData: UpdateOrderItemsRequest = {
        items: [
          {
            recipeId: mockRecipeId,
            name: 'Chocolate Cake',
            quantity: 2,
            unitPrice: 25,
            isCustom: false
          }
        ]
      };

      // Mock inventory check to return insufficient inventory
      (OrderModel.prototype.checkInventoryAvailability as jest.Mock).mockResolvedValue({
        available: false,
        missingItems: [
          {
            inventoryItemId: 'inventory-1',
            name: 'Flour',
            required: 5,
            available: 2,
            deficit: 3
          }
        ]
      });

      await expect(orderService.updateOrderItems(mockOrderId, itemsData, mockTenantId)).rejects.toThrow(
        'Insufficient inventory for order'
      );

      expect(OrderModel.prototype.checkInventoryAvailability).toHaveBeenCalledWith(
        expect.objectContaining({
          orderId: mockOrderId,
          items: [{ recipeId: mockRecipeId, quantity: 2 }]
        }),
        mockTenantId
      );
    });
  });

  describe('getOrder', () => {
    it('should get an order by ID', async () => {
      const result = await orderService.getOrder(mockOrderId, mockTenantId);

      expect(result).toBeDefined();
      expect(result?.id).toBe(mockOrderId);
      expect(subscriptionService.validateFeatureAccess).toHaveBeenCalledWith(mockTenantId, 'orders');
      expect(OrderModel.prototype.getOrderWithItems).toHaveBeenCalledWith(mockOrderId, mockTenantId);
    });

    it('should return null if order not found', async () => {
      const result = await orderService.getOrder('not-found', mockTenantId);

      expect(result).toBeNull();
    });
  });

  describe('deleteOrder', () => {
    it('should delete an order', async () => {
      const result = await orderService.deleteOrder(mockOrderId, mockTenantId);

      expect(result).toBe(true);
      expect(subscriptionService.validateFeatureAccess).toHaveBeenCalledWith(mockTenantId, 'orders');
      expect(OrderModel.prototype.delete).toHaveBeenCalledWith(mockOrderId, mockTenantId);
    });

    it('should return false if order not found', async () => {
      const result = await orderService.deleteOrder('not-found', mockTenantId);

      expect(result).toBe(false);
    });

    it('should throw error if order not in PENDING status', async () => {
      // Mock a confirmed order
      (OrderModel.prototype.getOrderWithItems as jest.Mock).mockResolvedValueOnce({
        id: 'confirmed-order',
        tenantId: mockTenantId,
        status: OrderStatus.CONFIRMED,
        // ... other properties
      });

      await expect(orderService.deleteOrder('confirmed-order', mockTenantId)).rejects.toThrow(
        'Cannot delete order in confirmed status'
      );
    });
  });

  describe('getOrderStatusHistory', () => {
    it('should get order status history', async () => {
      const result = await orderService.getOrderStatusHistory(mockOrderId, mockTenantId);

      expect(result).toBeDefined();
      expect(result).toHaveLength(1);
      expect(result[0].orderId).toBe(mockOrderId);
      expect(subscriptionService.validateFeatureAccess).toHaveBeenCalledWith(mockTenantId, 'orders');
      expect(OrderModel.prototype.getOrderStatusHistory).toHaveBeenCalledWith(mockOrderId, mockTenantId);
    });
  });

  describe('searchOrders', () => {
    it('should search for orders', async () => {
      const params = {
        status: OrderStatus.PENDING,
        pagination: { page: 1, limit: 10 }
      };

      const result = await orderService.searchOrders(params, mockTenantId);

      expect(result).toBeDefined();
      expect(result.data).toHaveLength(1);
      expect(result.total).toBe(1);
      expect(result.page).toBe(1);
      expect(subscriptionService.validateFeatureAccess).toHaveBeenCalledWith(mockTenantId, 'orders');
      expect(OrderModel.prototype.searchOrders).toHaveBeenCalledWith(params, mockTenantId);
    });
  });

  describe('checkInventoryAvailability', () => {
    it('should check inventory availability', async () => {
      const checkData: OrderInventoryCheck = {
        orderId: mockOrderId,
        items: [
          {
            recipeId: mockRecipeId,
            quantity: 2
          }
        ]
      };

      const result = await orderService.checkInventoryAvailability(checkData, mockTenantId);

      expect(result).toBeDefined();
      expect(result.available).toBe(true);
      expect(subscriptionService.validateFeatureAccess).toHaveBeenCalledWith(mockTenantId, 'orders');
      expect(OrderModel.prototype.checkInventoryAvailability).toHaveBeenCalledWith(checkData, mockTenantId);
    });
  });
});