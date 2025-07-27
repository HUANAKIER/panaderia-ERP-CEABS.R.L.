import { Pool } from 'pg';
import { 
  Order, 
  OrderItem, 
  CreateOrderRequest, 
  UpdateOrderRequest,
  OrderStatus,
  PaymentStatus,
  OrderSearchParams,
  PaginatedResponse,
  OrderStatusHistory,
  OrderStatusUpdateRequest,
  UpdateOrderItemsRequest,
  OrderInventoryCheck,
  OrderInventoryCheckResult
} from '@bakery-crm-erp/shared';
import { BaseModel } from './base.model';
import { createLogger } from '../utils/logger';

const logger = createLogger('OrderModel');

/**
 * Order model for order management functionality
 */
export class OrderModel extends BaseModel<Order> {
  constructor(pool: Pool) {
    super('orders', pool);
  }
  
  /**
   * Create a new order with items
   * @param data Order creation data
   * @returns Created order
   */
  async createOrder(data: CreateOrderRequest): Promise<Order> {
    try {
      return await this.transaction(async (client) => {
        // Calculate total amount
        const totalAmount = data.items.reduce(
          (sum, item) => sum + (item.quantity * item.unitPrice), 
          0
        );
        
        // Determine if this is a custom order
        const isCustomOrder = data.items.some(item => item.isCustom);
        
        // Insert order
        const orderResult = await client.query(
          `INSERT INTO orders (
            tenant_id, customer_id, status, total_amount, 
            delivery_date, special_instructions, payment_status, 
            payment_details, is_custom_order
          ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
          RETURNING *`,
          [
            data.tenantId,
            data.customerId,
            OrderStatus.PENDING,
            totalAmount,
            data.deliveryDate,
            data.specialInstructions || null,
            data.paymentStatus || PaymentStatus.PENDING,
            data.paymentDetails ? JSON.stringify(data.paymentDetails) : null,
            isCustomOrder
          ]
        );
        
        const orderId = orderResult.rows[0].id;
        
        // Insert order items
        const items: OrderItem[] = [];
        
        for (const item of data.items) {
          const itemTotalPrice = item.quantity * item.unitPrice;
          
          const itemResult = await client.query(
            `INSERT INTO order_items (
              order_id, recipe_id, name, quantity, 
              unit_price, total_price, notes, is_custom, 
              custom_specifications
            ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
            RETURNING *`,
            [
              orderId,
              item.recipeId || null,
              item.name,
              item.quantity,
              item.unitPrice,
              itemTotalPrice,
              item.notes || null,
              item.isCustom,
              item.customSpecifications || null
            ]
          );
          
          items.push({
            id: itemResult.rows[0].id,
            orderId,
            recipeId: itemResult.rows[0].recipe_id,
            name: itemResult.rows[0].name,
            quantity: parseFloat(itemResult.rows[0].quantity),
            unitPrice: parseFloat(itemResult.rows[0].unit_price),
            totalPrice: parseFloat(itemResult.rows[0].total_price),
            notes: itemResult.rows[0].notes,
            isCustom: itemResult.rows[0].is_custom,
            customSpecifications: itemResult.rows[0].custom_specifications
          });
        }
        
        // Add initial status history entry
        await client.query(
          `INSERT INTO order_status_history (
            order_id, status, notes
          ) VALUES ($1, $2, $3)`,
          [
            orderId,
            OrderStatus.PENDING,
            'Order created'
          ]
        );
        
        // Get customer name for the order
        const customerResult = await client.query(
          `SELECT personal_info->>'firstName' as first_name, 
                  personal_info->>'lastName' as last_name
           FROM customers
           WHERE id = $1`,
          [data.customerId]
        );
        
        let customerName = null;
        if (customerResult.rows.length > 0) {
          const { first_name, last_name } = customerResult.rows[0];
          customerName = `${first_name} ${last_name}`.trim();
        }
        
        // Construct the complete order
        const order: Order = {
          id: orderId,
          tenantId: data.tenantId,
          customerId: data.customerId,
          customerName,
          status: OrderStatus.PENDING,
          items,
          totalAmount,
          deliveryDate: data.deliveryDate,
          specialInstructions: data.specialInstructions,
          paymentStatus: data.paymentStatus || PaymentStatus.PENDING,
          paymentDetails: data.paymentDetails,
          isCustomOrder,
          createdAt: orderResult.rows[0].created_at,
          updatedAt: orderResult.rows[0].updated_at
        };
        
        return order;
      }, data.tenantId);
    } catch (error) {
      logger.error('Error creating order', { 
        error, 
        customerId: data.customerId, 
        tenantId: data.tenantId 
      });
      throw error;
    }
  }
  
  /**
   * Update an existing order
   * @param id Order ID
   * @param data Updated order data
   * @param tenantId Tenant ID
   * @returns Updated order
   */
  async updateOrder(
    id: string, 
    data: UpdateOrderRequest, 
    tenantId: string
  ): Promise<Order> {
    try {
      // Get current order
      const currentOrder = await this.getOrderWithItems(id, tenantId);
      
      if (!currentOrder) {
        throw new Error(`Order with ID ${id} not found in tenant ${tenantId}`);
      }
      
      // Prepare update data
      const updateData: Partial<Order> = {};
      
      if (data.status !== undefined) updateData.status = data.status;
      if (data.deliveryDate !== undefined) updateData.deliveryDate = data.deliveryDate;
      if (data.specialInstructions !== undefined) updateData.specialInstructions = data.specialInstructions;
      if (data.paymentStatus !== undefined) updateData.paymentStatus = data.paymentStatus;
      if (data.paymentDetails !== undefined) updateData.paymentDetails = data.paymentDetails;
      
      return await this.transaction(async (client) => {
        // Update order
        const updateFields: string[] = [];
        const updateValues: any[] = [];
        let paramIndex = 1;
        
        if (data.status !== undefined) {
          updateFields.push(`status = $${paramIndex}`);
          updateValues.push(data.status);
          paramIndex++;
        }
        
        if (data.deliveryDate !== undefined) {
          updateFields.push(`delivery_date = $${paramIndex}`);
          updateValues.push(data.deliveryDate);
          paramIndex++;
        }
        
        if (data.specialInstructions !== undefined) {
          updateFields.push(`special_instructions = $${paramIndex}`);
          updateValues.push(data.specialInstructions || null);
          paramIndex++;
        }
        
        if (data.paymentStatus !== undefined) {
          updateFields.push(`payment_status = $${paramIndex}`);
          updateValues.push(data.paymentStatus);
          paramIndex++;
        }
        
        if (data.paymentDetails !== undefined) {
          updateFields.push(`payment_details = $${paramIndex}`);
          updateValues.push(data.paymentDetails ? JSON.stringify(data.paymentDetails) : null);
          paramIndex++;
        }
        
        if (updateFields.length === 0) {
          // No updates to make
          return currentOrder;
        }
        
        // Add order ID and tenant ID to values
        updateValues.push(id);
        
        const result = await client.query(
          `UPDATE orders 
           SET ${updateFields.join(', ')} 
           WHERE id = $${paramIndex}
           RETURNING *`,
          updateValues
        );
        
        // If status was updated, add to status history
        if (data.status !== undefined && data.status !== currentOrder.status) {
          await client.query(
            `INSERT INTO order_status_history (
              order_id, status, notes
            ) VALUES ($1, $2, $3)`,
            [
              id,
              data.status,
              `Status updated from ${currentOrder.status} to ${data.status}`
            ]
          );
        }
        
        // Get updated order with items
        return await this.getOrderWithItems(id, tenantId);
      }, tenantId);
    } catch (error) {
      logger.error('Error updating order', { error, id, tenantId });
      throw error;
    }
  }
  
  /**
   * Update order status
   * @param id Order ID
   * @param data Status update data
   * @param tenantId Tenant ID
   * @param userId User ID (optional)
   * @returns Updated order
   */
  async updateOrderStatus(
    id: string, 
    data: OrderStatusUpdateRequest, 
    tenantId: string,
    userId?: string
  ): Promise<Order> {
    try {
      // Get current order
      const currentOrder = await this.getOrderWithItems(id, tenantId);
      
      if (!currentOrder) {
        throw new Error(`Order with ID ${id} not found in tenant ${tenantId}`);
      }
      
      return await this.transaction(async (client) => {
        // Update order status
        const result = await client.query(
          `UPDATE orders 
           SET status = $1 
           WHERE id = $2 AND tenant_id = $3
           RETURNING *`,
          [data.status, id, tenantId]
        );
        
        if (result.rows.length === 0) {
          throw new Error(`Order with ID ${id} not found in tenant ${tenantId}`);
        }
        
        // Add to status history
        await client.query(
          `INSERT INTO order_status_history (
            order_id, status, notes, user_id
          ) VALUES ($1, $2, $3, $4)`,
          [
            id,
            data.status,
            data.notes || `Status updated from ${currentOrder.status} to ${data.status}`,
            userId || null
          ]
        );
        
        // Get updated order with items
        return await this.getOrderWithItems(id, tenantId);
      }, tenantId);
    } catch (error) {
      logger.error('Error updating order status', { error, id, tenantId, status: data.status });
      throw error;
    }
  }
  
  /**
   * Update order items
   * @param id Order ID
   * @param data Updated items data
   * @param tenantId Tenant ID
   * @returns Updated order
   */
  async updateOrderItems(
    id: string, 
    data: UpdateOrderItemsRequest, 
    tenantId: string
  ): Promise<Order> {
    try {
      // Get current order
      const currentOrder = await this.getOrderWithItems(id, tenantId);
      
      if (!currentOrder) {
        throw new Error(`Order with ID ${id} not found in tenant ${tenantId}`);
      }
      
      // Only allow updating items if order is in PENDING status
      if (currentOrder.status !== OrderStatus.PENDING) {
        throw new Error(`Cannot update items for order in ${currentOrder.status} status`);
      }
      
      return await this.transaction(async (client) => {
        // Delete existing items
        await client.query(
          'DELETE FROM order_items WHERE order_id = $1',
          [id]
        );
        
        // Calculate total amount
        const totalAmount = data.items.reduce(
          (sum, item) => sum + (item.quantity * item.unitPrice), 
          0
        );
        
        // Determine if this is a custom order
        const isCustomOrder = data.items.some(item => item.isCustom);
        
        // Update order total and custom flag
        await client.query(
          `UPDATE orders 
           SET total_amount = $1, is_custom_order = $2 
           WHERE id = $3`,
          [totalAmount, isCustomOrder, id]
        );
        
        // Insert new items
        const items: OrderItem[] = [];
        
        for (const item of data.items) {
          const itemTotalPrice = item.quantity * item.unitPrice;
          
          const itemResult = await client.query(
            `INSERT INTO order_items (
              order_id, recipe_id, name, quantity, 
              unit_price, total_price, notes, is_custom, 
              custom_specifications
            ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
            RETURNING *`,
            [
              id,
              item.recipeId || null,
              item.name,
              item.quantity,
              item.unitPrice,
              itemTotalPrice,
              item.notes || null,
              item.isCustom,
              item.customSpecifications || null
            ]
          );
          
          items.push({
            id: itemResult.rows[0].id,
            orderId: id,
            recipeId: itemResult.rows[0].recipe_id,
            name: itemResult.rows[0].name,
            quantity: parseFloat(itemResult.rows[0].quantity),
            unitPrice: parseFloat(itemResult.rows[0].unit_price),
            totalPrice: parseFloat(itemResult.rows[0].total_price),
            notes: itemResult.rows[0].notes,
            isCustom: itemResult.rows[0].is_custom,
            customSpecifications: itemResult.rows[0].custom_specifications
          });
        }
        
        // Get updated order
        const updatedOrder = await this.getOrderWithItems(id, tenantId);
        return updatedOrder;
      }, tenantId);
    } catch (error) {
      logger.error('Error updating order items', { error, id, tenantId });
      throw error;
    }
  }
  
  /**
   * Get order items
   * @param orderId Order ID
   * @param tenantId Tenant ID
   * @returns Array of order items
   */
  async getOrderItems(orderId: string, tenantId: string): Promise<OrderItem[]> {
    try {
      const client = await this.pool.connect();
      
      try {
        // Set tenant context
        await client.query('SET LOCAL app.current_tenant_id TO $1', [tenantId]);
        
        // Verify order exists and belongs to tenant
        const orderCheck = await client.query(
          'SELECT id FROM orders WHERE id = $1',
          [orderId]
        );
        
        if (orderCheck.rows.length === 0) {
          throw new Error(`Order with ID ${orderId} not found in tenant ${tenantId}`);
        }
        
        // Get order items
        const result = await client.query(
          `SELECT * FROM order_items WHERE order_id = $1`,
          [orderId]
        );
        
        return result.rows.map(row => ({
          id: row.id,
          orderId: row.order_id,
          recipeId: row.recipe_id,
          name: row.name,
          quantity: parseFloat(row.quantity),
          unitPrice: parseFloat(row.unit_price),
          totalPrice: parseFloat(row.total_price),
          notes: row.notes,
          isCustom: row.is_custom,
          customSpecifications: row.custom_specifications
        }));
      } finally {
        client.release();
      }
    } catch (error) {
      logger.error('Error getting order items', { error, orderId, tenantId });
      throw error;
    }
  }
  
  /**
   * Get order with items
   * @param id Order ID
   * @param tenantId Tenant ID
   * @returns Order with items or null if not found
   */
  async getOrderWithItems(id: string, tenantId: string): Promise<Order | null> {
    try {
      // Get order
      const client = await this.pool.connect();
      
      try {
        // Set tenant context
        await client.query('SET LOCAL app.current_tenant_id TO $1', [tenantId]);
        
        const orderResult = await client.query(
          `SELECT o.*, 
                  c.personal_info->>'firstName' as customer_first_name, 
                  c.personal_info->>'lastName' as customer_last_name
           FROM orders o
           LEFT JOIN customers c ON o.customer_id = c.id
           WHERE o.id = $1`,
          [id]
        );
        
        if (orderResult.rows.length === 0) {
          return null;
        }
        
        const orderRow = orderResult.rows[0];
        
        // Get order items
        const itemsResult = await client.query(
          `SELECT * FROM order_items WHERE order_id = $1`,
          [id]
        );
        
        const items = itemsResult.rows.map(row => ({
          id: row.id,
          orderId: row.order_id,
          recipeId: row.recipe_id,
          name: row.name,
          quantity: parseFloat(row.quantity),
          unitPrice: parseFloat(row.unit_price),
          totalPrice: parseFloat(row.total_price),
          notes: row.notes,
          isCustom: row.is_custom,
          customSpecifications: row.custom_specifications
        }));
        
        // Construct customer name
        let customerName = null;
        if (orderRow.customer_first_name || orderRow.customer_last_name) {
          customerName = `${orderRow.customer_first_name || ''} ${orderRow.customer_last_name || ''}`.trim();
        }
        
        // Construct the order
        const order: Order = {
          id: orderRow.id,
          tenantId: orderRow.tenant_id,
          customerId: orderRow.customer_id,
          customerName,
          status: orderRow.status,
          items,
          totalAmount: parseFloat(orderRow.total_amount),
          deliveryDate: orderRow.delivery_date,
          specialInstructions: orderRow.special_instructions,
          paymentStatus: orderRow.payment_status,
          paymentDetails: orderRow.payment_details,
          isCustomOrder: orderRow.is_custom_order,
          createdAt: orderRow.created_at,
          updatedAt: orderRow.updated_at
        };
        
        return order;
      } finally {
        client.release();
      }
    } catch (error) {
      logger.error('Error getting order with items', { error, id, tenantId });
      throw error;
    }
  }
  
  /**
   * Get order status history
   * @param orderId Order ID
   * @param tenantId Tenant ID
   * @returns Array of status history entries
   */
  async getOrderStatusHistory(orderId: string, tenantId: string): Promise<OrderStatusHistory[]> {
    try {
      const client = await this.pool.connect();
      
      try {
        // Set tenant context
        await client.query('SET LOCAL app.current_tenant_id TO $1', [tenantId]);
        
        // Verify order exists and belongs to tenant
        const orderCheck = await client.query(
          'SELECT id FROM orders WHERE id = $1',
          [orderId]
        );
        
        if (orderCheck.rows.length === 0) {
          throw new Error(`Order with ID ${orderId} not found in tenant ${tenantId}`);
        }
        
        // Get status history
        const result = await client.query(
          `SELECT 
            h.id, 
            h.order_id, 
            h.status, 
            h.timestamp, 
            h.notes, 
            h.user_id,
            u.email as user_email
          FROM 
            order_status_history h
          LEFT JOIN
            users u ON h.user_id = u.id
          WHERE 
            h.order_id = $1
          ORDER BY 
            h.timestamp DESC`,
          [orderId]
        );
        
        return result.rows.map(row => ({
          id: row.id,
          orderId: row.order_id,
          status: row.status,
          timestamp: row.timestamp,
          notes: row.notes,
          userId: row.user_id,
          userEmail: row.user_email
        }));
      } finally {
        client.release();
      }
    } catch (error) {
      logger.error('Error getting order status history', { error, orderId, tenantId });
      throw error;
    }
  }
  
  /**
   * Search for orders with advanced filtering and pagination
   * @param params Search parameters
   * @param tenantId Tenant ID
   * @returns Paginated order results
   */
  async searchOrders(
    params: OrderSearchParams,
    tenantId: string
  ): Promise<PaginatedResponse<Order>> {
    try {
      const client = await this.pool.connect();
      
      try {
        // Set tenant context
        await client.query('SET LOCAL app.current_tenant_id TO $1', [tenantId]);
        
        // Build query
        let queryParams: any[] = [tenantId];
        let paramIndex = 2;
        let whereConditions: string[] = ['o.tenant_id = $1'];
        
        // Add text search if query is provided
        if (params.query && params.query.trim()) {
          whereConditions.push(
            `(o.id::text ILIKE ${paramIndex} OR 
              c.personal_info->>'firstName' ILIKE ${paramIndex} OR 
              c.personal_info->>'lastName' ILIKE ${paramIndex} OR
              c.personal_info->>'email' ILIKE ${paramIndex})`
          );
          queryParams.push(`%${params.query.trim()}%`);
          paramIndex++;
        }
        
        // Add specific filters
        if (params.customerId) {
          whereConditions.push(`o.customer_id = ${paramIndex}`);
          queryParams.push(params.customerId);
          paramIndex++;
        }
        
        if (params.status) {
          whereConditions.push(`o.status = ${paramIndex}`);
          queryParams.push(params.status);
          paramIndex++;
        }
        
        if (params.dateRange) {
          whereConditions.push(`o.delivery_date BETWEEN ${paramIndex} AND ${paramIndex + 1}`);
          queryParams.push(params.dateRange.start, params.dateRange.end);
          paramIndex += 2;
        }
        
        if (params.minAmount !== undefined) {
          whereConditions.push(`o.total_amount >= ${paramIndex}`);
          queryParams.push(params.minAmount);
          paramIndex++;
        }
        
        if (params.maxAmount !== undefined) {
          whereConditions.push(`o.total_amount <= ${paramIndex}`);
          queryParams.push(params.maxAmount);
          paramIndex++;
        }
        
        if (params.isCustomOrder !== undefined) {
          whereConditions.push(`o.is_custom_order = ${paramIndex}`);
          queryParams.push(params.isCustomOrder);
          paramIndex++;
        }
        
        if (params.paymentStatus) {
          whereConditions.push(`o.payment_status = ${paramIndex}`);
          queryParams.push(params.paymentStatus);
          paramIndex++;
        }
        
        // Build the WHERE clause
        const whereClause = whereConditions.length > 0 
          ? `WHERE ${whereConditions.join(' AND ')}` 
          : '';
        
        // Add sorting
        const sortField = params.sortBy || 'o.created_at';
        const sortDirection = params.sortDirection === 'asc' ? 'ASC' : 'DESC';
        
        // Get total count
        const countQuery = `
          SELECT COUNT(*) 
          FROM orders o
          LEFT JOIN customers c ON o.customer_id = c.id
          ${whereClause}
        `;
        
        const countResult = await client.query(countQuery, queryParams);
        const total = parseInt(countResult.rows[0].count, 10);
        
        // Get paginated results
        const page = params.pagination?.page || 1;
        const limit = params.pagination?.limit || 20;
        const offset = (page - 1) * limit;
        
        const dataQuery = `
          SELECT 
            o.*,
            c.personal_info->>'firstName' as customer_first_name,
            c.personal_info->>'lastName' as customer_last_name
          FROM 
            orders o
          LEFT JOIN 
            customers c ON o.customer_id = c.id
          ${whereClause}
          ORDER BY ${sortField} ${sortDirection}
          LIMIT ${limit} OFFSET ${offset}
        `;
        
        const dataResult = await client.query(dataQuery, queryParams);
        
        // Get order items for each order
        const orders = await Promise.all(
          dataResult.rows.map(async row => {
            // Get items for this order
            const itemsResult = await client.query(
              `SELECT * FROM order_items WHERE order_id = $1`,
              [row.id]
            );
            
            const items = itemsResult.rows.map(itemRow => ({
              id: itemRow.id,
              orderId: itemRow.order_id,
              recipeId: itemRow.recipe_id,
              name: itemRow.name,
              quantity: parseFloat(itemRow.quantity),
              unitPrice: parseFloat(itemRow.unit_price),
              totalPrice: parseFloat(itemRow.total_price),
              notes: itemRow.notes,
              isCustom: itemRow.is_custom,
              customSpecifications: itemRow.custom_specifications
            }));
            
            // Construct customer name
            let customerName = null;
            if (row.customer_first_name || row.customer_last_name) {
              customerName = `${row.customer_first_name || ''} ${row.customer_last_name || ''}`.trim();
            }
            
            // Construct the order
            return {
              id: row.id,
              tenantId: row.tenant_id,
              customerId: row.customer_id,
              customerName,
              status: row.status,
              items,
              totalAmount: parseFloat(row.total_amount),
              deliveryDate: row.delivery_date,
              specialInstructions: row.special_instructions,
              paymentStatus: row.payment_status,
              paymentDetails: row.payment_details,
              isCustomOrder: row.is_custom_order,
              createdAt: row.created_at,
              updatedAt: row.updated_at
            };
          })
        );
        
        return {
          data: orders,
          total,
          page,
          limit,
          totalPages: Math.ceil(total / limit)
        };
      } finally {
        client.release();
      }
    } catch (error) {
      logger.error('Error searching orders', { error, params, tenantId });
      throw error;
    }
  }
  
  /**
   * Check inventory availability for an order
   * @param data Order inventory check data
   * @param tenantId Tenant ID
   * @returns Inventory check result
   */
  async checkInventoryAvailability(
    data: OrderInventoryCheck,
    tenantId: string
  ): Promise<OrderInventoryCheckResult> {
    try {
      const client = await this.pool.connect();
      
      try {
        // Set tenant context
        await client.query('SET LOCAL app.current_tenant_id TO $1', [tenantId]);
        
        // Get all recipe ingredients
        const recipeIds = data.items.map(item => item.recipeId);
        
        if (recipeIds.length === 0) {
          // No recipes to check
          return { available: true };
        }
        
        // Get all ingredients for these recipes
        const ingredientsResult = await client.query(
          `SELECT 
            ri.recipe_id, 
            ri.inventory_item_id, 
            ri.quantity as recipe_quantity,
            i.name,
            i.current_stock
          FROM 
            recipe_ingredients ri
          JOIN 
            inventory_items i ON ri.inventory_item_id = i.id
          WHERE 
            ri.recipe_id = ANY($1)`,
          [recipeIds]
        );
        
        // Calculate required quantities for each inventory item
        const requiredQuantities: Record<string, { 
          name: string;
          required: number;
          available: number;
        }> = {};
        
        // Group ingredients by inventory item ID
        for (const row of ingredientsResult.rows) {
          const recipeId = row.recipe_id;
          const inventoryItemId = row.inventory_item_id;
          const recipeQuantity = parseFloat(row.recipe_quantity);
          const currentStock = parseFloat(row.current_stock);
          const name = row.name;
          
          // Find the order item for this recipe
          const orderItem = data.items.find(item => item.recipeId === recipeId);
          
          if (orderItem) {
            // Calculate required quantity for this inventory item
            const requiredQuantity = recipeQuantity * orderItem.quantity;
            
            // Add to required quantities
            if (!requiredQuantities[inventoryItemId]) {
              requiredQuantities[inventoryItemId] = {
                name,
                required: 0,
                available: currentStock
              };
            }
            
            requiredQuantities[inventoryItemId].required += requiredQuantity;
          }
        }
        
        // Check if all ingredients are available
        const missingItems = Object.entries(requiredQuantities)
          .filter(([_, data]) => data.required > data.available)
          .map(([inventoryItemId, data]) => ({
            inventoryItemId,
            name: data.name,
            required: data.required,
            available: data.available,
            deficit: data.required - data.available
          }));
        
        return {
          available: missingItems.length === 0,
          missingItems: missingItems.length > 0 ? missingItems : undefined
        };
      } finally {
        client.release();
      }
    } catch (error) {
      logger.error('Error checking inventory availability for order', { 
        error, 
        orderId: data.orderId, 
        tenantId 
      });
      throw error;
    }
  }
  
  /**
   * Get orders by date range
   * @param startDate Start date
   * @param endDate End date
   * @param tenantId Tenant ID
   * @returns Array of orders within the date range
   */
  async getOrdersByDateRange(
    startDate: Date,
    endDate: Date,
    tenantId: string
  ): Promise<Order[]> {
    try {
      const client = await this.pool.connect();
      
      try {
        // Set tenant context
        await client.query('SET LOCAL app.current_tenant_id TO $1', [tenantId]);
        
        // Get orders within date range
        const result = await client.query(
          `SELECT 
            o.*,
            c.personal_info->>'firstName' as customer_first_name,
            c.personal_info->>'lastName' as customer_last_name
          FROM 
            orders o
          LEFT JOIN 
            customers c ON o.customer_id = c.id
          WHERE 
            o.delivery_date >= $1 AND o.delivery_date <= $2
          ORDER BY 
            o.delivery_date ASC, o.created_at ASC`,
          [startDate, endDate]
        );
        
        // Get order items for each order
        const orders = await Promise.all(
          result.rows.map(async row => {
            // Get items for this order
            const itemsResult = await client.query(
              `SELECT * FROM order_items WHERE order_id = $1`,
              [row.id]
            );
            
            const items = itemsResult.rows.map(itemRow => ({
              id: itemRow.id,
              orderId: itemRow.order_id,
              recipeId: itemRow.recipe_id,
              name: itemRow.name,
              quantity: parseFloat(itemRow.quantity),
              unitPrice: parseFloat(itemRow.unit_price),
              totalPrice: parseFloat(itemRow.total_price),
              notes: itemRow.notes,
              isCustom: itemRow.is_custom,
              customSpecifications: itemRow.custom_specifications
            }));
            
            // Construct customer name
            let customerName = null;
            if (row.customer_first_name || row.customer_last_name) {
              customerName = `${row.customer_first_name || ''} ${row.customer_last_name || ''}`.trim();
            }

            // Add customer and orderNumber properties for backward compatibility
            const order: any = {
              id: row.id,
              tenantId: row.tenant_id,
              customerId: row.customer_id,
              customerName,
              status: row.status,
              items,
              totalAmount: parseFloat(row.total_amount),
              deliveryDate: row.delivery_date,
              specialInstructions: row.special_instructions,
              paymentStatus: row.payment_status,
              paymentDetails: row.payment_details,
              isCustomOrder: row.is_custom_order,
              createdAt: row.created_at,
              updatedAt: row.updated_at
            };

            // Add backward compatibility properties
            order.customer = {
              id: row.customer_id,
              name: customerName,
              email: row.customer_email // This would need to be added to the query if needed
            };
            order.orderNumber = `ORD-${row.id.slice(-8).toUpperCase()}`;
            order.deliveryAddress = row.delivery_address;

            return order;
          })
        );
        
        return orders;
      } finally {
        client.release();
      }
    } catch (error) {
      logger.error('Error getting orders by date range', { 
        error, 
        startDate: startDate.toISOString(),
        endDate: endDate.toISOString(),
        tenantId 
      });
      throw error;
    }
  }

  /**
   * Map a database row to an Order entity
   * @param row Database row
   * @returns Order entity
   */
  protected mapRowToEntity(row: any): Order {
    return {
      id: row.id,
      tenantId: row.tenant_id,
      customerId: row.customer_id,
      customerName: row.customer_name,
      status: row.status,
      items: [], // Populated separately
      totalAmount: parseFloat(row.total_amount),
      deliveryDate: row.delivery_date,
      specialInstructions: row.special_instructions,
      paymentStatus: row.payment_status,
      paymentDetails: row.payment_details,
      isCustomOrder: row.is_custom_order,
      createdAt: row.created_at,
      updatedAt: row.updated_at
    };
  }
}