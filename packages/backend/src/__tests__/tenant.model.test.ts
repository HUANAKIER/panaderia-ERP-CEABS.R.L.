import { Pool } from 'pg';
import { TenantModel } from '../models/tenant.model';
import { CreateTenantRequest, UpdateTenantRequest } from '@bakery-crm-erp/shared';

// Mock the pg Pool
jest.mock('pg', () => {
  const mockPool = {
    connect: jest.fn().mockResolvedValue({
      query: jest.fn(),
      release: jest.fn()
    }),
    query: jest.fn()
  };
  return { Pool: jest.fn(() => mockPool) };
});

describe('TenantModel', () => {
  let tenantModel: TenantModel;
  let mockPool: Pool;
  
  beforeEach(() => {
    mockPool = new Pool();
    tenantModel = new TenantModel(mockPool);
    jest.clearAllMocks();
  });
  
  describe('findBySubdomain', () => {
    it('should find a tenant by subdomain', async () => {
      // Arrange
      const mockTenant = {
        id: 'tenant_001',
        name: 'Test Bakery',
        subdomain: 'test-bakery',
        is_active: true,
        subscription_id: 'plan_basic_001',
        settings: {
          timezone: 'UTC',
          dateFormat: 'MM/dd/yyyy',
          currencyCode: 'USD',
          language: 'en-US',
          theme: 'light',
          features: {}
        },
        contact_email: 'test@example.com',
        created_at: new Date(),
        updated_at: new Date()
      };
      
      (mockPool.query as jest.Mock).mockResolvedValue({
        rows: [mockTenant],
        rowCount: 1
      });
      
      // Act
      const result = await tenantModel.findBySubdomain('test-bakery');
      
      // Assert
      expect(result).toBeDefined();
      expect(result?.subdomain).toBe('test-bakery');
      expect(mockPool.query).toHaveBeenCalledWith(
        'SELECT * FROM tenants WHERE subdomain = $1',
        ['test-bakery']
      );
    });
    
    it('should return null if tenant not found', async () => {
      // Arrange
      (mockPool.query as jest.Mock).mockResolvedValue({
        rows: [],
        rowCount: 0
      });
      
      // Act
      const result = await tenantModel.findBySubdomain('non-existent');
      
      // Assert
      expect(result).toBeNull();
    });
  });
  
  describe('createTenant', () => {
    it('should create a new tenant', async () => {
      // Arrange
      const createRequest: CreateTenantRequest = {
        name: 'New Bakery',
        subdomain: 'new-bakery',
        contactEmail: 'new@example.com',
        subscriptionPlanId: 'plan_basic_001'
      };
      
      const mockCreatedTenant = {
        id: 'tenant_002',
        name: 'New Bakery',
        subdomain: 'new-bakery',
        is_active: true,
        subscription_id: 'plan_basic_001',
        settings: {
          timezone: 'UTC',
          dateFormat: 'MM/dd/yyyy',
          currencyCode: 'USD',
          language: 'en-US',
          theme: 'light',
          features: {}
        },
        contact_email: 'new@example.com',
        created_at: new Date(),
        updated_at: new Date()
      };
      
      // Mock findBySubdomain to return null (subdomain not taken)
      (mockPool.query as jest.Mock).mockResolvedValueOnce({
        rows: [],
        rowCount: 0
      });
      
      // Mock create to return the new tenant
      (mockPool.query as jest.Mock).mockResolvedValueOnce({
        rows: [mockCreatedTenant],
        rowCount: 1
      });
      
      // Act
      const result = await tenantModel.createTenant(createRequest);
      
      // Assert
      expect(result).toBeDefined();
      expect(result.name).toBe('New Bakery');
      expect(result.subdomain).toBe('new-bakery');
      expect(mockPool.query).toHaveBeenCalledTimes(2);
    });
    
    it('should throw an error if subdomain is already taken', async () => {
      // Arrange
      const createRequest: CreateTenantRequest = {
        name: 'New Bakery',
        subdomain: 'existing-bakery',
        contactEmail: 'new@example.com',
        subscriptionPlanId: 'plan_basic_001'
      };
      
      const mockExistingTenant = {
        id: 'tenant_001',
        subdomain: 'existing-bakery'
      };
      
      // Mock findBySubdomain to return an existing tenant
      (mockPool.query as jest.Mock).mockResolvedValueOnce({
        rows: [mockExistingTenant],
        rowCount: 1
      });
      
      // Act & Assert
      await expect(tenantModel.createTenant(createRequest)).rejects.toThrow(
        "Subdomain 'existing-bakery' is already taken"
      );
    });
  });
  
  describe('updateTenant', () => {
    it('should update an existing tenant', async () => {
      // Arrange
      const tenantId = 'tenant_001';
      const updateRequest: UpdateTenantRequest = {
        name: 'Updated Bakery',
        contactEmail: 'updated@example.com'
      };
      
      const mockExistingTenant = {
        id: tenantId,
        name: 'Test Bakery',
        subdomain: 'test-bakery',
        is_active: true,
        subscription_id: 'plan_basic_001',
        settings: {
          timezone: 'UTC',
          dateFormat: 'MM/dd/yyyy',
          currencyCode: 'USD',
          language: 'en-US',
          theme: 'light',
          features: {}
        },
        contact_email: 'test@example.com',
        created_at: new Date(),
        updated_at: new Date()
      };
      
      const mockUpdatedTenant = {
        ...mockExistingTenant,
        name: 'Updated Bakery',
        contact_email: 'updated@example.com'
      };
      
      // Mock findById to return existing tenant
      (mockPool.query as jest.Mock).mockResolvedValueOnce({
        rows: [mockExistingTenant],
        rowCount: 1
      });
      
      // Mock update to return updated tenant
      (mockPool.query as jest.Mock).mockResolvedValueOnce({
        rows: [mockUpdatedTenant],
        rowCount: 1
      });
      
      // Act
      const result = await tenantModel.updateTenant(tenantId, updateRequest);
      
      // Assert
      expect(result).toBeDefined();
      expect(result.name).toBe('Updated Bakery');
      expect(result.contactEmail).toBe('updated@example.com');
      expect(mockPool.query).toHaveBeenCalledTimes(2);
    });
    
    it('should throw an error if tenant not found', async () => {
      // Arrange
      const tenantId = 'non_existent';
      const updateRequest: UpdateTenantRequest = {
        name: 'Updated Bakery'
      };
      
      // Mock findById to return null
      (mockPool.query as jest.Mock).mockResolvedValueOnce({
        rows: [],
        rowCount: 0
      });
      
      // Act & Assert
      await expect(tenantModel.updateTenant(tenantId, updateRequest)).rejects.toThrow(
        `Tenant with ID ${tenantId} not found`
      );
    });
  });
  
  describe('tenant isolation', () => {
    it('should set tenant context when provided', async () => {
      // Arrange
      const tenantId = 'tenant_001';
      const mockClient = {
        query: jest.fn().mockResolvedValue({ rows: [], rowCount: 0 }),
        release: jest.fn()
      };
      
      (mockPool.connect as jest.Mock).mockResolvedValue(mockClient);
      
      // Act
      await tenantModel.findAll({}, tenantId);
      
      // Assert
      expect(mockClient.query).toHaveBeenCalledWith('SET LOCAL app.current_tenant_id TO $1', [tenantId]);
    });
    
    it('should not set tenant context when not provided', async () => {
      // Arrange
      const mockClient = {
        query: jest.fn().mockResolvedValue({ rows: [], rowCount: 0 }),
        release: jest.fn()
      };
      
      (mockPool.connect as jest.Mock).mockResolvedValue(mockClient);
      
      // Act
      await tenantModel.findAll({});
      
      // Assert
      expect(mockClient.query).not.toHaveBeenCalledWith(
        expect.stringMatching(/SET LOCAL app.current_tenant_id/),
        expect.anything()
      );
    });
  });
});