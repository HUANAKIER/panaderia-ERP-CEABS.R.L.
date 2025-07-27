import { AuthService } from '../services/auth.service';
import { UserModel } from '../models/user.model';
import { TenantModel } from '../models/tenant.model';
import { testPool, setupTestDatabase, cleanupTestDatabase, closeTestDatabase } from './setup';
import { CreateUserRequest, LoginCredentials } from '@bakery-crm-erp/shared';
import jwt from 'jsonwebtoken';

describe('AuthService', () => {
  let authService: AuthService;
  let userModel: UserModel;
  let tenantModel: TenantModel;
  let tenant1Id: string;
  let tenant2Id: string;
  
  beforeAll(async () => {
    await setupTestDatabase();
    authService = new AuthService(testPool);
    userModel = new UserModel(testPool);
    tenantModel = new TenantModel(testPool);
    
    // Create test tenants
    const tenant1 = await tenantModel.createTenant({
      name: 'Auth Test Tenant 1',
      subdomain: 'auth-test-1',
      contactEmail: 'owner@auth-test-1.example',
      subscriptionPlanId: 'sub_basic_001'
    });
    
    const tenant2 = await tenantModel.createTenant({
      name: 'Auth Test Tenant 2',
      subdomain: 'auth-test-2',
      contactEmail: 'owner@auth-test-2.example',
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
  
  describe('register', () => {
    it('should register a new user', async () => {
      // Arrange
      const userData: CreateUserRequest = {
        email: 'register@example.com',
        password: 'Password123!',
        firstName: 'John',
        lastName: 'Doe',
        role: 'manager',
        tenantId: tenant1Id
      };
      
      // Act
      const user = await authService.register(userData);
      
      // Assert
      expect(user).toBeDefined();
      expect(user.id).toBeDefined();
      expect(user.email).toBe(userData.email);
      expect(user.firstName).toBe(userData.firstName);
      expect(user.lastName).toBe(userData.lastName);
      expect(user.role).toBe(userData.role);
      expect(user.tenantId).toBe(tenant1Id);
    });
    
    it('should throw an error if email is already registered', async () => {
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
      await authService.register(userData);
      
      // Act & Assert
      await expect(authService.register(userData)).rejects.toThrow(
        "Email 'duplicate@example.com' is already registered in this tenant"
      );
    });
  });
  
  describe('login', () => {
    it('should authenticate a user with valid credentials', async () => {
      // Arrange
      const userData: CreateUserRequest = {
        email: 'login@example.com',
        password: 'Password123!',
        firstName: 'John',
        lastName: 'Doe',
        role: 'manager',
        tenantId: tenant1Id
      };
      
      await authService.register(userData);
      
      const credentials: LoginCredentials = {
        email: userData.email,
        password: userData.password
      };
      
      // Act
      const result = await authService.login(credentials, tenant1Id);
      
      // Assert
      expect(result).toBeDefined();
      expect(result.user).toBeDefined();
      expect(result.user.email).toBe(userData.email);
      expect(result.token).toBeDefined();
      expect(result.refreshToken).toBeDefined();
      expect(result.expiresAt).toBeDefined();
      expect(typeof result.expiresAt).toBe('number');
      
      // Verify token contains correct user info
      const decoded = jwt.decode(result.token) as any;
      expect(decoded).toBeDefined();
      expect(decoded.userId).toBe(result.user.id);
      expect(decoded.tenantId).toBe(tenant1Id);
      expect(decoded.role).toBe('manager');
    });
    
    it('should reject invalid credentials', async () => {
      // Arrange
      const userData: CreateUserRequest = {
        email: 'invalid@example.com',
        password: 'Password123!',
        firstName: 'John',
        lastName: 'Doe',
        role: 'manager',
        tenantId: tenant1Id
      };
      
      await authService.register(userData);
      
      const credentials: LoginCredentials = {
        email: userData.email,
        password: 'WrongPassword123!'
      };
      
      // Act & Assert
      await expect(authService.login(credentials, tenant1Id)).rejects.toThrow('Invalid email or password');
    });
    
    it('should lock account after multiple failed attempts', async () => {
      // Arrange
      const userData: CreateUserRequest = {
        email: 'lockout@example.com',
        password: 'Password123!',
        firstName: 'John',
        lastName: 'Doe',
        role: 'manager',
        tenantId: tenant1Id
      };
      
      await authService.register(userData);
      
      const invalidCredentials: LoginCredentials = {
        email: userData.email,
        password: 'WrongPassword123!'
      };
      
      // Act - Attempt login multiple times with wrong password
      try {
        await authService.login(invalidCredentials, tenant1Id);
      } catch (e) {}
      
      try {
        await authService.login(invalidCredentials, tenant1Id);
      } catch (e) {}
      
      try {
        await authService.login(invalidCredentials, tenant1Id);
      } catch (e) {}
      
      // Assert - Fourth attempt should lock the account
      await expect(authService.login(invalidCredentials, tenant1Id)).rejects.toThrow('Account locked');
      
      // Valid credentials should also be rejected during lockout
      const validCredentials: LoginCredentials = {
        email: userData.email,
        password: 'Password123!'
      };
      
      await expect(authService.login(validCredentials, tenant1Id)).rejects.toThrow('Account locked');
    });
  });
  
  describe('refreshToken', () => {
    it('should issue a new token with a valid refresh token', async () => {
      // Arrange
      const userData: CreateUserRequest = {
        email: 'refresh@example.com',
        password: 'Password123!',
        firstName: 'John',
        lastName: 'Doe',
        role: 'manager',
        tenantId: tenant1Id
      };
      
      await authService.register(userData);
      
      const credentials: LoginCredentials = {
        email: userData.email,
        password: userData.password
      };
      
      const loginResult = await authService.login(credentials, tenant1Id);
      
      // Act
      const refreshResult = await authService.refreshToken(loginResult.refreshToken);
      
      // Assert
      expect(refreshResult).toBeDefined();
      expect(refreshResult.token).toBeDefined();
      expect(refreshResult.refreshToken).toBeDefined();
      expect(refreshResult.token).not.toBe(loginResult.token);
      expect(refreshResult.user.email).toBe(userData.email);
    });
    
    it('should reject an invalid refresh token', async () => {
      // Arrange
      const invalidToken = 'invalid.refresh.token';
      
      // Act & Assert
      await expect(authService.refreshToken(invalidToken)).rejects.toThrow('Invalid refresh token');
    });
  });
  
  describe('password reset', () => {
    it('should initiate password reset for a valid user', async () => {
      // Arrange
      const userData: CreateUserRequest = {
        email: 'reset@example.com',
        password: 'Password123!',
        firstName: 'John',
        lastName: 'Doe',
        role: 'manager',
        tenantId: tenant1Id
      };
      
      await authService.register(userData);
      
      // Act
      const resetToken = await authService.initiatePasswordReset(userData.email, tenant1Id);
      
      // Assert
      expect(resetToken).toBeDefined();
      expect(typeof resetToken).toBe('string');
      
      // Verify token is valid JWT
      const decoded = jwt.decode(resetToken) as any;
      expect(decoded).toBeDefined();
      expect(decoded.purpose).toBe('password-reset');
    });
    
    it('should return a fake token for non-existent users', async () => {
      // Arrange
      const nonExistentEmail = 'nonexistent@example.com';
      
      // Act
      const resetToken = await authService.initiatePasswordReset(nonExistentEmail, tenant1Id);
      
      // Assert
      expect(resetToken).toBeDefined();
      expect(typeof resetToken).toBe('string');
      // Should not be a valid JWT
      expect(() => jwt.decode(resetToken)).not.toThrow();
    });
    
    it('should complete password reset with valid token', async () => {
      // Arrange
      const userData: CreateUserRequest = {
        email: 'complete-reset@example.com',
        password: 'Password123!',
        firstName: 'John',
        lastName: 'Doe',
        role: 'manager',
        tenantId: tenant1Id
      };
      
      const user = await authService.register(userData);
      
      // Generate a real reset token
      const resetToken = jwt.sign(
        { userId: user.id, tenantId: user.tenantId, purpose: 'password-reset' },
        process.env.JWT_SECRET || 'dev-secret-key-change-in-production',
        { expiresIn: '1h' }
      );
      
      const newPassword = 'NewPassword456!';
      
      // Act
      const result = await authService.completePasswordReset(resetToken, newPassword);
      
      // Assert
      expect(result).toBe(true);
      
      // Verify new password works
      const credentials: LoginCredentials = {
        email: userData.email,
        password: newPassword
      };
      
      const loginResult = await authService.login(credentials, tenant1Id);
      expect(loginResult).toBeDefined();
      expect(loginResult.user.email).toBe(userData.email);
    });
  });
  
  describe('changePassword', () => {
    it('should change password for authenticated user', async () => {
      // Arrange
      const userData: CreateUserRequest = {
        email: 'change-pwd@example.com',
        password: 'Password123!',
        firstName: 'John',
        lastName: 'Doe',
        role: 'manager',
        tenantId: tenant1Id
      };
      
      const user = await authService.register(userData);
      const newPassword = 'NewPassword456!';
      
      // Act
      const result = await authService.changePassword(
        user.id,
        userData.password,
        newPassword,
        tenant1Id
      );
      
      // Assert
      expect(result).toBe(true);
      
      // Verify new password works
      const credentials: LoginCredentials = {
        email: userData.email,
        password: newPassword
      };
      
      const loginResult = await authService.login(credentials, tenant1Id);
      expect(loginResult).toBeDefined();
      expect(loginResult.user.email).toBe(userData.email);
    });
    
    it('should reject change with incorrect current password', async () => {
      // Arrange
      const userData: CreateUserRequest = {
        email: 'change-pwd-fail@example.com',
        password: 'Password123!',
        firstName: 'John',
        lastName: 'Doe',
        role: 'manager',
        tenantId: tenant1Id
      };
      
      const user = await authService.register(userData);
      const newPassword = 'NewPassword456!';
      
      // Act & Assert
      await expect(authService.changePassword(
        user.id,
        'WrongPassword123!',
        newPassword,
        tenant1Id
      )).rejects.toThrow('Current password is incorrect');
    });
  });
});