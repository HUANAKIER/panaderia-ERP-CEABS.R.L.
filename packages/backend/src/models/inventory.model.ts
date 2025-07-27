import { Pool } from 'pg';
import { 
  InventoryItem, 
  CreateInventoryItemRequest, 
  UpdateInventoryItemRequest,
  UpdateStockRequest,
  StockMovement,
  LowStockAlert,
  InventorySearchParams,
  PaginatedInventoryResponse,
  InventoryCheckRequest,
  InventoryAvailabilityResult,
  ShoppingList
} from '@bakery-crm-erp/shared';
import { BaseModel } from './base.model';
import { createLogger } from '../utils/logger';

const logger = createLogger('InventoryModel');

/**
 * Inventory model for inventory management functionality
 */
export class InventoryModel extends BaseModel<InventoryItem> {
  constructor(pool: Pool) {
    super('inventory_items', pool);
  }
  
  /**
   * Create a new inventory item
   * @param data Inventory item creation data
   * @returns Created inventory item
   */
  async createInventoryItem(data: CreateInventoryItemRequest): Promise<InventoryItem> {
    try {
      const client = await this.pool.connect();
      
      try {
        // Set tenant context
        await client.query('SET LOCAL app.current_tenant_id TO $1', [data.tenantId]);
        
        // Insert inventory item
        const result = await client.query(
          `INSERT INTO inventory_items (
            tenant_id, name, description, category, current_stock, 
            minimum_threshold, unit, unit_cost, supplier, sku, 
            location, expiry_date, allergens, tags, image_url,
            last_stock_update
          ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16)
          RETURNING *`,
          [
            data.tenantId,
            data.name,
            data.description || null,
            data.category,
            data.currentStock,
            data.minimumThreshold,
            data.unit,
            data.unitCost,
            data.supplier || null,
            data.sku || null,
            data.location || null,
            data.expiryDate || null,
            JSON.stringify(data.allergens || []),
            JSON.stringify(data.tags || []),
            data.imageUrl || null,
            new Date()
          ]
        );
        
        // Record initial stock movement if stock is not zero
        if (data.currentStock > 0) {
          await client.query(
            `SELECT update_inventory_stock($1, $2, $3, $4, $5, $6)`,
            [
              result.rows[0].id,
              data.currentStock,
              'set',
              'Initial stock',
              null,
              null
            ]
          );
        }
        
        return this.mapRowToEntity(result.rows[0]);
      } finally {
        client.release();
      }
    } catch (error) {
      logger.error('Error creating inventory item', { error, name: data.name, tenantId: data.tenantId });
      throw error;
    }
  }
  
  /**
   * Update an existing inventory item
   * @param id Inventory item ID
   * @param data Updated inventory item data
   * @param tenantId Tenant ID
   * @returns Updated inventory item
   */
  async updateInventoryItem(
    id: string, 
    data: UpdateInventoryItemRequest, 
    tenantId: string
  ): Promise<InventoryItem> {
    try {
      // Get current inventory item
      const currentItem = await this.findById(id, tenantId);
      
      if (!currentItem) {
        throw new Error(`Inventory item with ID ${id} not found in tenant ${tenantId}`);
      }
      
      // Prepare update data
      const updateData: Partial<InventoryItem> = {};
      
      if (data.name !== undefined) updateData.name = data.name;
      if (data.description !== undefined) updateData.description = data.description;
      if (data.category !== undefined) updateData.category = data.category;
      if (data.minimumThreshold !== undefined) updateData.minimumThreshold = data.minimumThreshold;
      if (data.unit !== undefined) updateData.unit = data.unit;
      if (data.unitCost !== undefined) updateData.unitCost = data.unitCost;
      if (data.supplier !== undefined) updateData.supplier = data.supplier;
      if (data.sku !== undefined) updateData.sku = data.sku;
      if (data.location !== undefined) updateData.location = data.location;
      if (data.expiryDate !== undefined) updateData.expiryDate = data.expiryDate;
      if (data.allergens !== undefined) updateData.allergens = data.allergens;
      if (data.tags !== undefined) updateData.tags = data.tags;
      if (data.imageUrl !== undefined) updateData.imageUrl = data.imageUrl;
      
      // Update inventory item
      return await this.update(id, updateData, tenantId);
    } catch (error) {
      logger.error('Error updating inventory item', { error, id, tenantId });
      throw error;
    }
  }
  
  /**
   * Update inventory stock
   * @param id Inventory item ID
   * @param data Stock update data
   * @param tenantId Tenant ID
   * @param userId User ID (optional)
   * @returns Updated inventory item
   */
  async updateStock(
    id: string, 
    data: UpdateStockRequest, 
    tenantId: string,
    userId?: string
  ): Promise<InventoryItem> {
    try {
      const client = await this.pool.connect();
      
      try {
        // Set tenant context
        await client.query('SET LOCAL app.current_tenant_id TO $1', [tenantId]);
        
        // Update stock using the database function
        await client.query(
          `SELECT update_inventory_stock($1, $2, $3, $4, $5, $6)`,
          [
            id,
            data.quantity,
            data.operation,
            data.reason || null,
            data.reference || null,
            userId || null
          ]
        );
        
        // Get updated inventory item
        const result = await client.query(
          `SELECT * FROM inventory_items WHERE id = $1`,
          [id]
        );
        
        if (result.rows.length === 0) {
          throw new Error(`Inventory item with ID ${id} not found in tenant ${tenantId}`);
        }
        
        return this.mapRowToEntity(result.rows[0]);
      } finally {
        client.release();
      }
    } catch (error) {
      logger.error('Error updating inventory stock', { error, id, tenantId, data });
      throw error;
    }
  }
  
  /**
   * Get stock movement history for an inventory item
   * @param inventoryItemId Inventory item ID
   * @param tenantId Tenant ID
   * @param limit Maximum number of records to return
   * @param offset Offset for pagination
   * @returns Array of stock movements
   */
  async getStockMovements(
    inventoryItemId: string, 
    tenantId: string,
    limit: number = 20,
    offset: number = 0
  ): Promise<StockMovement[]> {
    try {
      const client = await this.pool.connect();
      
      try {
        // Set tenant context
        await client.query('SET LOCAL app.current_tenant_id TO $1', [tenantId]);
        
        // Get stock movements
        const result = await client.query(
          `SELECT 
            sm.id, 
            sm.tenant_id,
            sm.inventory_item_id,
            sm.quantity,
            sm.operation,
            sm.previous_stock,
            sm.new_stock,
            sm.reason,
            sm.reference,
            sm.user_id,
            sm.created_at,
            u.email as user_email
          FROM 
            stock_movements sm
          LEFT JOIN
            users u ON sm.user_id = u.id
          WHERE 
            sm.inventory_item_id = $1
          ORDER BY 
            sm.created_at DESC
          LIMIT $2 OFFSET $3`,
          [inventoryItemId, limit, offset]
        );
        
        return result.rows.map(row => ({
          id: row.id,
          tenantId: row.tenant_id,
          inventoryItemId: row.inventory_item_id,
          quantity: parseFloat(row.quantity),
          operation: row.operation,
          previousStock: parseFloat(row.previous_stock),
          newStock: parseFloat(row.new_stock),
          reason: row.reason,
          reference: row.reference,
          userId: row.user_id,
          userEmail: row.user_email,
          createdAt: row.created_at
        }));
      } finally {
        client.release();
      }
    } catch (error) {
      logger.error('Error getting stock movements', { error, inventoryItemId, tenantId });
      throw error;
    }
  }
  
  /**
   * Get low stock alerts
   * @param tenantId Tenant ID
   * @returns Array of low stock alerts
   */
  async getLowStockAlerts(tenantId: string): Promise<LowStockAlert[]> {
    try {
      const client = await this.pool.connect();
      
      try {
        // Set tenant context
        await client.query('SET LOCAL app.current_tenant_id TO $1', [tenantId]);
        
        // Get low stock alerts using the database function
        const result = await client.query(
          `SELECT * FROM get_low_stock_alerts($1)`,
          [tenantId]
        );
        
        return result.rows.map(row => ({
          inventoryItemId: row.inventory_item_id,
          name: row.name,
          currentStock: parseFloat(row.current_stock),
          minimumThreshold: parseFloat(row.minimum_threshold),
          unit: row.unit,
          deficitAmount: parseFloat(row.deficit_amount),
          category: row.category,
          supplier: row.supplier
        }));
      } finally {
        client.release();
      }
    } catch (error) {
      logger.error('Error getting low stock alerts', { error, tenantId });
      throw error;
    }
  }
  
  /**
   * Check inventory availability
   * @param data Inventory check request
   * @param tenantId Tenant ID
   * @returns Inventory availability result
   */
  async checkAvailability(
    data: InventoryCheckRequest, 
    tenantId: string
  ): Promise<InventoryAvailabilityResult> {
    try {
      const client = await this.pool.connect();
      
      try {
        // Set tenant context
        await client.query('SET LOCAL app.current_tenant_id TO $1', [tenantId]);
        
        // Check availability using the database function
        const result = await client.query(
          `SELECT check_inventory_availability($1, $2) as result`,
          [tenantId, JSON.stringify(data.items)]
        );
        
        return result.rows[0].result;
      } finally {
        client.release();
      }
    } catch (error) {
      logger.error('Error checking inventory availability', { error, tenantId });
      throw error;
    }
  }
  
  /**
   * Generate shopping list
   * @param tenantId Tenant ID
   * @param includeUpcomingOrders Whether to include upcoming orders in calculations
   * @returns Shopping list
   */
  async generateShoppingList(
    tenantId: string,
    includeUpcomingOrders: boolean = true
  ): Promise<ShoppingList> {
    try {
      const client = await this.pool.connect();
      
      try {
        // Set tenant context
        await client.query('SET LOCAL app.current_tenant_id TO $1', [tenantId]);
        
        // Generate shopping list using the database function
        const result = await client.query(
          `SELECT generate_shopping_list($1, $2) as result`,
          [tenantId, includeUpcomingOrders]
        );
        
        return result.rows[0].result;
      } finally {
        client.release();
      }
    } catch (error) {
      logger.error('Error generating shopping list', { error, tenantId });
      throw error;
    }
  }
  
  /**
   * Search for inventory items with advanced filtering and pagination
   * @param params Search parameters
   * @param tenantId Tenant ID
   * @returns Paginated inventory results
   */
  async searchInventory(
    params: InventorySearchParams,
    tenantId: string
  ): Promise<PaginatedInventoryResponse> {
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
          whereConditions.push(`name ILIKE $${paramIndex}`);
          queryParams.push(`%${params.name}%`);
          paramIndex++;
        }
        
        if (params.category) {
          whereConditions.push(`category = $${paramIndex}`);
          queryParams.push(params.category);
          paramIndex++;
        }
        
        if (params.supplier) {
          whereConditions.push(`supplier ILIKE $${paramIndex}`);
          queryParams.push(`%${params.supplier}%`);
          paramIndex++;
        }
        
        if (params.lowStock) {
          whereConditions.push(`current_stock < minimum_threshold`);
        }
        
        if (params.tags && params.tags.length > 0) {
          const tagConditions = params.tags.map(tag => {
            queryParams.push(JSON.stringify(tag));
            return `tags @> $${paramIndex++}::jsonb`;
          });
          whereConditions.push(`(${tagConditions.join(' OR ')})`);
        }
        
        // Build the WHERE clause
        const whereClause = whereConditions.length > 0 
          ? `WHERE ${whereConditions.join(' AND ')}` 
          : '';
        
        // Add sorting
        const sortField = params.sortBy || 'name';
        const sortDirection = params.sortDirection === 'desc' ? 'DESC' : 'ASC';
        
        // Get total count
        const countQuery = `
          SELECT COUNT(*) 
          FROM inventory_items 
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
          FROM inventory_items 
          ${whereClause}
          ORDER BY ${sortField} ${sortDirection}
          LIMIT ${limit} OFFSET ${offset}
        `;
        
        const dataResult = await client.query(dataQuery, queryParams);
        const items = dataResult.rows.map(row => this.mapRowToEntity(row));
        
        return {
          data: items,
          total,
          page,
          limit,
          totalPages: Math.ceil(total / limit)
        };
      } finally {
        client.release();
      }
    } catch (error) {
      logger.error('Error searching inventory', { error, params, tenantId });
      throw error;
    }
  }
  
  /**
   * Map a database row to an InventoryItem entity
   * @param row Database row
   * @returns InventoryItem entity
   */
  protected mapRowToEntity(row: any): InventoryItem {
    return {
      id: row.id,
      tenantId: row.tenant_id,
      name: row.name,
      description: row.description,
      category: row.category,
      currentStock: parseFloat(row.current_stock),
      minimumThreshold: parseFloat(row.minimum_threshold),
      unit: row.unit,
      unitCost: parseFloat(row.unit_cost),
      supplier: row.supplier,
      sku: row.sku,
      location: row.location,
      expiryDate: row.expiry_date,
      allergens: Array.isArray(row.allergens) ? row.allergens : JSON.parse(row.allergens),
      tags: Array.isArray(row.tags) ? row.tags : JSON.parse(row.tags),
      imageUrl: row.image_url,
      lastStockUpdate: row.last_stock_update,
      createdAt: row.created_at,
      updatedAt: row.updated_at
    };
  }

  /**
   * Get low stock alerts
   * @param tenantId Tenant ID
   * @returns Array of low stock alerts
   */
  async getLowStockAlerts(tenantId: string): Promise<LowStockAlert[]> {
    const client = await this.pool.connect();
    
    try {
      await client.query('SET LOCAL app.current_tenant_id TO $1', [tenantId]);
      
      const result = await client.query(
        `SELECT 
          id as inventory_item_id,
          name,
          current_stock,
          minimum_threshold,
          unit,
          category,
          supplier,
          (minimum_threshold - current_stock) as deficit_amount
        FROM inventory_items 
        WHERE current_stock <= minimum_threshold
        ORDER BY (minimum_threshold - current_stock) DESC`,
        []
      );

      return result.rows.map(row => ({
        inventoryItemId: row.inventory_item_id,
        name: row.name,
        currentStock: parseFloat(row.current_stock),
        minimumThreshold: parseFloat(row.minimum_threshold),
        unit: row.unit,
        deficitAmount: parseFloat(row.deficit_amount),
        category: row.category,
        supplier: row.supplier
      }));
    } finally {
      client.release();
    }
  }

  /**
   * Get low stock items (inventory items that are below minimum threshold)
   * @param tenantId Tenant ID
   * @returns Array of inventory items that are low in stock
   */
  async getLowStockItems(tenantId: string): Promise<InventoryItem[]> {
    const client = await this.pool.connect();
    
    try {
      await client.query('SET LOCAL app.current_tenant_id TO $1', [tenantId]);
      
      const result = await client.query(
        `SELECT * FROM inventory_items 
        WHERE current_stock <= minimum_threshold
        ORDER BY (minimum_threshold - current_stock) DESC`,
        []
      );

      return result.rows.map(row => this.mapRowToEntity(row));
    } finally {
      client.release();
    }
  }
}