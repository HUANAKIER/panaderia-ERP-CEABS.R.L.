import { Pool } from 'pg';
import { 
  Customer, 
  CreateCustomerRequest, 
  UpdateCustomerRequest, 
  CustomerSearchParams,
  CommunicationLog,
  AddCommunicationLogRequest,
  PaginatedResponse
} from '@bakery-crm-erp/shared';
import { BaseModel } from './base.model';
import { createLogger } from '../utils/logger';

const logger = createLogger('CustomerModel');

/**
 * Customer model for CRM functionality
 */
export class CustomerModel extends BaseModel<Customer> {
  constructor(pool: Pool) {
    super('customers', pool);
  }
  
  /**
   * Create a new customer
   * @param data Customer creation data
   * @returns Created customer
   */
  async createCustomer(data: CreateCustomerRequest): Promise<Customer> {
    try {
      // Create customer with proper data structure
      const customerData: Partial<Customer> = {
        tenantId: data.tenantId,
        personalInfo: data.personalInfo,
        preferences: data.preferences || {},
        allergies: data.allergies || []
      };
      
      return await this.create(customerData, data.tenantId);
    } catch (error) {
      logger.error('Error creating customer', { 
        error, 
        email: data.personalInfo.email, 
        tenantId: data.tenantId 
      });
      throw error;
    }
  }
  
  /**
   * Update an existing customer
   * @param id Customer ID
   * @param data Updated customer data
   * @param tenantId Tenant ID
   * @returns Updated customer
   */
  async updateCustomer(id: string, data: UpdateCustomerRequest, tenantId: string): Promise<Customer> {
    try {
      // Get current customer
      const currentCustomer = await this.findById(id, tenantId);
      
      if (!currentCustomer) {
        throw new Error(`Customer with ID ${id} not found in tenant ${tenantId}`);
      }
      
      // Merge update data with current data
      const updateData: Partial<Customer> = {};
      
      if (data.personalInfo) {
        updateData.personalInfo = {
          ...currentCustomer.personalInfo,
          ...data.personalInfo
        };
      }
      
      if (data.preferences) {
        updateData.preferences = {
          ...currentCustomer.preferences,
          ...data.preferences
        };
      }
      
      if (data.allergies) {
        updateData.allergies = data.allergies;
      }
      
      return await this.update(id, updateData, tenantId);
    } catch (error) {
      logger.error('Error updating customer', { error, id, tenantId });
      throw error;
    }
  }
  
  /**
   * Find a customer by email within a tenant
   * @param email Customer email
   * @param tenantId Tenant ID
   * @returns Customer or null if not found
   */
  async findByEmail(email: string, tenantId: string): Promise<Customer | null> {
    try {
      const client = await this.pool.connect();
      
      try {
        // Set tenant context
        await client.query('SET LOCAL app.current_tenant_id TO $1', [tenantId]);
        
        const result = await client.query(
          `SELECT * FROM customers 
           WHERE personal_info->>'email' = $1 
           AND tenant_id = $2`,
          [email, tenantId]
        );
        
        return result.rows.length > 0 ? this.mapRowToEntity(result.rows[0]) : null;
      } finally {
        client.release();
      }
    } catch (error) {
      logger.error('Error finding customer by email', { error, email, tenantId });
      throw error;
    }
  }
  
  /**
   * Search for customers with advanced filtering and pagination
   * @param params Search parameters
   * @param tenantId Tenant ID
   * @returns Paginated customer results
   */
  async searchCustomers(
    params: CustomerSearchParams,
    tenantId: string
  ): Promise<PaginatedResponse<Customer>> {
    try {
      const client = await this.pool.connect();
      
      try {
        // Set tenant context
        await client.query('SET LOCAL app.current_tenant_id TO $1', [tenantId]);
        
        // Build query
        let queryParams: any[] = [tenantId];
        let paramIndex = 2;
        let whereConditions: string[] = ['tenant_id = $1'];
        
        // Add text search if query is provided
        if (params.query && params.query.trim()) {
          whereConditions.push(`search_vector @@ plainto_tsquery('english', $${paramIndex})`);
          queryParams.push(params.query.trim());
          paramIndex++;
        }
        
        // Add specific filters
        if (params.name) {
          whereConditions.push(
            `(personal_info->>'firstName' ILIKE $${paramIndex} OR personal_info->>'lastName' ILIKE $${paramIndex})`
          );
          queryParams.push(`%${params.name}%`);
          paramIndex++;
        }
        
        if (params.email) {
          whereConditions.push(`personal_info->>'email' ILIKE $${paramIndex}`);
          queryParams.push(`%${params.email}%`);
          paramIndex++;
        }
        
        if (params.phone) {
          whereConditions.push(`personal_info->>'phone' ILIKE $${paramIndex}`);
          queryParams.push(`%${params.phone}%`);
          paramIndex++;
        }
        
        if (params.hasAllergies === true) {
          whereConditions.push(`jsonb_array_length(allergies) > 0`);
        }
        
        if (params.preferredContactMethod) {
          whereConditions.push(`preferences->>'preferredContactMethod' = $${paramIndex}`);
          queryParams.push(params.preferredContactMethod);
          paramIndex++;
        }
        
        // Add any additional filters from the params.filters object
        if (params.filters && Object.keys(params.filters).length > 0) {
          for (const [key, value] of Object.entries(params.filters)) {
            // Handle JSONB paths with dot notation (e.g., "personalInfo.address.city")
            if (key.includes('.')) {
              const parts = key.split('.');
              let jsonPath = parts[0];
              
              for (let i = 1; i < parts.length; i++) {
                jsonPath += `->'${parts[i]}'`;
              }
              
              whereConditions.push(`${jsonPath}::text ILIKE $${paramIndex}`);
              queryParams.push(`%${value}%`);
              paramIndex++;
            } else {
              whereConditions.push(`${key} = $${paramIndex}`);
              queryParams.push(value);
              paramIndex++;
            }
          }
        }
        
        // Build the WHERE clause
        const whereClause = whereConditions.length > 0 
          ? `WHERE ${whereConditions.join(' AND ')}` 
          : '';
        
        // Add sorting
        const sortField = params.sortBy || 'created_at';
        const sortDirection = params.sortDirection === 'asc' ? 'ASC' : 'DESC';
        
        // Get total count
        const countQuery = `
          SELECT COUNT(*) 
          FROM customers 
          ${whereClause}
        `;
        
        const countResult = await client.query(countQuery, queryParams);
        const total = parseInt(countResult.rows[0].count, 10);
        
        // Get paginated results
        const page = params.pagination?.page || 1;
        const limit = params.pagination?.limit || 20;
        const offset = (page - 1) * limit;
        
        const dataQuery = `
          SELECT * 
          FROM customers 
          ${whereClause}
          ORDER BY ${sortField} ${sortDirection}
          LIMIT ${limit} OFFSET ${offset}
        `;
        
        const dataResult = await client.query(dataQuery, queryParams);
        const customers = dataResult.rows.map(row => this.mapRowToEntity(row));
        
        return {
          data: customers,
          total,
          page,
          limit,
          totalPages: Math.ceil(total / limit)
        };
      } finally {
        client.release();
      }
    } catch (error) {
      logger.error('Error searching customers', { error, params, tenantId });
      throw error;
    }
  }
  
  /**
   * Add a communication log entry for a customer
   * @param data Communication log data
   * @param tenantId Tenant ID
   * @returns Created communication log
   */
  async addCommunicationLog(
    data: AddCommunicationLogRequest,
    tenantId: string
  ): Promise<CommunicationLog> {
    try {
      const client = await this.pool.connect();
      
      try {
        // Set tenant context
        await client.query('SET LOCAL app.current_tenant_id TO $1', [tenantId]);
        
        // Verify customer exists and belongs to tenant
        const customerCheck = await client.query(
          'SELECT id FROM customers WHERE id = $1 AND tenant_id = $2',
          [data.customerId, tenantId]
        );
        
        if (customerCheck.rows.length === 0) {
          throw new Error(`Customer with ID ${data.customerId} not found in tenant ${tenantId}`);
        }
        
        // Insert communication log
        const result = await client.query(
          `INSERT INTO communication_logs (
            tenant_id, customer_id, type, direction, subject, 
            content, timestamp, user_id, metadata
          ) VALUES ($1, $2, $3, $4, $5, $6, NOW(), $7, $8)
          RETURNING *`,
          [
            tenantId,
            data.customerId,
            data.type,
            data.direction,
            data.subject || null,
            data.content,
            data.userId || null,
            data.metadata ? JSON.stringify(data.metadata) : null
          ]
        );
        
        return this.mapCommunicationLogRow(result.rows[0]);
      } finally {
        client.release();
      }
    } catch (error) {
      logger.error('Error adding communication log', { 
        error, 
        customerId: data.customerId, 
        tenantId 
      });
      throw error;
    }
  }
  
  /**
   * Get communication logs for a customer
   * @param customerId Customer ID
   * @param options Pagination options
   * @param tenantId Tenant ID
   * @returns Array of communication logs
   */
  async getCommunicationLogs(
    customerId: string,
    options: { limit?: number; offset?: number } = {},
    tenantId: string
  ): Promise<CommunicationLog[]> {
    try {
      const client = await this.pool.connect();
      
      try {
        // Set tenant context
        await client.query('SET LOCAL app.current_tenant_id TO $1', [tenantId]);
        
        // Verify customer exists and belongs to tenant
        const customerCheck = await client.query(
          'SELECT id FROM customers WHERE id = $1 AND tenant_id = $2',
          [customerId, tenantId]
        );
        
        if (customerCheck.rows.length === 0) {
          throw new Error(`Customer with ID ${customerId} not found in tenant ${tenantId}`);
        }
        
        // Get communication logs
        const limit = options.limit || 100;
        const offset = options.offset || 0;
        
        const result = await client.query(
          `SELECT * FROM communication_logs
           WHERE customer_id = $1 AND tenant_id = $2
           ORDER BY timestamp DESC
           LIMIT $3 OFFSET $4`,
          [customerId, tenantId, limit, offset]
        );
        
        return result.rows.map(row => this.mapCommunicationLogRow(row));
      } finally {
        client.release();
      }
    } catch (error) {
      logger.error('Error getting communication logs', { 
        error, 
        customerId, 
        tenantId 
      });
      throw error;
    }
  }
  
  /**
   * Get customer with communication logs
   * @param id Customer ID
   * @param tenantId Tenant ID
   * @returns Customer with communication logs
   */
  async getCustomerWithCommunicationLogs(
    id: string,
    tenantId: string
  ): Promise<Customer | null> {
    try {
      // Get customer
      const customer = await this.findById(id, tenantId);
      
      if (!customer) {
        return null;
      }
      
      // Get communication logs
      const logs = await this.getCommunicationLogs(id, { limit: 10 }, tenantId);
      
      // Add logs to customer
      return {
        ...customer,
        communicationLogs: logs
      };
    } catch (error) {
      logger.error('Error getting customer with communication logs', { 
        error, 
        id, 
        tenantId 
      });
      throw error;
    }
  }
  
  /**
   * Map a database row to a Customer entity
   * @param row Database row
   * @returns Customer entity
   */
  protected mapRowToEntity(row: any): Customer {
    return {
      id: row.id,
      tenantId: row.tenant_id,
      personalInfo: row.personal_info,
      preferences: row.preferences,
      allergies: row.allergies,
      createdAt: row.created_at,
      updatedAt: row.updated_at
    };
  }
  
  /**
   * Map a database row to a CommunicationLog entity
   * @param row Database row
   * @returns CommunicationLog entity
   */
  private mapCommunicationLogRow(row: any): CommunicationLog {
    return {
      id: row.id,
      customerId: row.customer_id,
      type: row.type,
      direction: row.direction,
      subject: row.subject,
      content: row.content,
      timestamp: row.timestamp,
      userId: row.user_id,
      metadata: row.metadata
    };
  }
}