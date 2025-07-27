import { Pool } from 'pg';
import bcrypt from 'bcrypt';
import { User, CreateUserRequest, UpdateUserRequest, UserRole } from '@bakery-crm-erp/shared';
import { BaseModel } from './base.model';
import { createLogger } from '../utils/logger';

const logger = createLogger('UserModel');

/**
 * User model for authentication and authorization
 */
export class UserModel extends BaseModel<User> {
  constructor(pool: Pool) {
    super('users', pool);
  }
  
  /**
   * Find a user by email within a tenant
   * @param email User email
   * @param tenantId Tenant ID
   * @returns User or null if not found
   */
  async findByEmail(email: string, tenantId: string): Promise<User | null> {
    try {
      const client = await this.pool.connect();
      
      try {
        // Set tenant context
        await client.query('SET LOCAL app.current_tenant_id TO $1', [tenantId]);
        
        const result = await client.query(
          'SELECT * FROM users WHERE email = $1 AND tenant_id = $2',
          [email, tenantId]
        );
        
        return result.rows.length > 0 ? this.mapRowToEntity(result.rows[0]) : null;
      } finally {
        client.release();
      }
    } catch (error) {
      logger.error('Error finding user by email', { error, email, tenantId });
      throw error;
    }
  }
  
  /**
   * Create a new user with password hashing
   * @param data User creation data
   * @returns Created user
   */
  async createUser(data: CreateUserRequest): Promise<User> {
    try {
      // Check if email is already taken within the tenant
      const existingUser = await this.findByEmail(data.email, data.tenantId);
      
      if (existingUser) {
        throw new Error(`Email '${data.email}' is already registered in this tenant`);
      }
      
      // Hash password
      const passwordHash = await bcrypt.hash(data.password, 10);
      
      // Create user
      const userData: Partial<User> = {
        tenantId: data.tenantId,
        email: data.email,
        firstName: data.firstName,
        lastName: data.lastName,
        role: data.role,
        permissions: this.getDefaultPermissions(data.role),
        isActive: true
      };
      
      // Add password hash directly in the query to avoid storing it in the User object
      return await this.transaction(async (client) => {
        const result = await client.query(
          `INSERT INTO users (
            tenant_id, email, password_hash, first_name, last_name, 
            role, permissions, is_active, created_at, updated_at
          ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, NOW(), NOW()) RETURNING *`,
          [
            data.tenantId, data.email, passwordHash, data.firstName, data.lastName,
            data.role, JSON.stringify(this.getDefaultPermissions(data.role)), true
          ]
        );
        
        return this.mapRowToEntity(result.rows[0]);
      }, data.tenantId);
    } catch (error) {
      logger.error('Error creating user', { error, email: data.email, tenantId: data.tenantId });
      throw error;
    }
  }
  
  /**
   * Update a user's information
   * @param id User ID
   * @param data Updated user data
   * @param tenantId Tenant ID
   * @returns Updated user
   */
  async updateUser(id: string, data: UpdateUserRequest, tenantId: string): Promise<User> {
    try {
      // Get current user
      const currentUser = await this.findById(id, tenantId);
      
      if (!currentUser) {
        throw new Error(`User with ID ${id} not found in tenant ${tenantId}`);
      }
      
      // Update permissions if role changed
      let permissions = currentUser.permissions;
      if (data.role && data.role !== currentUser.role) {
        permissions = this.getDefaultPermissions(data.role);
      }
      
      // Update user
      const updateData: Partial<User> = {
        ...(data.firstName && { firstName: data.firstName }),
        ...(data.lastName && { lastName: data.lastName }),
        ...(data.role && { role: data.role }),
        ...(data.isActive !== undefined && { isActive: data.isActive }),
        permissions
      };
      
      return await this.update(id, updateData, tenantId);
    } catch (error) {
      logger.error('Error updating user', { error, id, tenantId });
      throw error;
    }
  }
  
  /**
   * Update a user's password
   * @param id User ID
   * @param newPassword New password
   * @param tenantId Tenant ID
   * @returns True if password was updated
   */
  async updatePassword(id: string, newPassword: string, tenantId: string): Promise<boolean> {
    try {
      // Hash new password
      const passwordHash = await bcrypt.hash(newPassword, 10);
      
      // Update password
      const client = await this.pool.connect();
      
      try {
        // Set tenant context
        await client.query('SET LOCAL app.current_tenant_id TO $1', [tenantId]);
        
        const result = await client.query(
          'UPDATE users SET password_hash = $1, updated_at = NOW() WHERE id = $2 AND tenant_id = $3 RETURNING id',
          [passwordHash, id, tenantId]
        );
        
        return (result.rowCount || 0) > 0;
      } finally {
        client.release();
      }
    } catch (error) {
      logger.error('Error updating password', { error, id, tenantId });
      throw error;
    }
  }
  
  /**
   * Verify a user's password
   * @param email User email
   * @param password Password to verify
   * @param tenantId Tenant ID
   * @returns User if authentication succeeds, null otherwise
   */
  async verifyCredentials(email: string, password: string, tenantId: string): Promise<User | null> {
    try {
      const client = await this.pool.connect();
      
      try {
        // Set tenant context
        await client.query('SET LOCAL app.current_tenant_id TO $1', [tenantId]);
        
        // Get user with password hash
        const result = await client.query(
          'SELECT * FROM users WHERE email = $1 AND tenant_id = $2',
          [email, tenantId]
        );
        
        if (result.rows.length === 0) {
          return null;
        }
        
        const user = result.rows[0];
        
        // Verify password
        const isValid = await bcrypt.compare(password, user.password_hash);
        
        if (!isValid) {
          return null;
        }
        
        // Update last login timestamp
        await client.query(
          'UPDATE users SET last_login_at = NOW() WHERE id = $1',
          [user.id]
        );
        
        return this.mapRowToEntity(user);
      } finally {
        client.release();
      }
    } catch (error) {
      logger.error('Error verifying credentials', { error, email, tenantId });
      throw error;
    }
  }
  
  /**
   * Get default permissions for a user role
   * @param role User role
   * @returns Array of permissions
   */
  private getDefaultPermissions(role: UserRole) {
    switch (role) {
      case 'owner':
        return [
          { resource: 'users', actions: ['create', 'read', 'update', 'delete'] },
          { resource: 'customers', actions: ['create', 'read', 'update', 'delete'] },
          { resource: 'recipes', actions: ['create', 'read', 'update', 'delete'] },
          { resource: 'inventory', actions: ['create', 'read', 'update', 'delete'] },
          { resource: 'orders', actions: ['create', 'read', 'update', 'delete'] },
          { resource: 'financials', actions: ['create', 'read', 'update', 'delete'] },
          { resource: 'production', actions: ['create', 'read', 'update', 'delete'] },
          { resource: 'settings', actions: ['read', 'update'] }
        ];
      
      case 'manager':
        return [
          { resource: 'users', actions: ['read'] },
          { resource: 'customers', actions: ['create', 'read', 'update'] },
          { resource: 'recipes', actions: ['create', 'read', 'update'] },
          { resource: 'inventory', actions: ['create', 'read', 'update'] },
          { resource: 'orders', actions: ['create', 'read', 'update'] },
          { resource: 'financials', actions: ['read'] },
          { resource: 'production', actions: ['create', 'read', 'update'] },
          { resource: 'settings', actions: ['read'] }
        ];
      
      case 'employee':
        return [
          { resource: 'customers', actions: ['read'] },
          { resource: 'recipes', actions: ['read'] },
          { resource: 'inventory', actions: ['read'] },
          { resource: 'orders', actions: ['create', 'read', 'update'] }
        ];
      
      default:
        return [];
    }
  }
  
  /**
   * Map a database row to a User entity
   * @param row Database row
   * @returns User entity
   */
  protected mapRowToEntity(row: any): User {
    return {
      id: row.id,
      tenantId: row.tenant_id,
      email: row.email,
      firstName: row.first_name,
      lastName: row.last_name,
      role: row.role,
      permissions: row.permissions,
      lastLoginAt: row.last_login_at,
      isActive: row.is_active,
      createdAt: row.created_at,
      updatedAt: row.updated_at
    };
  }
}