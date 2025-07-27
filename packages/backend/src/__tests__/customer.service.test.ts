import { CustomerService } from '../services/customer.service';
import { CustomerModel } from '../models/customer.model';
import { 
  CreateCustomerRequest, 
  UpdateCustomerRequest, 
  CustomerSearchParams,
  AddCommunicationLogRequest
} from '@bakery-crm-erp/shared';

// Mock the customer model
jest.mock('../models/customer.model');

describe('CustomerService', () => {
  let customerService: CustomerService;
  let mockCustomerModel: jest.Mocked<CustomerModel>;
  
  const testTenantId = '123e4567-e89b-12d3-a456-426614174000';
  const testCustomerId = '123e4567-e89b-12d3-a456-426614174001';
  
  beforeEach(() => {
    // Reset mocks
    jest.clearAllMocks();
    
    // Setup mock customer model
    mockCustomerModel = new CustomerModel(null as any) as jest.Mocked<CustomerModel>;
    
    // Create service instance with mocked model
    customerService = new CustomerService();
    
    // Replace the model instance in the service
    (customerService as any).customerModel = mockCustomerModel;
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
        }
      };
      
      const mockCustomer = {
        id: testCustomerId,
        tenantId: testTenantId,
        personalInfo: customerData.personalInfo,
        preferences: {},
        allergies: [],
        createdAt: new Date(),
        updatedAt: new Date()
      };
      
      mockCustomerModel.findByEmail.mockResolvedValue(null);
      mockCustomerModel.createCustomer.mockResolvedValue(mockCustomer);
      
      // Act
      const result = await customerService.createCustomer(customerData);
      
      // Assert
      expect(result).toBe(mockCustomer);
      expect(mockCustomerModel.findByEmail).toHaveBeenCalledWith(
        customerData.personalInfo.email,
        testTenantId
      );
      expect(mockCustomerModel.createCustomer).toHaveBeenCalledWith(customerData);
    });
    
    it('should throw error when customer with email already exists', async () => {
      // Arrange
      const customerData: CreateCustomerRequest = {
        tenantId: testTenantId,
        personalInfo: {
          firstName: 'John',
          lastName: 'Doe',
          email: 'existing@example.com',
          phone: '555-1234'
        }
      };
      
      const existingCustomer = {
        id: 'existing-id',
        tenantId: testTenantId,
        personalInfo: {
          firstName: 'Existing',
          lastName: 'User',
          email: 'existing@example.com'
        },
        preferences: {},
        allergies: [],
        createdAt: new Date(),
        updatedAt: new Date()
      };
      
      mockCustomerModel.findByEmail.mockResolvedValue(existingCustomer);
      
      // Act & Assert
      await expect(customerService.createCustomer(customerData))
        .rejects
        .toThrow(/already exists/);
      
      expect(mockCustomerModel.findByEmail).toHaveBeenCalledWith(
        customerData.personalInfo.email,
        testTenantId
      );
      expect(mockCustomerModel.createCustomer).not.toHaveBeenCalled();
    });
  });
  
  describe('updateCustomer', () => {
    it('should update a customer successfully', async () => {
      // Arrange
      const updateData: UpdateCustomerRequest = {
        personalInfo: {
          phone: '555-5678'
        },
        preferences: {
          preferredContactMethod: 'phone'
        }
      };
      
      const mockUpdatedCustomer = {
        id: testCustomerId,
        tenantId: testTenantId,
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
      
      mockCustomerModel.updateCustomer.mockResolvedValue(mockUpdatedCustomer);
      
      // Act
      const result = await customerService.updateCustomer(testCustomerId, updateData, testTenantId);
      
      // Assert
      expect(result).toBe(mockUpdatedCustomer);
      expect(mockCustomerModel.updateCustomer).toHaveBeenCalledWith(
        testCustomerId,
        updateData,
        testTenantId
      );
    });
  });
  
  describe('searchCustomers', () => {
    it('should search customers with filters', async () => {
      // Arrange
      const searchParams: CustomerSearchParams = {
        query: 'doe',
        pagination: { page: 1, limit: 10 }
      };
      
      const mockSearchResult = {
        data: [
          {
            id: testCustomerId,
            tenantId: testTenantId,
            personalInfo: {
              firstName: 'John',
              lastName: 'Doe',
              email: 'john.doe@example.com'
            },
            preferences: {},
            allergies: [],
            createdAt: new Date(),
            updatedAt: new Date()
          }
        ],
        total: 1,
        page: 1,
        limit: 10,
        totalPages: 1
      };
      
      mockCustomerModel.searchCustomers.mockResolvedValue(mockSearchResult);
      
      // Act
      const result = await customerService.searchCustomers(searchParams, testTenantId);
      
      // Assert
      expect(result).toBe(mockSearchResult);
      expect(mockCustomerModel.searchCustomers).toHaveBeenCalledWith(
        searchParams,
        testTenantId
      );
    });
  });
  
  describe('addCommunicationLog', () => {
    it('should add a communication log successfully', async () => {
      // Arrange
      const logData: AddCommunicationLogRequest = {
        customerId: testCustomerId,
        type: 'email',
        direction: 'outbound',
        subject: 'Order Confirmation',
        content: 'Your order has been confirmed.'
      };
      
      const mockLog = {
        id: '123e4567-e89b-12d3-a456-426614174004',
        customerId: testCustomerId,
        type: 'email',
        direction: 'outbound',
        subject: 'Order Confirmation',
        content: 'Your order has been confirmed.',
        timestamp: new Date()
      };
      
      mockCustomerModel.addCommunicationLog.mockResolvedValue(mockLog);
      
      // Act
      const result = await customerService.addCommunicationLog(logData, testTenantId);
      
      // Assert
      expect(result).toBe(mockLog);
      expect(mockCustomerModel.addCommunicationLog).toHaveBeenCalledWith(
        logData,
        testTenantId
      );
    });
  });
  
  describe('getCommunicationLogs', () => {
    it('should get communication logs for a customer', async () => {
      // Arrange
      const mockLogs = [
        {
          id: '123e4567-e89b-12d3-a456-426614174004',
          customerId: testCustomerId,
          type: 'email',
          direction: 'outbound',
          subject: 'Order Confirmation',
          content: 'Your order has been confirmed.',
          timestamp: new Date()
        },
        {
          id: '123e4567-e89b-12d3-a456-426614174005',
          customerId: testCustomerId,
          type: 'phone',
          direction: 'inbound',
          content: 'Customer called about order status',
          timestamp: new Date()
        }
      ];
      
      mockCustomerModel.getCommunicationLogs.mockResolvedValue(mockLogs);
      
      // Act
      const result = await customerService.getCommunicationLogs(
        testCustomerId, 
        { limit: 10 }, 
        testTenantId
      );
      
      // Assert
      expect(result).toBe(mockLogs);
      expect(mockCustomerModel.getCommunicationLogs).toHaveBeenCalledWith(
        testCustomerId,
        { limit: 10 },
        testTenantId
      );
    });
  });
  
  describe('getCustomerWithCommunicationLogs', () => {
    it('should get a customer with their communication logs', async () => {
      // Arrange
      const mockCustomer = {
        id: testCustomerId,
        tenantId: testTenantId,
        personalInfo: {
          firstName: 'John',
          lastName: 'Doe',
          email: 'john.doe@example.com'
        },
        preferences: {},
        allergies: [],
        communicationLogs: [
          {
            id: '123e4567-e89b-12d3-a456-426614174004',
            customerId: testCustomerId,
            type: 'email',
            direction: 'outbound',
            subject: 'Order Confirmation',
            content: 'Your order has been confirmed.',
            timestamp: new Date()
          }
        ],
        createdAt: new Date(),
        updatedAt: new Date()
      };
      
      mockCustomerModel.getCustomerWithCommunicationLogs.mockResolvedValue(mockCustomer);
      
      // Act
      const result = await customerService.getCustomerWithCommunicationLogs(
        testCustomerId, 
        testTenantId
      );
      
      // Assert
      expect(result).toBe(mockCustomer);
      expect(mockCustomerModel.getCustomerWithCommunicationLogs).toHaveBeenCalledWith(
        testCustomerId,
        testTenantId
      );
    });
    
    it('should return null when customer not found', async () => {
      // Arrange
      mockCustomerModel.getCustomerWithCommunicationLogs.mockResolvedValue(null);
      
      // Act
      const result = await customerService.getCustomerWithCommunicationLogs(
        'nonexistent-id', 
        testTenantId
      );
      
      // Assert
      expect(result).toBeNull();
    });
  });
});