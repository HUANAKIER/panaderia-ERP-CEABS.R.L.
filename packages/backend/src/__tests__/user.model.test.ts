import { UserModel } from '../models/user.model';
import { TenantModel } from '../models/tenant.model';
import { testPool, setupTestDatabase, cleanupTestDatabase, closeTestDatabase } from './setup';
import { CreateUserRequest, UpdateUserRequest, CreateTenantRequest } from '@bakery-crm-erp/shared';

describe('UserModel', () => {
  let userModel: UserModel;
  let tenantModel: TenantModel;
  let tenant1Id: string;
  let tenant2Id: string;
  
  beforeAll(async () => {
    await setupTestDatabase();
    userModel = new UserModel(testPool);
    tenantModel = new TenantModel(testPool);
    
    // Create test tenants
    const tenant1 = await tenantModel.createTenant({
      name: 'Tenant 1',
      subdomain: 'tenant1',
      contactEmail: 'owner@tenant1.example',
      subscriptionPlanId: 'sub_basic_001'
    });
    
    const tenant2 = await tenantModel.createTenant({
      name: 'Tenant 2',
      subdomain: 'tenant2',
      contactEmail: 'owner@tenant2.example',
      subscriptionPlanId: 'sub_basic_001'
    });
    
    tenant1Id = tenant1.id;
    tenant2Id = tenant2.id;
  });
  
  afterEach(async () => {
    // Clean up users but keep tenants
    await testPool.query('TRUNCATE TABLE users CASCADE');
  });
  
  afterAll(async () => {
    await cleanupTestDatabase();
    await closeTestDatabase();
  });
  
  describe('createUser', () => {
    it('should create a new user in a tenant', async () => {
      // Arrange
      const userData: CreateUserRequest = {
        email: 'user@example.com',
        password: 'Password123!',
        firstName: 'John',
        lastName: 'Doe',
        role: 'manager',
        tenantId: tenant1Id
      };
      
      // Act
      const user = await userModel.createUser(userData);
      
      // Assert
      expect(user).toBeDefined();
      expect(user.id).toBeDefined();
      expect(user.email).toBe(userData.email);
      expect(user.firstName).toBe(userData.firstName);
      expect(user.lastName).toBe(userData.lastName);
      expect(user.role).toBe(userData.role);
      expect(user.tenantId).toBe(tenant1Id);
      expect(user.permissions).toHaveLength(8); // Manager has 8 permission entries
    });
    
    it('should throw an error if email is already used in the same tenant', async () => {
      // Arrange
      const userData: CreateUserRequest = {
        email: 'duplicate@example.com',
        password: 'Password123!',
        firstName: 'John',
        lastName: 'Doe',
        role: 'manager',
        tenantId: tenant1Id
      };
      
      // Create first user
      await userModel.createUser(userData);
      
      // Act & Assert
      await expect(userModel.createUser(userData)).rejects.toThrow(
        "Email 'duplicate@example.com' is already registered in this tenant"
      );
    });
    
    it('should allow the same email in different tenants', async () => {
      // Arrange
      const email = 'sameemail@example.com';
      
      const userData1: CreateUserRequest = {
        email,
        password: 'Password123!',
        firstName: 'John',
        lastName: 'Doe',
        role: 'manager',
        tenantId: tenant1Id
      };
      
      const userData2: CreateUserRequest = {
        email,
        password: 'Password123!',
        firstName: 'Jane',
        lastName: 'Smith',
        role: 'employee',
        tenantId: tenant2Id
      };
      
      // Act
      const user1 = await userModel.createUser(userData1);
      const user2 = await userModel.createUser(userData2);
      
      // Assert
      expect(user1.email).toBe(email);
      expect(user2.email).toBe(email);
      expect(user1.tenantId).toBe(tenant1Id);
      expect(user2.tenantId).toBe(tenant2Id);
    });
  });
  
  describe('findByEmail', () => {
    it('should find a user by email within a tenant', async () => {
      // Arrange
      const email = 'find@example.com';
      
      const userData: CreateUserRequest = {
        email,
        password: 'Password123!',
        firstName: 'John',
        lastName: 'Doe',
        role: 'manager',
        tenantId: tenant1Id
      };
      
      await userModel.createUser(userData);
      
      // Act
      const user = await userModel.findByEmail(email, tenant1Id);
      
      // Assert
      expect(user).toBeDefined();
      expect(user?.email).toBe(email);
    });
    
    it('should not find a user from a different tenant', async () => {
      // Arrange
      const email = 'tenant-isolation@example.com';
      
      const userData: CreateUserRequest = {
        email,
        password: 'Password123!',
        firstName: 'John',
        lastName: 'Doe',
        role: 'manager',
        tenantId: tenant1Id
      };
      
      await userModel.createUser(userData);
      
      // Act
      const user = await userModel.findByEmail(email, tenant2Id);
      
      // Assert
      expect(user).toBeNull();
    });
  });
  
  describe('verifyCredentials', () => {
    it('should verify valid credentials', async () => {
      // Arrange
      const email = 'auth@example.com';
      const password = 'Password123!';
      
      const userData: CreateUserRequest = {
        email,
        password,
        firstName: 'John',
        lastName: 'Doe',
        role: 'manager',
        tenantId: tenant1Id
      };
      
      await userModel.createUser(userData);
      
      // Act
      const user = await userModel.verifyCredentials(email, password, tenant1Id);
      
      // Assert
      expect(user).toBeDefined();
      expect(user?.email).toBe(email);
    });
    
    it('should reject invalid password', async () => {
      // Arrange
      const email = 'auth2@example.com';
      
      const userData: CreateUserRequest = {
        email,
        password: 'Password123!',
        firstName: 'John',
        lastName: 'Doe',
        role: 'manager',
        tenantId: tenant1Id
      };
      
      await userModel.createUser(userData);
      
      // Act
      const user = await userModel.verifyCredentials(email, 'WrongPassword', tenant1Id);
      
      // Assert
      expect(user).toBeNull();
    });
    
    it('should reject credentials from wrong tenant', async () => {
      // Arrange
      const email = 'auth3@example.com';
      const password = 'Password123!';
      
      const userData: CreateUserRequest = {
        email,
        password,
        firstName: 'John',
        lastName: 'Doe',
        role: 'manager',
        tenantId: tenant1Id
      };
      
      await userModel.createUser(userData);
      
      // Act
      const user = await userModel.verifyCredentials(email, password, tenant2Id);
      
      // Assert
      expect(user).toBeNull();
    });
  });
  
  describe('updateUser', () => {
    it('should update user information', async () => {
      // Arrange
      const userData: CreateUserRequest = {
        email: 'update@example.com',
        password: 'Password123!',
        firstName: 'John',
        lastName: 'Doe',
        role: 'employee',
        tenantId: tenant1Id
      };
      
      const createdUser = await userModel.createUser(userData);
      
      const updateData: UpdateUserRequest = {
        firstName: 'Updated',
        lastName: 'Name',
        role: 'manager'
      };
      
      // Act
      const updatedUser = await userModel.updateUser(createdUser.id, updateData, tenant1Id);
      
      // Assert
      expect(updatedUser).toBeDefined();
      expect(updatedUser.firstName).toBe(updateData.firstName);
      expect(updatedUser.lastName).toBe(updateData.lastName);
      expect(updatedUser.role).toBe(updateData.role);
      // Permissions should be updated for the new role
      expect(updatedUser.permissions.length).toBeGreaterThan(createdUser.permissions.length);
    });
    
    it('should not update user from different tenant', async () => {
      // Arrange
      const userData: CreateUserRequest = {
        email: 'tenant-isolation-update@example.com',
        password: 'Password123!',
        firstName: 'John',
        lastName: 'Doe',
        role: 'employee',
        tenantId: tenant1Id
      };
      
      const createdUser = await userModel.createUser(userData);
      
      const updateData: UpdateUserRequest = {
        firstName: 'Updated',
        lastName: 'Name'
      };
      
      // Act & Assert
      await expect(userModel.updateUser(createdUser.id, updateData, tenant2Id)).rejects.toThrow();
    });
  });
});