import { Pool } from 'pg';
import { 
  ProductionSchedule,
  ProductionCapacity,
  ProductionIngredient,
  ProductionConflict,
  CreateProductionScheduleRequest,
  UpdateProductionScheduleRequest,
  ProductionScheduleSearchParams,
  ProductionCapacityCheckRequest,
  ProductionCapacityCheckResult,
  AllocateIngredientsRequest,
  AllocateIngredientsResult,
  ProductionDashboard,
  ProductionStatus,
  ProductionPriority,
  ConflictType,
  CapacityUnit,
  PaginatedResponse,
  CapacityConflict,
  IngredientShortage
} from '@bakery-crm-erp/shared';
import { BaseModel } from './base.model';
import { createLogger } from '../utils/logger';

const logger = createLogger('ProductionModel');

/**
 * Production model for production planning and scheduling functionality
 */
export class ProductionModel extends BaseModel<ProductionSchedule> {
  constructor(pool: Pool) {
    super('production_schedules', pool);
  }
  
  /**
   * Create a new production schedule
   * @param data Production schedule creation data
   * @returns Created production schedule
   */
  async createProductionSchedule(data: CreateProductionScheduleRequest): Promise<ProductionSchedule> {
    try {
      return await this.transaction(async (client) => {
        // Get recipe details
        const recipeResult = await client.query(
          `SELECT name, prep_time_minutes FROM recipes WHERE id = $1 AND tenant_id = $2`,
          [data.recipeId, data.tenantId]
        );
        
        if (recipeResult.rows.length === 0) {
          throw new Error(`Recipe with ID ${data.recipeId} not found`);
        }
        
        const recipe = recipeResult.rows[0];
        const estimatedDuration = recipe.prep_time_minutes * data.quantity;
        
        // Get customer name from order
        const orderResult = await client.query(
          `SELECT c.personal_info->>'firstName' as first_name, 
                  c.personal_info->>'lastName' as last_name
           FROM orders o
           JOIN customers c ON o.customer_id = c.id
           WHERE o.id = $1 AND o.tenant_id = $2`,
          [data.orderId, data.tenantId]
        );
        
        let customerName: string | undefined = undefined;
        if (orderResult.rows.length > 0) {
          const { first_name, last_name } = orderResult.rows[0];
          const fullName = `${first_name || ''} ${last_name || ''}`.trim();
          customerName = fullName || undefined;
        }
        
        // Calculate schedule times if not provided
        let scheduledStartTime = data.preferredStartTime || new Date();
        let scheduledEndTime = new Date(scheduledStartTime.getTime() + estimatedDuration * 60000);
        
        // Get assigned user name if provided
        let assignedUserName = null;
        if (data.assignedUserId) {
          const userResult = await client.query(
            `SELECT email FROM users WHERE id = $1 AND tenant_id = $2`,
            [data.assignedUserId, data.tenantId]
          );
          
          if (userResult.rows.length > 0) {
            assignedUserName = userResult.rows[0].email;
          }
        }
        
        // Insert production schedule
        const scheduleResult = await client.query(
          `INSERT INTO production_schedules (
            tenant_id, order_id, recipe_id, recipe_name, quantity,
            status, priority, scheduled_start_time, scheduled_end_time,
            estimated_duration, assigned_user_id, assigned_user_name,
            notes, delivery_date, customer_name
          ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)
          RETURNING *`,
          [
            data.tenantId,
            data.orderId,
            data.recipeId,
            recipe.name,
            data.quantity,
            ProductionStatus.PLANNED,
            data.priority || ProductionPriority.NORMAL,
            scheduledStartTime,
            scheduledEndTime,
            estimatedDuration,
            data.assignedUserId || null,
            assignedUserName,
            data.notes || null,
            data.deliveryDate,
            customerName
          ]
        );
        
        const scheduleId = scheduleResult.rows[0].id;
        
        // Get recipe ingredients and create ingredient allocations
        const ingredientsResult = await client.query(
          `SELECT ri.inventory_item_id, ri.quantity, ri.unit, i.name
           FROM recipe_ingredients ri
           JOIN inventory_items i ON ri.inventory_item_id = i.id
           WHERE ri.recipe_id = $1`,
          [data.recipeId]
        );
        
        const ingredients: ProductionIngredient[] = [];
        
        for (const ingredient of ingredientsResult.rows) {
          const requiredQuantity = parseFloat(ingredient.quantity) * data.quantity;
          
          const ingredientResult = await client.query(
            `INSERT INTO production_ingredients (
              production_schedule_id, inventory_item_id, inventory_item_name,
              required_quantity, unit
            ) VALUES ($1, $2, $3, $4, $5)
            RETURNING *`,
            [
              scheduleId,
              ingredient.inventory_item_id,
              ingredient.name,
              requiredQuantity,
              ingredient.unit
            ]
          );
          
          ingredients.push({
            id: ingredientResult.rows[0].id,
            productionScheduleId: scheduleId,
            inventoryItemId: ingredient.inventory_item_id,
            inventoryItemName: ingredient.name,
            requiredQuantity,
            allocatedQuantity: 0,
            unit: ingredient.unit,
            isAllocated: false
          });
        }
        
        // Check for conflicts
        const conflicts = await this.detectConflicts(scheduleId, data.tenantId);
        
        // Create the production schedule object
        const productionSchedule: ProductionSchedule = {
          id: scheduleId,
          tenantId: data.tenantId,
          orderId: data.orderId,
          recipeId: data.recipeId,
          recipeName: recipe.name,
          quantity: data.quantity,
          status: ProductionStatus.PLANNED,
          priority: data.priority || ProductionPriority.NORMAL,
          scheduledStartTime,
          scheduledEndTime,
          estimatedDuration,
          assignedUserId: data.assignedUserId,
          assignedUserName,
          notes: data.notes,
          deliveryDate: data.deliveryDate,
          customerName,
          ingredients,
          conflicts,
          createdAt: scheduleResult.rows[0].created_at,
          updatedAt: scheduleResult.rows[0].updated_at
        };
        
        return productionSchedule;
      }, data.tenantId);
    } catch (error) {
      logger.error('Error creating production schedule', { error, data });
      throw error;
    }
  }
  
  /**
   * Update a production schedule
   * @param id Schedule ID
   * @param data Update data
   * @param tenantId Tenant ID
   * @returns Updated production schedule
   */
  async updateProductionSchedule(
    id: string,
    data: UpdateProductionScheduleRequest,
    tenantId: string
  ): Promise<ProductionSchedule> {
    try {
      return await this.transaction(async (client) => {
        // Build update query
        const updateFields: string[] = [];
        const updateValues: any[] = [];
        let paramIndex = 1;
        
        if (data.status !== undefined) {
          updateFields.push(`status = $${paramIndex}`);
          updateValues.push(data.status);
          paramIndex++;
        }
        
        if (data.priority !== undefined) {
          updateFields.push(`priority = $${paramIndex}`);
          updateValues.push(data.priority);
          paramIndex++;
        }
        
        if (data.scheduledStartTime !== undefined) {
          updateFields.push(`scheduled_start_time = $${paramIndex}`);
          updateValues.push(data.scheduledStartTime);
          paramIndex++;
        }
        
        if (data.scheduledEndTime !== undefined) {
          updateFields.push(`scheduled_end_time = $${paramIndex}`);
          updateValues.push(data.scheduledEndTime);
          paramIndex++;
        }
        
        if (data.actualStartTime !== undefined) {
          updateFields.push(`actual_start_time = $${paramIndex}`);
          updateValues.push(data.actualStartTime);
          paramIndex++;
        }
        
        if (data.actualEndTime !== undefined) {
          updateFields.push(`actual_end_time = $${paramIndex}`);
          updateValues.push(data.actualEndTime);
          paramIndex++;
          
          // Calculate actual duration if both start and end times are provided
          if (data.actualStartTime) {
            const duration = Math.round((data.actualEndTime.getTime() - data.actualStartTime.getTime()) / 60000);
            updateFields.push(`actual_duration = $${paramIndex}`);
            updateValues.push(duration);
            paramIndex++;
          }
        }
        
        if (data.assignedUserId !== undefined) {
          updateFields.push(`assigned_user_id = $${paramIndex}`);
          updateValues.push(data.assignedUserId);
          paramIndex++;
          
          // Get user name
          if (data.assignedUserId) {
            const userResult = await client.query(
              `SELECT email FROM users WHERE id = $1 AND tenant_id = $2`,
              [data.assignedUserId, tenantId]
            );
            
            if (userResult.rows.length > 0) {
              updateFields.push(`assigned_user_name = $${paramIndex}`);
              updateValues.push(userResult.rows[0].email);
              paramIndex++;
            }
          } else {
            updateFields.push(`assigned_user_name = $${paramIndex}`);
            updateValues.push(null);
            paramIndex++;
          }
        }
        
        if (data.notes !== undefined) {
          updateFields.push(`notes = $${paramIndex}`);
          updateValues.push(data.notes);
          paramIndex++;
        }
        
        if (updateFields.length === 0) {
          // No updates to make, return current schedule
          return await this.getProductionScheduleWithDetails(id, tenantId);
        }
        
        // Add WHERE clause parameters
        updateValues.push(id, tenantId);
        
        const result = await client.query(
          `UPDATE production_schedules 
           SET ${updateFields.join(', ')} 
           WHERE id = $${paramIndex} AND tenant_id = $${paramIndex + 1}
           RETURNING *`,
          updateValues
        );
        
        if (result.rows.length === 0) {
          throw new Error(`Production schedule with ID ${id} not found`);
        }
        
        // Re-detect conflicts after update
        await this.detectConflicts(id, tenantId);
        
        return await this.getProductionScheduleWithDetails(id, tenantId);
      }, tenantId);
    } catch (error) {
      logger.error('Error updating production schedule', { error, id, data, tenantId });
      throw error;
    }
  }
  
  /**
   * Get production schedule with all details
   * @param id Schedule ID
   * @param tenantId Tenant ID
   * @returns Production schedule with details
   */
  async getProductionScheduleWithDetails(id: string, tenantId: string): Promise<ProductionSchedule> {
    try {
      const client = await this.pool.connect();
      
      try {
        // Set tenant context
        await client.query('SET LOCAL app.current_tenant_id TO $1', [tenantId]);
        
        // Get production schedule
        const scheduleResult = await client.query(
          `SELECT * FROM production_schedules WHERE id = $1`,
          [id]
        );
        
        if (scheduleResult.rows.length === 0) {
          throw new Error(`Production schedule with ID ${id} not found`);
        }
        
        const schedule = scheduleResult.rows[0];
        
        // Get ingredients
        const ingredientsResult = await client.query(
          `SELECT * FROM production_ingredients WHERE production_schedule_id = $1`,
          [id]
        );
        
        const ingredients = ingredientsResult.rows.map(row => ({
          id: row.id,
          productionScheduleId: row.production_schedule_id,
          inventoryItemId: row.inventory_item_id,
          inventoryItemName: row.inventory_item_name,
          requiredQuantity: parseFloat(row.required_quantity),
          allocatedQuantity: parseFloat(row.allocated_quantity),
          unit: row.unit,
          isAllocated: row.is_allocated,
          allocationTimestamp: row.allocation_timestamp
        }));
        
        // Get conflicts
        const conflictsResult = await client.query(
          `SELECT * FROM production_conflicts WHERE production_schedule_id = $1 ORDER BY created_at DESC`,
          [id]
        );
        
        const conflicts = conflictsResult.rows.map(row => ({
          id: row.id,
          productionScheduleId: row.production_schedule_id,
          type: row.type,
          severity: row.severity,
          description: row.description,
          suggestedResolution: row.suggested_resolution,
          isResolved: row.is_resolved,
          resolvedAt: row.resolved_at,
          resolvedBy: row.resolved_by,
          resolvedNotes: row.resolved_notes
        }));
        
        return {
          id: schedule.id,
          tenantId: schedule.tenant_id,
          orderId: schedule.order_id,
          recipeId: schedule.recipe_id,
          recipeName: schedule.recipe_name,
          quantity: parseFloat(schedule.quantity),
          status: schedule.status,
          priority: schedule.priority,
          scheduledStartTime: schedule.scheduled_start_time,
          scheduledEndTime: schedule.scheduled_end_time,
          actualStartTime: schedule.actual_start_time,
          actualEndTime: schedule.actual_end_time,
          estimatedDuration: schedule.estimated_duration,
          actualDuration: schedule.actual_duration,
          assignedUserId: schedule.assigned_user_id,
          assignedUserName: schedule.assigned_user_name,
          notes: schedule.notes,
          deliveryDate: schedule.delivery_date,
          customerName: schedule.customer_name,
          ingredients,
          conflicts,
          createdAt: schedule.created_at,
          updatedAt: schedule.updated_at
        };
      } finally {
        client.release();
      }
    } catch (error) {
      logger.error('Error getting production schedule with details', { error, id, tenantId });
      throw error;
    }
  }
  
  /**
   * Search production schedules
   * @param params Search parameters
   * @param tenantId Tenant ID
   * @returns Paginated production schedules
   */
  async searchProductionSchedules(
    params: ProductionScheduleSearchParams,
    tenantId: string
  ): Promise<PaginatedResponse<ProductionSchedule>> {
    try {
      const client = await this.pool.connect();
      
      try {
        // Set tenant context
        await client.query('SET LOCAL app.current_tenant_id TO $1', [tenantId]);
        
        // Build query
        let queryParams: any[] = [tenantId];
        let paramIndex = 2;
        let whereConditions: string[] = ['ps.tenant_id = $1'];
        
        // Add text search
        if (params.query && params.query.trim()) {
          whereConditions.push(
            `(ps.recipe_name ILIKE $${paramIndex} OR ps.customer_name ILIKE $${paramIndex} OR ps.notes ILIKE $${paramIndex})`
          );
          queryParams.push(`%${params.query.trim()}%`);
          paramIndex++;
        }
        
        // Add specific filters
        if (params.orderId) {
          whereConditions.push(`ps.order_id = $${paramIndex}`);
          queryParams.push(params.orderId);
          paramIndex++;
        }
        
        if (params.recipeId) {
          whereConditions.push(`ps.recipe_id = $${paramIndex}`);
          queryParams.push(params.recipeId);
          paramIndex++;
        }
        
        if (params.status) {
          whereConditions.push(`ps.status = $${paramIndex}`);
          queryParams.push(params.status);
          paramIndex++;
        }
        
        if (params.priority) {
          whereConditions.push(`ps.priority = $${paramIndex}`);
          queryParams.push(params.priority);
          paramIndex++;
        }
        
        if (params.assignedUserId) {
          whereConditions.push(`ps.assigned_user_id = $${paramIndex}`);
          queryParams.push(params.assignedUserId);
          paramIndex++;
        }
        
        if (params.dateRange) {
          whereConditions.push(`ps.scheduled_start_time BETWEEN $${paramIndex} AND $${paramIndex + 1}`);
          queryParams.push(params.dateRange.start, params.dateRange.end);
          paramIndex += 2;
        }
        
        if (params.deliveryDateRange) {
          whereConditions.push(`ps.delivery_date BETWEEN $${paramIndex} AND $${paramIndex + 1}`);
          queryParams.push(params.deliveryDateRange.start, params.deliveryDateRange.end);
          paramIndex += 2;
        }
        
        if (params.hasConflicts !== undefined) {
          if (params.hasConflicts) {
            whereConditions.push(`EXISTS (SELECT 1 FROM production_conflicts pc WHERE pc.production_schedule_id = ps.id AND pc.is_resolved = false)`);
          } else {
            whereConditions.push(`NOT EXISTS (SELECT 1 FROM production_conflicts pc WHERE pc.production_schedule_id = ps.id AND pc.is_resolved = false)`);
          }
        }
        
        const whereClause = whereConditions.length > 0 
          ? `WHERE ${whereConditions.join(' AND ')}` 
          : '';
        
        // Add sorting
        const sortField = params.sortBy || 'scheduled_start_time';
        const sortDirection = params.sortDirection === 'asc' ? 'ASC' : 'DESC';
        
        // Get total count
        const countQuery = `
          SELECT COUNT(*) 
          FROM production_schedules ps
          ${whereClause}
        `;
        
        const countResult = await client.query(countQuery, queryParams);
        const total = parseInt(countResult.rows[0].count, 10);
        
        // Get paginated results
        const page = params.pagination?.page || 1;
        const limit = params.pagination?.limit || 20;
        const offset = (page - 1) * limit;
        
        const dataQuery = `
          SELECT ps.* 
          FROM production_schedules ps
          ${whereClause}
          ORDER BY ps.${sortField} ${sortDirection}
          LIMIT ${limit} OFFSET ${offset}
        `;
        
        const dataResult = await client.query(dataQuery, queryParams);
        
        // Get details for each schedule
        const schedules = await Promise.all(
          dataResult.rows.map(async row => {
            return await this.getProductionScheduleWithDetails(row.id, tenantId);
          })
        );
        
        return {
          data: schedules,
          total,
          page,
          limit,
          totalPages: Math.ceil(total / limit)
        };
      } finally {
        client.release();
      }
    } catch (error) {
      logger.error('Error searching production schedules', { error, params, tenantId });
      throw error;
    }
  }
  
  /**
   * Check production capacity
   * @param data Capacity check request
   * @returns Capacity check result
   */
  async checkProductionCapacity(data: ProductionCapacityCheckRequest): Promise<ProductionCapacityCheckResult> {
    try {
      const client = await this.pool.connect();
      
      try {
        // Set tenant context
        await client.query('SET LOCAL app.current_tenant_id TO $1', [data.tenantId]);
        
        // Get production capacity configuration
        const capacityResult = await client.query(
          `SELECT * FROM production_capacities WHERE tenant_id = $1 AND is_active = true LIMIT 1`,
          [data.tenantId]
        );
        
        if (capacityResult.rows.length === 0) {
          throw new Error('No active production capacity configuration found');
        }
        
        const capacity = capacityResult.rows[0];
        const maxCapacityPerHour = parseFloat(capacity.max_capacity_per_hour);
        
        // Calculate total available capacity for the time period
        const durationHours = (data.endTime.getTime() - data.startTime.getTime()) / (1000 * 60 * 60);
        const totalCapacity = maxCapacityPerHour * durationHours;
        
        // Get existing schedules that overlap with the requested time period
        const overlappingSchedulesResult = await client.query(
          `SELECT id, recipe_name, scheduled_start_time, scheduled_end_time, quantity
           FROM production_schedules
           WHERE tenant_id = $1
           AND status NOT IN ('completed', 'cancelled')
           AND (
             (scheduled_start_time <= $2 AND scheduled_end_time > $2) OR
             (scheduled_start_time < $3 AND scheduled_end_time >= $3) OR
             (scheduled_start_time >= $2 AND scheduled_end_time <= $3)
           )
           ${data.excludeScheduleId ? 'AND id != $4' : ''}`,
          data.excludeScheduleId 
            ? [data.tenantId, data.startTime, data.endTime, data.excludeScheduleId]
            : [data.tenantId, data.startTime, data.endTime]
        );
        
        // Calculate used capacity
        let usedCapacity = 0;
        const conflicts: CapacityConflict[] = [];
        
        for (const schedule of overlappingSchedulesResult.rows) {
          const scheduleStart = new Date(schedule.scheduled_start_time);
          const scheduleEnd = new Date(schedule.scheduled_end_time);
          
          // Calculate overlap period
          const overlapStart = new Date(Math.max(data.startTime.getTime(), scheduleStart.getTime()));
          const overlapEnd = new Date(Math.min(data.endTime.getTime(), scheduleEnd.getTime()));
          
          if (overlapStart < overlapEnd) {
            const overlapHours = (overlapEnd.getTime() - overlapStart.getTime()) / (1000 * 60 * 60);
            const scheduleCapacity = parseFloat(schedule.quantity) * overlapHours;
            usedCapacity += scheduleCapacity;
            
            conflicts.push({
              scheduleId: schedule.id,
              recipeName: schedule.recipe_name,
              conflictStart: overlapStart,
              conflictEnd: overlapEnd,
              requiredCapacity: scheduleCapacity
            });
          }
        }
        
        const availableCapacity = totalCapacity - usedCapacity;
        const available = availableCapacity >= data.requiredCapacity;
        
        return {
          available,
          totalCapacity,
          usedCapacity,
          availableCapacity,
          conflicts: conflicts.length > 0 ? conflicts : undefined
        };
      } finally {
        client.release();
      }
    } catch (error) {
      logger.error('Error checking production capacity', { error, data });
      throw error;
    }
  }
  
  /**
   * Allocate ingredients for production schedule
   * @param data Ingredient allocation request
   * @returns Allocation result
   */
  async allocateIngredients(data: AllocateIngredientsRequest): Promise<AllocateIngredientsResult> {
    try {
      return await this.transaction(async (client) => {
        const allocatedIngredients: ProductionIngredient[] = [];
        const shortages: IngredientShortage[] = [];
        
        for (const ingredient of data.ingredients) {
          // Get current inventory stock
          const inventoryResult = await client.query(
            `SELECT name, current_stock, unit FROM inventory_items 
             WHERE id = $1 AND tenant_id = $2`,
            [ingredient.inventoryItemId, data.tenantId]
          );
          
          if (inventoryResult.rows.length === 0) {
            throw new Error(`Inventory item with ID ${ingredient.inventoryItemId} not found`);
          }
          
          const inventoryItem = inventoryResult.rows[0];
          const availableStock = parseFloat(inventoryItem.current_stock);
          
          if (availableStock >= ingredient.requiredQuantity) {
            // Sufficient stock - allocate ingredient
            const allocationResult = await client.query(
              `UPDATE production_ingredients 
               SET allocated_quantity = $1, is_allocated = true, allocation_timestamp = CURRENT_TIMESTAMP
               WHERE production_schedule_id = $2 AND inventory_item_id = $3
               RETURNING *`,
              [ingredient.requiredQuantity, data.productionScheduleId, ingredient.inventoryItemId]
            );
            
            if (allocationResult.rows.length > 0) {
              const row = allocationResult.rows[0];
              allocatedIngredients.push({
                id: row.id,
                productionScheduleId: row.production_schedule_id,
                inventoryItemId: row.inventory_item_id,
                inventoryItemName: row.inventory_item_name,
                requiredQuantity: parseFloat(row.required_quantity),
                allocatedQuantity: parseFloat(row.allocated_quantity),
                unit: row.unit,
                isAllocated: row.is_allocated,
                allocationTimestamp: row.allocation_timestamp
              });
              
              // Update inventory stock (reserve the ingredients)
              await client.query(
                `UPDATE inventory_items 
                 SET current_stock = current_stock - $1
                 WHERE id = $2`,
                [ingredient.requiredQuantity, ingredient.inventoryItemId]
              );
            }
          } else {
            // Insufficient stock - record shortage
            shortages.push({
              inventoryItemId: ingredient.inventoryItemId,
              inventoryItemName: inventoryItem.name,
              requiredQuantity: ingredient.requiredQuantity,
              availableQuantity: availableStock,
              shortageQuantity: ingredient.requiredQuantity - availableStock,
              unit: inventoryItem.unit
            });
          }
        }
        
        // Create ingredient shortage conflicts if any
        if (shortages.length > 0) {
          for (const shortage of shortages) {
            await client.query(
              `INSERT INTO production_conflicts (
                production_schedule_id, type, severity, description, suggested_resolution
              ) VALUES ($1, $2, $3, $4, $5)`,
              [
                data.productionScheduleId,
                ConflictType.INGREDIENT_SHORTAGE,
                'high',
                `Insufficient stock for ${shortage.inventoryItemName}. Required: ${shortage.requiredQuantity} ${shortage.unit}, Available: ${shortage.availableQuantity} ${shortage.unit}`,
                `Purchase ${shortage.shortageQuantity} ${shortage.unit} of ${shortage.inventoryItemName} or adjust production quantity`
              ]
            );
          }
        }
        
        return {
          success: shortages.length === 0,
          allocatedIngredients,
          shortages: shortages.length > 0 ? shortages : undefined
        };
      }, data.tenantId);
    } catch (error) {
      logger.error('Error allocating ingredients', { error, data });
      throw error;
    }
  }
  
  /**
   * Get production dashboard data
   * @param tenantId Tenant ID
   * @param date Date for dashboard (defaults to today)
   * @returns Production dashboard data
   */
  async getProductionDashboard(tenantId: string, date: Date = new Date()): Promise<ProductionDashboard> {
    try {
      const client = await this.pool.connect();
      
      try {
        // Set tenant context
        await client.query('SET LOCAL app.current_tenant_id TO $1', [tenantId]);
        
        const startOfDay = new Date(date);
        startOfDay.setHours(0, 0, 0, 0);
        
        const endOfDay = new Date(date);
        endOfDay.setHours(23, 59, 59, 999);
        
        // Get production statistics
        const statsResult = await client.query(
          `SELECT 
            COUNT(*) as total_scheduled,
            COUNT(CASE WHEN status = 'completed' THEN 1 END) as completed,
            COUNT(CASE WHEN status = 'in_progress' THEN 1 END) as in_progress,
            COUNT(CASE WHEN status = 'delayed' THEN 1 END) as delayed
           FROM production_schedules
           WHERE tenant_id = $1 
           AND scheduled_start_time BETWEEN $2 AND $3`,
          [tenantId, startOfDay, endOfDay]
        );
        
        const stats = statsResult.rows[0];
        
        // Calculate capacity utilization
        const capacityResult = await client.query(
          `SELECT 
            pc.max_capacity_per_hour,
            COALESCE(SUM(ps.quantity), 0) as used_capacity
           FROM production_capacities pc
           LEFT JOIN production_schedules ps ON ps.tenant_id = pc.tenant_id
           AND ps.scheduled_start_time BETWEEN $2 AND $3
           AND ps.status NOT IN ('cancelled')
           WHERE pc.tenant_id = $1 AND pc.is_active = true
           GROUP BY pc.max_capacity_per_hour`,
          [tenantId, startOfDay, endOfDay]
        );
        
        let capacityUtilization = 0;
        if (capacityResult.rows.length > 0) {
          const capacity = capacityResult.rows[0];
          const maxCapacity = parseFloat(capacity.max_capacity_per_hour) * 8; // 8 hour work day
          const usedCapacity = parseFloat(capacity.used_capacity);
          capacityUtilization = maxCapacity > 0 ? (usedCapacity / maxCapacity) * 100 : 0;
        }
        
        // Get active conflicts
        const conflictsResult = await client.query(
          `SELECT COUNT(*) as active_conflicts
           FROM production_conflicts pc
           JOIN production_schedules ps ON pc.production_schedule_id = ps.id
           WHERE ps.tenant_id = $1 
           AND pc.is_resolved = false
           AND ps.scheduled_start_time BETWEEN $2 AND $3`,
          [tenantId, startOfDay, endOfDay]
        );
        
        const activeConflicts = parseInt(conflictsResult.rows[0].active_conflicts, 10);
        
        // Get upcoming deadlines (next 3 days)
        const deadlineEnd = new Date(date);
        deadlineEnd.setDate(deadlineEnd.getDate() + 3);
        
        const deadlinesResult = await client.query(
          `SELECT 
            ps.id as schedule_id,
            ps.recipe_name,
            ps.customer_name,
            ps.delivery_date,
            ps.status,
            CASE 
              WHEN ps.delivery_date < CURRENT_TIMESTAMP AND ps.status != 'completed' THEN true
              ELSE false
            END as is_at_risk
           FROM production_schedules ps
           WHERE ps.tenant_id = $1
           AND ps.delivery_date BETWEEN $2 AND $3
           AND ps.status NOT IN ('completed', 'cancelled')
           ORDER BY ps.delivery_date ASC
           LIMIT 10`,
          [tenantId, date, deadlineEnd]
        );
        
        const upcomingDeadlines = deadlinesResult.rows.map(row => ({
          scheduleId: row.schedule_id,
          recipeName: row.recipe_name,
          customerName: row.customer_name,
          deliveryDate: row.delivery_date,
          status: row.status,
          isAtRisk: row.is_at_risk
        }));
        
        // Get ingredient allocation summary
        const ingredientResult = await client.query(
          `SELECT 
            pi.inventory_item_id,
            pi.inventory_item_name,
            SUM(pi.required_quantity) as total_required,
            SUM(pi.allocated_quantity) as total_allocated,
            i.current_stock as available_stock,
            pi.unit,
            CASE 
              WHEN SUM(pi.required_quantity) > i.current_stock THEN true
              ELSE false
            END as is_shortage
           FROM production_ingredients pi
           JOIN production_schedules ps ON pi.production_schedule_id = ps.id
           JOIN inventory_items i ON pi.inventory_item_id = i.id
           WHERE ps.tenant_id = $1
           AND ps.scheduled_start_time BETWEEN $2 AND $3
           AND ps.status NOT IN ('completed', 'cancelled')
           GROUP BY pi.inventory_item_id, pi.inventory_item_name, i.current_stock, pi.unit
           ORDER BY is_shortage DESC, pi.inventory_item_name`,
          [tenantId, startOfDay, endOfDay]
        );
        
        const ingredientAllocations = ingredientResult.rows.map(row => ({
          inventoryItemId: row.inventory_item_id,
          inventoryItemName: row.inventory_item_name,
          totalRequired: parseFloat(row.total_required),
          totalAllocated: parseFloat(row.total_allocated),
          availableStock: parseFloat(row.available_stock),
          unit: row.unit,
          isShortage: row.is_shortage
        }));
        
        return {
          tenantId,
          date,
          totalScheduledItems: parseInt(stats.total_scheduled, 10),
          completedItems: parseInt(stats.completed, 10),
          inProgressItems: parseInt(stats.in_progress, 10),
          delayedItems: parseInt(stats.delayed, 10),
          capacityUtilization,
          activeConflicts,
          upcomingDeadlines,
          ingredientAllocations
        };
      } finally {
        client.release();
      }
    } catch (error) {
      logger.error('Error getting production dashboard', { error, tenantId, date });
      throw error;
    }
  }
  
  /**
   * Detect conflicts for a production schedule
   * @param scheduleId Schedule ID
   * @param tenantId Tenant ID
   * @returns Array of detected conflicts
   */
  private async detectConflicts(scheduleId: string, tenantId: string): Promise<ProductionConflict[]> {
    try {
      const client = await this.pool.connect();
      
      try {
        // Set tenant context
        await client.query('SET LOCAL app.current_tenant_id TO $1', [tenantId]);
        
        // Get schedule details
        const scheduleResult = await client.query(
          `SELECT * FROM production_schedules WHERE id = $1`,
          [scheduleId]
        );
        
        if (scheduleResult.rows.length === 0) {
          return [];
        }
        
        const schedule = scheduleResult.rows[0];
        const conflicts: ProductionConflict[] = [];
        
        // Clear existing conflicts for this schedule
        await client.query(
          `DELETE FROM production_conflicts WHERE production_schedule_id = $1`,
          [scheduleId]
        );
        
        // Check capacity conflicts
        const capacityCheck = await this.checkProductionCapacity({
          tenantId,
          startTime: schedule.scheduled_start_time,
          endTime: schedule.scheduled_end_time,
          requiredCapacity: parseFloat(schedule.quantity),
          unit: CapacityUnit.BATCHES,
          excludeScheduleId: scheduleId
        });
        
        if (!capacityCheck.available) {
          const conflictResult = await client.query(
            `INSERT INTO production_conflicts (
              production_schedule_id, type, severity, description, suggested_resolution
            ) VALUES ($1, $2, $3, $4, $5)
            RETURNING *`,
            [
              scheduleId,
              ConflictType.CAPACITY_EXCEEDED,
              'high',
              `Production capacity exceeded. Required: ${schedule.quantity}, Available: ${capacityCheck.availableCapacity}`,
              'Reschedule to a different time slot or reduce production quantity'
            ]
          );
          
          conflicts.push(this.mapConflictRowToEntity(conflictResult.rows[0]));
        }
        
        // Check delivery deadline conflicts
        const deliveryDate = new Date(schedule.delivery_date);
        const scheduledEnd = new Date(schedule.scheduled_end_time);
        
        if (scheduledEnd > deliveryDate) {
          const conflictResult = await client.query(
            `INSERT INTO production_conflicts (
              production_schedule_id, type, severity, description, suggested_resolution
            ) VALUES ($1, $2, $3, $4, $5)
            RETURNING *`,
            [
              scheduleId,
              ConflictType.DELIVERY_DEADLINE,
              'critical',
              `Production scheduled to complete after delivery deadline. Scheduled: ${scheduledEnd.toISOString()}, Delivery: ${deliveryDate.toISOString()}`,
              'Reschedule production to start earlier or negotiate new delivery date'
            ]
          );
          
          conflicts.push(this.mapConflictRowToEntity(conflictResult.rows[0]));
        }
        
        // Check ingredient availability conflicts
        const ingredientsResult = await client.query(
          `SELECT 
            pi.inventory_item_id,
            pi.inventory_item_name,
            pi.required_quantity,
            pi.unit,
            i.current_stock
           FROM production_ingredients pi
           JOIN inventory_items i ON pi.inventory_item_id = i.id
           WHERE pi.production_schedule_id = $1`,
          [scheduleId]
        );
        
        for (const ingredient of ingredientsResult.rows) {
          const requiredQuantity = parseFloat(ingredient.required_quantity);
          const currentStock = parseFloat(ingredient.current_stock);
          
          if (requiredQuantity > currentStock) {
            const conflictResult = await client.query(
              `INSERT INTO production_conflicts (
                production_schedule_id, type, severity, description, suggested_resolution
              ) VALUES ($1, $2, $3, $4, $5)
              RETURNING *`,
              [
                scheduleId,
                ConflictType.INGREDIENT_SHORTAGE,
                'high',
                `Insufficient stock for ${ingredient.inventory_item_name}. Required: ${requiredQuantity} ${ingredient.unit}, Available: ${currentStock} ${ingredient.unit}`,
                `Purchase ${requiredQuantity - currentStock} ${ingredient.unit} of ${ingredient.inventory_item_name}`
              ]
            );
            
            conflicts.push(this.mapConflictRowToEntity(conflictResult.rows[0]));
          }
        }
        
        return conflicts;
      } finally {
        client.release();
      }
    } catch (error) {
      logger.error('Error detecting conflicts', { error, scheduleId, tenantId });
      return [];
    }
  }
  
  /**
   * Map conflict database row to entity
   * @param row Database row
   * @returns ProductionConflict entity
   */
  private mapConflictRowToEntity(row: any): ProductionConflict {
    return {
      id: row.id,
      productionScheduleId: row.production_schedule_id,
      type: row.type,
      severity: row.severity,
      description: row.description,
      suggestedResolution: row.suggested_resolution,
      isResolved: row.is_resolved,
      resolvedAt: row.resolved_at,
      resolvedBy: row.resolved_by,
      resolvedNotes: row.resolved_notes
    };
  }
  
  /**
   * Map a database row to a ProductionSchedule entity
   * @param row Database row
   * @returns ProductionSchedule entity
   */
  protected mapRowToEntity(row: any): ProductionSchedule {
    return {
      id: row.id,
      tenantId: row.tenant_id,
      orderId: row.order_id,
      recipeId: row.recipe_id,
      recipeName: row.recipe_name,
      quantity: parseFloat(row.quantity),
      status: row.status,
      priority: row.priority,
      scheduledStartTime: row.scheduled_start_time,
      scheduledEndTime: row.scheduled_end_time,
      actualStartTime: row.actual_start_time,
      actualEndTime: row.actual_end_time,
      estimatedDuration: row.estimated_duration,
      actualDuration: row.actual_duration,
      assignedUserId: row.assigned_user_id,
      assignedUserName: row.assigned_user_name,
      notes: row.notes,
      deliveryDate: row.delivery_date,
      customerName: row.customer_name,
      ingredients: [], // Populated separately
      conflicts: [], // Populated separately
      createdAt: row.created_at,
      updatedAt: row.updated_at
    };
  }
}