import request from 'supertest';
import express from 'express';
import { Pool } from 'pg';
import { v4 as uuidv4 } from 'uuid';
import { CustomerModel } from '../models/customer.model';
import customerService from '../services/customer.service';
import customerController from '../controllers/customer.controller';
import { authMiddleware } from '../middleware/auth.middleware';

// Mock the auth middleware
jest.mock('../middleware/auth.middleware', () => ({
  authMiddleware: jest.fn((req, res, next) => {
    // Add mock user and tenant to request
    req.user = {
      id: 'test-user-id',
      tenantId: 'test-tenant-id',
      email: 'test@example.com',
      role: 'owner'
    };
    next();
  })
}));

// Mock the customer service
jest.mock('../services/customer.service');

describe('Customer API', () => {
  let app: express.Application;

  beforeEach(() => {
    // Reset mocks
    jest.clearAllMocks();

    // Create Express app for testing
    app = express();
    app.use(express.json());

    // Setup routes
    const router = express.Router();
    router.post('/', customerController.createCustomer.bind(customerController));
    router.get('/', customerController.searchCustomers.bind(customerController));
    router.get('/:id', customerController.getCustomer.bind(customerController));
    router.put('/:id', customerController.updateCustomer.bind(customerController));
    router.delete('/:id', customerController.deleteCustomer.bind(customerController));
    router.post('/:id/communication-logs', customerController.addCommunicationLog.bind(customerController));
    router.get('/:id/communication-logs', customerController.getCommunicationLogs.bind(customerController));

    app.use('/api/customers', authMiddleware, router);
  });

  describe('POST /api/customers', () => {
    it('should create a new customer', async () => {
      // Arrange
      const customerId = uuidv4();
      const customerData = {
        personalInfo: {
          firstName: 'John',
          lastName: 'Doe',
          email: 'john.doe@example.com',
          phone: '555-1234'
        },
        preferences: {
          preferredContactMethod: 'email'
        },
        allergies: [
          { name: 'Nuts', severity: 'severe' }
        ]
      };

      const createdCustomer = {
        id: customerId,
        tenantId: 'test-tenant-id',
        personalInfo: customerData.personalInfo,
        preferences: customerData.preferences,
        allergies: customerData.allergies,
        createdAt: new Date(),
        updatedAt: new Date()
      };

      (customerService.createCustomer as jest.Mock).mockResolvedValue(createdCustomer);

      // Act
      const response = await request(app)
        .post('/api/customers')
        .send(customerData)
        .expect(201);

      // Assert
      expect(response.body).toEqual(expect.objectContaining({
        id: customerId,
        personalInfo: expect.objectContaining({
          firstName: 'John',
          lastName: 'Doe',
          email: 'john.doe@example.com'
        })
      }));

      expect(customerService.createCustomer).toHaveBeenCalledWith(
        expect.objectContaining({
          tenantId: 'test-tenant-id',
          personalInfo: customerData.personalInfo
        })
      );
    });

    it('should return 409 when customer with email already exists', async () => {
      // Arrange
      const customerData = {
        personalInfo: {
          firstName: 'John',
          lastName: 'Doe',
          email: 'existing@example.com',
          phone: '555-1234'
        }
      };

      (customerService.createCustomer as jest.Mock).mockRejectedValue(
        new Error('Customer with email existing@example.com already exists')
      );

      // Act & Assert
      const response = await request(app)
        .post('/api/customers')
        .send(customerData)
        .expect(409);

      expect(response.body).toEqual(
        expect.objectContaining({
          error: expect.stringContaining('already exists')
        })
      );
    });
  });

  describe('GET /api/customers/:id', () => {
    it('should get a customer by ID', async () => {
      // Arrange
      const customerId = uuidv4();
      const customer = {
        id: customerId,
        tenantId: 'test-tenant-id',
        personalInfo: {
          firstName: 'John',
          lastName: 'Doe',
          email: 'john.doe@example.com'
        },
        preferences: {},
        allergies: [],
        createdAt: new Date(),
        updatedAt: new Date()
      };

      (customerService.getCustomer as jest.Mock).mockResolvedValue(customer);

      // Act
      const response = await request(app)
        .get(`/api/customers/${customerId}`)
        .expect(200);

      // Assert
      expect(response.body).toEqual(expect.objectContaining({
        id: customerId,
        personalInfo: expect.objectContaining({
          firstName: 'John',
          lastName: 'Doe'
        })
      }));

      expect(customerService.getCustomer).toHaveBeenCalledWith(
        customerId,
        'test-tenant-id'
      );
    });

    it('should get a customer with communication logs', async () => {
      // Arrange
      const customerId = uuidv4();
      const customer = {
        id: customerId,
        tenantId: 'test-tenant-id',
        personalInfo: {
          firstName: 'John',
          lastName: 'Doe',
          email: 'john.doe@example.com'
        },
        preferences: {},
        allergies: [],
        communicationLogs: [
          {
            id: uuidv4(),
            customerId,
            type: 'email',
            direction: 'outbound',
            subject: 'Welcome',
            content: 'Welcome to our bakery!',
            timestamp: new Date()
          }
        ],
        createdAt: new Date(),
        updatedAt: new Date()
      };

      (customerService.getCustomerWithCommunicationLogs as jest.Mock).mockResolvedValue(customer);

      // Act
      const response = await request(app)
        .get(`/api/customers/${customerId}?includeLogs=true`)
        .expect(200);

      // Assert
      expect(response.body).toEqual(expect.objectContaining({
        id: customerId,
        communicationLogs: expect.arrayContaining([
          expect.objectContaining({
            type: 'email',
            subject: 'Welcome'
          })
        ])
      }));

      expect(customerService.getCustomerWithCommunicationLogs).toHaveBeenCalledWith(
        customerId,
        'test-tenant-id'
      );
    });

    it('should return 404 when customer not found', async () => {
      // Arrange
      const customerId = uuidv4();

      (customerService.getCustomer as jest.Mock).mockResolvedValue(null);

      // Act & Assert
      const response = await request(app)
        .get(`/api/customers/${customerId}`)
        .expect(404);

      expect(response.body).toEqual(
        expect.objectContaining({
          error: expect.stringContaining('not found')
        })
      );
    });
  });

  describe('PUT /api/customers/:id', () => {
    it('should update a customer', async () => {
      // Arrange
      const customerId = uuidv4();
      const updateData = {
        personalInfo: {
          phone: '555-5678'
        },
        preferences: {
          preferredContactMethod: 'phone'
        }
      };

      const updatedCustomer = {
        id: customerId,
        tenantId: 'test-tenant-id',
        personalInfo: {
          firstName: 'John',
          lastName: 'Doe',
          email: 'john.doe@example.com',
          phone: '555-5678'
        },
        preferences: {
          preferredContactMethod: 'phone'
        },
        allergies: [],
        createdAt: new Date(),
        updatedAt: new Date()
      };

      (customerService.updateCustomer as jest.Mock).mockResolvedValue(updatedCustomer);

      // Act
      const response = await request(app)
        .put(`/api/customers/${customerId}`)
        .send(updateData)
        .expect(200);

      // Assert
      expect(response.body).toEqual(expect.objectContaining({
        id: customerId,
        personalInfo: expect.objectContaining({
          phone: '555-5678'
        }),
        preferences: expect.objectContaining({
          preferredContactMethod: 'phone'
        })
      }));

      expect(customerService.updateCustomer).toHaveBeenCalledWith(
        customerId,
        updateData,
        'test-tenant-id'
      );
    });
  });

  describe('DELETE /api/customers/:id', () => {
    it('should delete a customer', async () => {
      // Arrange
      const customerId = uuidv4();

      (customerService.deleteCustomer as jest.Mock).mockResolvedValue(true);

      // Act & Assert
      await request(app)
        .delete(`/api/customers/${customerId}`)
        .expect(204);

      expect(customerService.deleteCustomer).toHaveBeenCalledWith(
        customerId,
        'test-tenant-id'
      );
    });

    it('should return 404 when customer not found', async () => {
      // Arrange
      const customerId = uuidv4();

      (customerService.deleteCustomer as jest.Mock).mockResolvedValue(false);

      // Act & Assert
      const response = await request(app)
        .delete(`/api/customers/${customerId}`)
        .expect(404);

      expect(response.body).toEqual(
        expect.objectContaining({
          error: expect.stringContaining('not found')
        })
      );
    });
  });

  describe('GET /api/customers', () => {
    it('should search customers with filters', async () => {
      // Arrange
      const customers = [
        {
          id: uuidv4(),
          tenantId: 'test-tenant-id',
          personalInfo: {
            firstName: 'John',
            lastName: 'Doe',
            email: 'john.doe@example.com'
          },
          preferences: {},
          allergies: [],
          createdAt: new Date(),
          updatedAt: new Date()
        },
        {
          id: uuidv4(),
          tenantId: 'test-tenant-id',
          personalInfo: {
            firstName: 'Jane',
            lastName: 'Doe',
            email: 'jane.doe@example.com'
          },
          preferences: {},
          allergies: [],
          createdAt: new Date(),
          updatedAt: new Date()
        }
      ];

      const searchResult = {
        data: customers,
        total: 2,
        page: 1,
        limit: 10,
        totalPages: 1
      };

      (customerService.searchCustomers as jest.Mock).mockResolvedValue(searchResult);

      // Act
      const response = await request(app)
        .get('/api/customers?query=doe&page=1&limit=10')
        .expect(200);

      // Assert
      expect(response.body).toEqual(expect.objectContaining({
        data: expect.arrayContaining([
          expect.objectContaining({
            personalInfo: expect.objectContaining({
              firstName: 'John'
            })
          }),
          expect.objectContaining({
            personalInfo: expect.objectContaining({
              firstName: 'Jane'
            })
          })
        ]),
        total: 2,
        page: 1
      }));

      expect(customerService.searchCustomers).toHaveBeenCalledWith(
        expect.objectContaining({
          query: 'doe',
          pagination: expect.objectContaining({
            page: 1,
            limit: 10
          })
        }),
        'test-tenant-id'
      );
    });
  });

  describe('POST /api/customers/:id/communication-logs', () => {
    it('should add a communication log', async () => {
      // Arrange
      const customerId = uuidv4();
      const logData = {
        type: 'email',
        direction: 'outbound',
        subject: 'Order Confirmation',
        content: 'Your order has been confirmed.'
      };

      const createdLog = {
        id: uuidv4(),
        customerId,
        type: 'email',
        direction: 'outbound',
        subject: 'Order Confirmation',
        content: 'Your order has been confirmed.',
        timestamp: new Date(),
        userId: 'test-user-id'
      };

      (customerService.addCommunicationLog as jest.Mock).mockResolvedValue(createdLog);

      // Act
      const response = await request(app)
        .post(`/api/customers/${customerId}/communication-logs`)
        .send(logData)
        .expect(201);

      // Assert
      expect(response.body).toEqual(expect.objectContaining({
        customerId,
        type: 'email',
        subject: 'Order Confirmation'
      }));

      expect(customerService.addCommunicationLog).toHaveBeenCalledWith(
        expect.objectContaining({
          customerId,
          type: 'email',
          content: 'Your order has been confirmed.',
          userId: 'test-user-id'
        }),
        'test-tenant-id'
      );
    });
  });

  describe('GET /api/customers/:id/communication-logs', () => {
    it('should get communication logs for a customer', async () => {
      // Arrange
      const customerId = uuidv4();
      const logs = [
        {
          id: uuidv4(),
          customerId,
          type: 'email',
          direction: 'outbound',
          subject: 'Order Confirmation',
          content: 'Your order has been confirmed.',
          timestamp: new Date()
        },
        {
          id: uuidv4(),
          customerId,
          type: 'phone',
          direction: 'inbound',
          content: 'Customer called about order status',
          timestamp: new Date()
        }
      ];

      (customerService.getCommunicationLogs as jest.Mock).mockResolvedValue(logs);

      // Act
      const response = await request(app)
        .get(`/api/customers/${customerId}/communication-logs?limit=10`)
        .expect(200);

      // Assert
      expect(response.body).toEqual(expect.arrayContaining([
        expect.objectContaining({
          type: 'email',
          direction: 'outbound'
        }),
        expect.objectContaining({
          type: 'phone',
          direction: 'inbound'
        })
      ]));

      expect(customerService.getCommunicationLogs).toHaveBeenCalledWith(
        customerId,
        expect.objectContaining({ limit: 10 }),
        'test-tenant-id'
      );
    });
  });
});