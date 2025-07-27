import { BaseEntity, TenantScoped } from '@bakery-crm-erp/shared';
import { Pool, PoolClient } from 'pg';
import { createLogger } from '../utils/logger';

const logger = createLogger('BaseModel');

/**
 * Base model class for all database entities
 */
export abstract class BaseModel<T extends BaseEntity> {
  protected tableName: string;
  protected pool: Pool;
  
  constructor(tableName: string, pool: Pool) {
    this.tableName = tableName;
    this.pool = pool;
  }
  
  /**
   * Find entity by ID with tenant isolation
   * @param id Entity ID
   * @param tenantId Current tenant ID for row-level security
   * @returns Entity or null if not found
   */
  async findById(id: string, tenantId?: string): Promise<T | null> {
    try {
      const client = await this.pool.connect();
      
      try {
        // Set tenant context if provided
        if (tenantId) {
          await client.query('SET LOCAL app.current_tenant_id TO $1', [tenantId]);
        }
        
        const result = await client.query(
          `SELECT * FROM ${this.tableName} WHERE id = $1`,
          [id]
        );
        
        return result.rows.length > 0 ? this.mapRowToEntity(result.rows[0]) : null;
      } finally {
        client.release();
      }
    } catch (error) {
      logger.error('Error finding entity by ID', { error, id, tenantId });
      throw error;
    }
  }
  
  /**
   * Find all entities with optional filtering and pagination
   * @param options Query options
   * @param tenantId Current tenant ID for row-level security
   * @returns Array of entities
   */
  async findAll(
    options: {
      filters?: Record<string, any>;
      pagination?: { page: number; limit: number };
      sortBy?: string;
      sortDirection?: 'asc' | 'desc';
    } = {},
    tenantId?: string
  ): Promise<T[]> {
    try {
      const client = await this.pool.connect();
      
      try {
        // Set tenant context if provided
        if (tenantId) {
          await client.query('SET LOCAL app.current_tenant_id TO $1', [tenantId]);
        }
        
        // Build query
        let query = `SELECT * FROM ${this.tableName}`;
        const params: any[] = [];
        let paramIndex = 1;
        
        // Add filters
        if (options.filters && Object.keys(options.filters).length > 0) {
          const filterClauses: string[] = [];
          
          for (const [key, value] of Object.entries(options.filters)) {
            filterClauses.push(`${key} = $${paramIndex}`);
            params.push(value);
            paramIndex++;
          }
          
          query += ` WHERE ${filterClauses.join(' AND ')}`;
        }
        
        // Add sorting
        if (options.sortBy) {
          const direction = options.sortDirection === 'desc' ? 'DESC' : 'ASC';
          query += ` ORDER BY ${options.sortBy} ${direction}`;
        } else {
          query += ' ORDER BY created_at DESC';
        }
        
        // Add pagination
        if (options.pagination) {
          const { page, limit } = options.pagination;
          const offset = (page - 1) * limit;
          
          query += ` LIMIT $${paramIndex} OFFSET $${paramIndex + 1}`;
          params.push(limit, offset);
        }
        
        const result = await client.query(query, params);
        
        return result.rows.map(row => this.mapRowToEntity(row));
      } finally {
        client.release();
      }
    } catch (error) {
      logger.error('Error finding entities', { error, options, tenantId });
      throw error;
    }
  }
  
  /**
   * Create a new entity
   * @param data Entity data
   * @param tenantId Current tenant ID for row-level security
   * @returns Created entity
   */
  async create(data: Partial<T>, tenantId?: string): Promise<T> {
    try {
      const client = await this.pool.connect();
      
      try {
        // Set tenant context if provided
        if (tenantId) {
          await client.query('SET LOCAL app.current_tenant_id TO $1', [tenantId]);
        }
        
        // Extract fields and values
        const fields = Object.keys(data);
        const values = Object.values(data);
        const placeholders = fields.map((_, i) => `$${i + 1}`).join(', ');
        
        const query = `
          INSERT INTO ${this.tableName} (${fields.join(', ')})
          VALUES (${placeholders})
          RETURNING *
        `;
        
        const result = await client.query(query, values);
        
        return this.mapRowToEntity(result.rows[0]);
      } finally {
        client.release();
      }
    } catch (error) {
      logger.error('Error creating entity', { error, data, tenantId });
      throw error;
    }
  }
  
  /**
   * Update an existing entity
   * @param id Entity ID
   * @param data Updated entity data
   * @param tenantId Current tenant ID for row-level security
   * @returns Updated entity
   */
  async update(id: string, data: Partial<T>, tenantId?: string): Promise<T> {
    try {
      const client = await this.pool.connect();
      
      try {
        // Set tenant context if provided
        if (tenantId) {
          await client.query('SET LOCAL app.current_tenant_id TO $1', [tenantId]);
        }
        
        // Extract fields and values
        const fields = Object.keys(data);
        const values = Object.values(data);
        const setClause = fields.map((field, i) => `${field} = $${i + 1}`).join(', ');
        
        const query = `
          UPDATE ${this.tableName}
          SET ${setClause}
          WHERE id = $${fields.length + 1}
          RETURNING *
        `;
        
        const result = await client.query(query, [...values, id]);
        
        if (result.rows.length === 0) {
          throw new Error(`Entity with ID ${id} not found or not accessible`);
        }
        
        return this.mapRowToEntity(result.rows[0]);
      } finally {
        client.release();
      }
    } catch (error) {
      logger.error('Error updating entity', { error, id, data, tenantId });
      throw error;
    }
  }
  
  /**
   * Delete an entity by ID
   * @param id Entity ID
   * @param tenantId Current tenant ID for row-level security
   * @returns True if deleted, false if not found
   */
  async delete(id: string, tenantId?: string): Promise<boolean> {
    try {
      const client = await this.pool.connect();
      
      try {
        // Set tenant context if provided
        if (tenantId) {
          await client.query('SET LOCAL app.current_tenant_id TO $1', [tenantId]);
        }
        
        const result = await client.query(
          `DELETE FROM ${this.tableName} WHERE id = $1 RETURNING id`,
          [id]
        );
        
        return result.rowCount !== null && result.rowCount > 0;
      } finally {
        client.release();
      }
    } catch (error) {
      logger.error('Error deleting entity', { error, id, tenantId });
      throw error;
    }
  }
  
  /**
   * Count entities with optional filtering
   * @param filters Optional filters
   * @param tenantId Current tenant ID for row-level security
   * @returns Count of matching entities
   */
  async count(filters: Record<string, any> = {}, tenantId?: string): Promise<number> {
    try {
      const client = await this.pool.connect();
      
      try {
        // Set tenant context if provided
        if (tenantId) {
          await client.query('SET LOCAL app.current_tenant_id TO $1', [tenantId]);
        }
        
        // Build query
        let query = `SELECT COUNT(*) FROM ${this.tableName}`;
        const params: any[] = [];
        let paramIndex = 1;
        
        // Add filters
        if (Object.keys(filters).length > 0) {
          const filterClauses: string[] = [];
          
          for (const [key, value] of Object.entries(filters)) {
            filterClauses.push(`${key} = $${paramIndex}`);
            params.push(value);
            paramIndex++;
          }
          
          query += ` WHERE ${filterClauses.join(' AND ')}`;
        }
        
        const result = await client.query(query, params);
        
        return parseInt(result.rows[0].count, 10);
      } finally {
        client.release();
      }
    } catch (error) {
      logger.error('Error counting entities', { error, filters, tenantId });
      throw error;
    }
  }
  
  /**
   * Execute a custom query with tenant isolation
   * @param queryText SQL query text
   * @param params Query parameters
   * @param tenantId Current tenant ID for row-level security
   * @returns Query result
   */
  async executeQuery(queryText: string, params: any[] = [], tenantId?: string): Promise<any[]> {
    try {
      const client = await this.pool.connect();
      
      try {
        // Set tenant context if provided
        if (tenantId) {
          await client.query('SET LOCAL app.current_tenant_id TO $1', [tenantId]);
        }
        
        const result = await client.query(queryText, params);
        
        return result.rows.map(row => this.mapRowToEntity(row));
      } finally {
        client.release();
      }
    } catch (error) {
      logger.error('Error executing custom query', { error, queryText, tenantId });
      throw error;
    }
  }
  
  /**
   * Execute a transaction with tenant isolation
   * @param callback Function that receives a client and executes queries
   * @param tenantId Current tenant ID for row-level security
   * @returns Result of the callback function
   */
  async transaction<R>(
    callback: (client: PoolClient) => Promise<R>,
    tenantId?: string
  ): Promise<R> {
    const client = await this.pool.connect();
    
    try {
      await client.query('BEGIN');
      
      // Set tenant context if provided
      if (tenantId) {
        await client.query('SET LOCAL app.current_tenant_id TO $1', [tenantId]);
      }
      
      const result = await callback(client);
      await client.query('COMMIT');
      
      return result;
    } catch (error) {
      await client.query('ROLLBACK');
      logger.error('Transaction error', { error, tenantId });
      throw error;
    } finally {
      client.release();
    }
  }
  
  /**
   * Map a database row to an entity object
   * @param row Database row
   * @returns Entity object
   */
  protected abstract mapRowToEntity(row: any): T;
}