import { Pool } from 'pg';
import { CustomerModel } from '../models/customer.model';
import { CreateCustomerRequest, AddCommunicationLogRequest } from '@bakery-crm-erp/shared';

// Mock the pg Pool
jest.mock('pg', () => {
  const mockPool = {
    connect: jest.fn(),
    query: jest.fn(),
    on: jest.fn(),
  };
  
  return {
    Pool: jest.fn(() => mockPool)
  };
});

describe('CustomerModel', () => {
  let customerModel: CustomerModel;
  let mockPool: any;
  let mockClient: any;
  
  const testTenantId = '123e4567-e89b-12d3-a456-426614174000';
  const testCustomerId = '123e4567-e89b-12d3-a456-426614174001';
  
  beforeEach(() => {
    // Reset mocks
    jest.clearAllMocks();
    
    // Setup mock client
    mockClient = {
      query: jest.fn(),
      release: jest.fn(),
    };
    
    // Setup mock pool
    mockPool = new Pool();
    mockPool.connect.mockResolvedValue(mockClient);
    
    // Create model instance
    customerModel = new CustomerModel(mockPool);
  });
  
  describe('createCustomer', () => {
    it('should create a customer successfully', async () => {
      // Arrange
      const customerData: CreateCustomerRequest = {
        tenantId: testTenantId,
        personalInfo: {
          firstName: 'John',
          lastName: 'Doe',
          email: 'john.doe@example.com',
          phone: '555-1234'
        },
        preferences: {
          favoriteProducts: ['Chocolate Cake'],
          preferredContactMethod: 'email'
        },
        allergies: [
          { name: 'Nuts', severity: 'severe' }
        ]
      };
      
      const mockDbResponse = {
        rows: [{
          id: testCustomerId,
          tenant_id: testTenantId,
          personal_info: customerData.personalInfo,
          preferences: customerData.preferences,
          allergies: customerData.allergies,
          created_at: new Date(),
          updated_at: new Date()
        }]
      };
      
      // Mock the create method
      jest.spyOn(customerModel as any, 'create').mockResolvedValue({
        id: testCustomerId,
        tenantId: testTenantId,
        personalInfo: customerData.personalInfo,
        preferences: customerData.preferences,
        allergies: customerData.allergies,
        createdAt: new Date(),
        updatedAt: new Date()
      });
      
      // Act
      const result = await customerModel.createCustomer(customerData);
      
      // Assert
      expect(result).toBeDefined();
      expect(result.id).toBe(testCustomerId);
      expect(result.tenantId).toBe(testTenantId);
      expect(result.personalInfo.email).toBe(customerData.personalInfo.email);
      expect(customerModel.create).toHaveBeenCalledWith(
        expect.objectContaining({
          tenantId: testTenantId,
          personalInfo: customerData.personalInfo
        }),
        testTenantId
      );
    });
  });
  
  describe('findByEmail', () => {
    it('should find a customer by email', async () => {
      // Arrange
      const email = 'john.doe@example.com';
      
      const mockDbResponse = {
        rows: [{
          id: testCustomerId,
          tenant_id: testTenantId,
          personal_info: {
            firstName: 'John',
            lastName: 'Doe',
            email
          },
          preferences: {},
          allergies: [],
          created_at: new Date(),
          updated_at: new Date()
        }]
      };
      
      mockClient.query.mockResolvedValue(mockDbResponse);
      
      // Act
      const result = await customerModel.findByEmail(email, testTenantId);
      
      // Assert
      expect(result).toBeDefined();
      expect(result?.id).toBe(testCustomerId);
      expect(result?.personalInfo.email).toBe(email);
      expect(mockClient.query).toHaveBeenCalledWith(
        expect.stringContaining("personal_info->>'email'"),
        [email, testTenantId]
      );
      expect(mockClient.release).toHaveBeenCalled();
    });
    
    it('should return null when customer not found', async () => {
      // Arrange
      const email = 'nonexistent@example.com';
      
      mockClient.query.mockResolvedValue({ rows: [] });
      
      // Act
      const result = await customerModel.findByEmail(email, testTenantId);
      
      // Assert
      expect(result).toBeNull();
      expect(mockClient.query).toHaveBeenCalledWith(
        expect.stringContaining("personal_info->>'email'"),
        [email, testTenantId]
      );
      expect(mockClient.release).toHaveBeenCalled();
    });
  });
  
  describe('searchCustomers', () => {
    it('should search customers with filters', async () => {
      // Arrange
      const searchParams = {
        query: 'doe',
        name: 'John',
        pagination: { page: 1, limit: 10 },
        sortBy: 'created_at',
        sortDirection: 'desc' as const
      };
      
      const mockCountResponse = {
        rows: [{ count: '2' }]
      };
      
      const mockDataResponse = {
        rows: [
          {
            id: testCustomerId,
            tenant_id: testTenantId,
            personal_info: {
              firstName: 'John',
              lastName: 'Doe',
              email: 'john.doe@example.com'
            },
            preferences: {},
            allergies: [],
            created_at: new Date(),
            updated_at: new Date()
          },
          {
            id: '123e4567-e89b-12d3-a456-426614174002',
            tenant_id: testTenantId,
            personal_info: {
              firstName: 'Jane',
              lastName: 'Doe',
              email: 'jane.doe@example.com'
            },
            preferences: {},
            allergies: [],
            created_at: new Date(),
            updated_at: new Date()
          }
        ]
      };
      
      mockClient.query.mockImplementation((query) => {
        if (query.includes('COUNT(*)')) {
          return Promise.resolve(mockCountResponse);
        }
        return Promise.resolve(mockDataResponse);
      });
      
      // Act
      const result = await customerModel.searchCustomers(searchParams, testTenantId);
      
      // Assert
      expect(result).toBeDefined();
      expect(result.data).toHaveLength(2);
      expect(result.total).toBe(2);
      expect(result.page).toBe(1);
      expect(result.limit).toBe(10);
      expect(mockClient.query).toHaveBeenCalledTimes(2);
      expect(mockClient.release).toHaveBeenCalled();
    });
  });
  
  describe('addCommunicationLog', () => {
    it('should add a communication log for a customer', async () => {
      // Arrange
      const logData: AddCommunicationLogRequest = {
        customerId: testCustomerId,
        type: 'email',
        direction: 'outbound',
        subject: 'Order Confirmation',
        content: 'Your order has been confirmed.',
        userId: '123e4567-e89b-12d3-a456-426614174003'
      };
      
      const mockCustomerCheck = {
        rows: [{ id: testCustomerId }]
      };
      
      const mockLogResponse = {
        rows: [{
          id: '123e4567-e89b-12d3-a456-426614174004',
          tenant_id: testTenantId,
          customer_id: testCustomerId,
          type: logData.type,
          direction: logData.direction,
          subject: logData.subject,
          content: logData.content,
          timestamp: new Date(),
          user_id: logData.userId,
          metadata: null,
          created_at: new Date(),
          updated_at: new Date()
        }]
      };
      
      mockClient.query.mockImplementation((query) => {
        if (query.includes('SELECT id FROM customers')) {
          return Promise.resolve(mockCustomerCheck);
        }
        return Promise.resolve(mockLogResponse);
      });
      
      // Act
      const result = await customerModel.addCommunicationLog(logData, testTenantId);
      
      // Assert
      expect(result).toBeDefined();
      expect(result.id).toBe('123e4567-e89b-12d3-a456-426614174004');
      expect(result.customerId).toBe(testCustomerId);
      expect(result.type).toBe(logData.type);
      expect(result.content).toBe(logData.content);
      expect(mockClient.query).toHaveBeenCalledTimes(3); // SET tenant, check customer, insert log
      expect(mockClient.release).toHaveBeenCalled();
    });
    
    it('should throw error when customer not found', async () => {
      // Arrange
      const logData: AddCommunicationLogRequest = {
        customerId: 'nonexistent-id',
        type: 'email',
        direction: 'outbound',
        content: 'Test content'
      };
      
      mockClient.query.mockImplementation((query) => {
        if (query.includes('SELECT id FROM customers')) {
          return Promise.resolve({ rows: [] });
        }
        return Promise.resolve({ rows: [] });
      });
      
      // Act & Assert
      await expect(customerModel.addCommunicationLog(logData, testTenantId))
        .rejects
        .toThrow(/not found/);
      
      expect(mockClient.query).toHaveBeenCalledTimes(2); // SET tenant, check customer
      expect(mockClient.release).toHaveBeenCalled();
    });
  });
  
  describe('getCommunicationLogs', () => {
    it('should get communication logs for a customer', async () => {
      // Arrange
      const mockCustomerCheck = {
        rows: [{ id: testCustomerId }]
      };
      
      const mockLogsResponse = {
        rows: [
          {
            id: '123e4567-e89b-12d3-a456-426614174004',
            customer_id: testCustomerId,
            type: 'email',
            direction: 'outbound',
            subject: 'Order Confirmation',
            content: 'Your order has been confirmed.',
            timestamp: new Date(),
            user_id: '123e4567-e89b-12d3-a456-426614174003',
            metadata: null
          },
          {
            id: '123e4567-e89b-12d3-a456-426614174005',
            customer_id: testCustomerId,
            type: 'phone',
            direction: 'inbound',
            subject: null,
            content: 'Customer called about order status',
            timestamp: new Date(),
            user_id: '123e4567-e89b-12d3-a456-426614174003',
            metadata: null
          }
        ]
      };
      
      mockClient.query.mockImplementation((query) => {
        if (query.includes('SELECT id FROM customers')) {
          return Promise.resolve(mockCustomerCheck);
        }
        return Promise.resolve(mockLogsResponse);
      });
      
      // Act
      const result = await customerModel.getCommunicationLogs(
        testCustomerId, 
        { limit: 10, offset: 0 }, 
        testTenantId
      );
      
      // Assert
      expect(result).toBeDefined();
      expect(result).toHaveLength(2);
      expect(result[0].type).toBe('email');
      expect(result[1].type).toBe('phone');
      expect(mockClient.query).toHaveBeenCalledTimes(3); // SET tenant, check customer, get logs
      expect(mockClient.release).toHaveBeenCalled();
    });
  });
});