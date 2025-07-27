import request from 'supertest';
import { app } from '../index';
import { pool } from '../utils/database';
import { 
  OrderStatus, 
  PaymentStatus, 
  CreateOrderRequest,
  UpdateOrderRequest,
  OrderStatusUpdateRequest,
  UpdateOrderItemsRequest
} from '@bakery-crm-erp/shared';

// Mock data
const mockTenantId = '123e4567-e89b-12d3-a456-426614174000';
const mockCustomerId = '123e4567-e89b-12d3-a456-426614174001';
const mockRecipeId = '123e4567-e89b-12d3-a456-426614174002';
const mockUserId = '123e4567-e89b-12d3-a456-426614174003';
const mockOrderId = '123e4567-e89b-12d3-a456-426614174004';

// Mock authentication
jest.mock('../middleware/auth.middleware', () => ({
  authenticate: (req, res, next) => {
    req.user = {
      id: mockUserId,
      tenantId: mockTenantId,
      role: 'owner'
    };
    next();
  }
}));

// Mock order service
jest.mock('../services/order.service', () => ({
  __esModule: true,
  default: {
    createOrder: jest.fn().mockImplementation(async (data) => ({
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
    })),
    updateOrder: jest.fn().mockImplementation(async (id, data, tenantId) => ({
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
    })),
    updateOrderStatus: jest.fn().mockImplementation(async (id, data, tenantId) => ({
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
    })),
    updateOrderItems: jest.fn().mockImplementation(async (id, data, tenantId) => ({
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
    })),
    getOrder: jest.fn().mockImplementation(async (id, tenantId) => {
      if (id === 'not-found') {
        return null;
      }
      return {
        id,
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
      };
    }),
    deleteOrder: jest.fn().mockImplementation(async (id, tenantId) => {
      return id !== 'not-found';
    }),
    getOrderStatusHistory: jest.fn().mockImplementation(async (orderId, tenantId) => {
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
    }),
    searchOrders: jest.fn().mockImplementation(async (params, tenantId) => {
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
    }),
    checkInventoryAvailability: jest.fn().mockImplementation(async (data, tenantId) => {
      return {
        available: true
      };
    })
  }
}));

describe('Order API', () => {
  afterAll(async () => {
    await pool.end();
  });

  describe('POST /api/orders', () => {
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
          },
          {
            name: 'Custom Birthday Cake',
            quantity: 1,
            unitPrice: 50,
            isCustom: true,
            customSpecifications: 'Happy Birthday John!'
          }
        ],
        deliveryDate: new Date('2023-12-25T12:00:00Z'),
        specialInstructions: 'Please deliver to the back door'
      };

      const response = await request(app)
        .post('/api/orders')
        .send(orderData)
        .expect(201);

      expect(response.body).toHaveProperty('id', mockOrderId);
      expect(response.body).toHaveProperty('customerId', mockCustomerId);
      expect(response.body).toHaveProperty('status', OrderStatus.PENDING);
      expect(response.body.items).toHaveLength(2);
      expect(response.body.totalAmount).toBe(100);
      expect(response.body.isCustomOrder).toBe(true);
    });
  });

  describe('PUT /api/orders/:id', () => {
    it('should update an existing order', async () => {
      const updateData: UpdateOrderRequest = {
        status: OrderStatus.CONFIRMED,
        deliveryDate: new Date('2023-12-26T12:00:00Z'),
        specialInstructions: 'Updated instructions'
      };

      const response = await request(app)
        .put(`/api/orders/${mockOrderId}`)
        .send(updateData)
        .expect(200);

      expect(response.body).toHaveProperty('id', mockOrderId);
      expect(response.body).toHaveProperty('status', OrderStatus.CONFIRMED);
      expect(response.body).toHaveProperty('specialInstructions', 'Updated instructions');
    });
  });

  describe('PUT /api/orders/:id/status', () => {
    it('should update order status', async () => {
      const statusData: OrderStatusUpdateRequest = {
        status: OrderStatus.IN_PRODUCTION,
        notes: 'Starting production'
      };

      const response = await request(app)
        .put(`/api/orders/${mockOrderId}/status`)
        .send(statusData)
        .expect(200);

      expect(response.body).toHaveProperty('id', mockOrderId);
      expect(response.body).toHaveProperty('status', OrderStatus.IN_PRODUCTION);
    });
  });

  describe('PUT /api/orders/:id/items', () => {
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

      const response = await request(app)
        .put(`/api/orders/${mockOrderId}/items`)
        .send(itemsData)
        .expect(200);

      expect(response.body).toHaveProperty('id', mockOrderId);
      expect(response.body.items).toHaveLength(1);
      expect(response.body.items[0]).toHaveProperty('name', 'Chocolate Cake');
      expect(response.body.items[0]).toHaveProperty('quantity', 3);
      expect(response.body.totalAmount).toBe(75);
    });
  });

  describe('GET /api/orders/:id', () => {
    it('should get an order by ID', async () => {
      const response = await request(app)
        .get(`/api/orders/${mockOrderId}`)
        .expect(200);

      expect(response.body).toHaveProperty('id', mockOrderId);
      expect(response.body).toHaveProperty('customerId', mockCustomerId);
    });

    it('should return 404 for non-existent order', async () => {
      await request(app)
        .get('/api/orders/not-found')
        .expect(404);
    });
  });

  describe('DELETE /api/orders/:id', () => {
    it('should delete an order', async () => {
      await request(app)
        .delete(`/api/orders/${mockOrderId}`)
        .expect(204);
    });

    it('should return 404 for non-existent order', async () => {
      await request(app)
        .delete('/api/orders/not-found')
        .expect(404);
    });
  });

  describe('GET /api/orders/:id/history', () => {
    it('should get order status history', async () => {
      const response = await request(app)
        .get(`/api/orders/${mockOrderId}/history`)
        .expect(200);

      expect(response.body).toBeInstanceOf(Array);
      expect(response.body).toHaveLength(1);
      expect(response.body[0]).toHaveProperty('orderId', mockOrderId);
      expect(response.body[0]).toHaveProperty('status', OrderStatus.PENDING);
    });
  });

  describe('GET /api/orders', () => {
    it('should search for orders', async () => {
      const response = await request(app)
        .get('/api/orders')
        .query({
          status: OrderStatus.PENDING,
          page: 1,
          limit: 10
        })
        .expect(200);

      expect(response.body).toHaveProperty('data');
      expect(response.body.data).toBeInstanceOf(Array);
      expect(response.body.data).toHaveLength(1);
      expect(response.body).toHaveProperty('total', 1);
      expect(response.body).toHaveProperty('page', 1);
      expect(response.body).toHaveProperty('limit', 10);
    });
  });

  describe('POST /api/orders/check-inventory', () => {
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

      const response = await request(app)
        .post('/api/orders/check-inventory')
        .send(checkData)
        .expect(200);

      expect(response.body).toHaveProperty('available', true);
    });
  });
});