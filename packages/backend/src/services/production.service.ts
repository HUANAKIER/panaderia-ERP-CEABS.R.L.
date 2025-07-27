import { Pool } from 'pg';
import {
  ProductionSchedule,
  ProductionCapacity,
  CreateProductionScheduleRequest,
  UpdateProductionScheduleRequest,
  ProductionScheduleSearchParams,
  ProductionCapacityCheckRequest,
  ProductionCapacityCheckResult,
  AllocateIngredientsRequest,
  AllocateIngredientsResult,
  OptimizeScheduleRequest,
  OptimizeScheduleResult,
  ProductionDashboard,
  ProductionReportRequest,
  ProductionReport,
  ProductionStatus,
  ProductionPriority,
  ConflictType,
  PaginatedResponse,
  ValidationError,
  NotFoundError,
  BusinessLogicError
} from '@bakery-crm-erp/shared';
import { ProductionModel } from '../models/production.model';
import { createLogger } from '../utils/logger';

const logger = createLogger('ProductionService');

/**
 * Production service for production planning and scheduling operations
 */
export class ProductionService {
  private productionModel: ProductionModel;
  
  constructor(pool: Pool) {
    this.productionModel = new ProductionModel(pool);
  }
  
  /**
   * Create a new production schedule
   * @param data Production schedule creation data
   * @returns Created production schedule
   */
  async createProductionSchedule(data: CreateProductionScheduleRequest): Promise<ProductionSchedule> {
    try {
      // Validate input data
      this.validateCreateProductionScheduleRequest(data);
      
      // Check if delivery date is in the future
      if (data.deliveryDate <= new Date()) {
        throw new ValidationError('Delivery date must be in the future');
      }
      
      // Check if preferred start time is before delivery date
      if (data.preferredStartTime && data.preferredStartTime >= data.deliveryDate) {
        throw new ValidationError('Preferred start time must be before delivery date');
      }
      
      // Create the production schedule
      const schedule = await this.productionModel.createProductionSchedule(data);
      
      logger.info('Production schedule created successfully', {
        scheduleId: schedule.id,
        orderId: data.orderId,
        recipeId: data.recipeId,
        tenantId: data.tenantId
      });
      
      return schedule;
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
      // Validate input data
      this.validateUpdateProductionScheduleRequest(data);
      
      // Validate schedule times if provided
      if (data.scheduledStartTime && data.scheduledEndTime) {
        if (data.scheduledStartTime >= data.scheduledEndTime) {
          throw new ValidationError('Scheduled start time must be before end time');
        }
      }
      
      // Validate actual times if provided
      if (data.actualStartTime && data.actualEndTime) {
        if (data.actualStartTime >= data.actualEndTime) {
          throw new ValidationError('Actual start time must be before end time');
        }
      }
      
      // Update the production schedule
      const schedule = await this.productionModel.updateProductionSchedule(id, data, tenantId);
      
      logger.info('Production schedule updated successfully', {
        scheduleId: id,
        tenantId,
        updates: Object.keys(data)
      });
      
      return schedule;
    } catch (error) {
      logger.error('Error updating production schedule', { error, id, data, tenantId });
      throw error;
    }
  }
  
  /**
   * Get a production schedule by ID
   * @param id Schedule ID
   * @param tenantId Tenant ID
   * @returns Production schedule
   */
  async getProductionSchedule(id: string, tenantId: string): Promise<ProductionSchedule> {
    try {
      const schedule = await this.productionModel.getProductionScheduleWithDetails(id, tenantId);
      
      if (!schedule) {
        throw new NotFoundError(`Production schedule with ID ${id} not found`);
      }
      
      return schedule;
    } catch (error) {
      logger.error('Error getting production schedule', { error, id, tenantId });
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
      // Validate search parameters
      this.validateProductionScheduleSearchParams(params);
      
      const result = await this.productionModel.searchProductionSchedules(params, tenantId);
      
      logger.info('Production schedules searched successfully', {
        tenantId,
        resultCount: result.data.length,
        total: result.total
      });
      
      return result;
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
      // Validate input data
      this.validateProductionCapacityCheckRequest(data);
      
      const result = await this.productionModel.checkProductionCapacity(data);
      
      logger.info('Production capacity checked', {
        tenantId: data.tenantId,
        available: result.available,
        totalCapacity: result.totalCapacity,
        usedCapacity: result.usedCapacity
      });
      
      return result;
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
      // Validate input data
      this.validateAllocateIngredientsRequest(data);
      
      const result = await this.productionModel.allocateIngredients(data);
      
      logger.info('Ingredients allocated', {
        tenantId: data.tenantId,
        scheduleId: data.productionScheduleId,
        success: result.success,
        allocatedCount: result.allocatedIngredients.length,
        shortageCount: result.shortages?.length || 0
      });
      
      return result;
    } catch (error) {
      logger.error('Error allocating ingredients', { error, data });
      throw error;
    }
  }
  
  /**
   * Start production for a schedule
   * @param scheduleId Schedule ID
   * @param tenantId Tenant ID
   * @param userId User ID starting the production
   * @returns Updated production schedule
   */
  async startProduction(scheduleId: string, tenantId: string, userId?: string): Promise<ProductionSchedule> {
    try {
      // Get current schedule
      const currentSchedule = await this.productionModel.getProductionScheduleWithDetails(scheduleId, tenantId);
      
      if (currentSchedule.status !== ProductionStatus.PLANNED) {
        throw new BusinessLogicError(`Cannot start production for schedule in ${currentSchedule.status} status`);
      }
      
      // Check if all ingredients are allocated
      const unallocatedIngredients = currentSchedule.ingredients.filter(ingredient => !ingredient.isAllocated);
      
      if (unallocatedIngredients.length > 0) {
        throw new BusinessLogicError('Cannot start production with unallocated ingredients');
      }
      
      // Update schedule to in progress
      const updateData: UpdateProductionScheduleRequest = {
        status: ProductionStatus.IN_PROGRESS,
        actualStartTime: new Date(),
        assignedUserId: userId || currentSchedule.assignedUserId
      };
      
      const updatedSchedule = await this.productionModel.updateProductionSchedule(scheduleId, updateData, tenantId);
      
      logger.info('Production started', {
        scheduleId,
        tenantId,
        userId,
        recipeName: updatedSchedule.recipeName
      });
      
      return updatedSchedule;
    } catch (error) {
      logger.error('Error starting production', { error, scheduleId, tenantId, userId });
      throw error;
    }
  }
  
  /**
   * Complete production for a schedule
   * @param scheduleId Schedule ID
   * @param tenantId Tenant ID
   * @param userId User ID completing the production
   * @param notes Optional completion notes
   * @returns Updated production schedule
   */
  async completeProduction(
    scheduleId: string,
    tenantId: string,
    userId?: string,
    notes?: string
  ): Promise<ProductionSchedule> {
    try {
      // Get current schedule
      const currentSchedule = await this.productionModel.getProductionScheduleWithDetails(scheduleId, tenantId);
      
      if (currentSchedule.status !== ProductionStatus.IN_PROGRESS) {
        throw new BusinessLogicError(`Cannot complete production for schedule in ${currentSchedule.status} status`);
      }
      
      // Update schedule to completed
      const updateData: UpdateProductionScheduleRequest = {
        status: ProductionStatus.COMPLETED,
        actualEndTime: new Date(),
        assignedUserId: userId || currentSchedule.assignedUserId,
        notes: notes || currentSchedule.notes
      };
      
      const updatedSchedule = await this.productionModel.updateProductionSchedule(scheduleId, updateData, tenantId);
      
      logger.info('Production completed', {
        scheduleId,
        tenantId,
        userId,
        recipeName: updatedSchedule.recipeName,
        actualDuration: updatedSchedule.actualDuration
      });
      
      return updatedSchedule;
    } catch (error) {
      logger.error('Error completing production', { error, scheduleId, tenantId, userId });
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
      const dashboard = await this.productionModel.getProductionDashboard(tenantId, date);
      
      logger.info('Production dashboard retrieved', {
        tenantId,
        date: date.toISOString(),
        totalScheduledItems: dashboard.totalScheduledItems,
        completedItems: dashboard.completedItems
      });
      
      return dashboard;
    } catch (error) {
      logger.error('Error getting production dashboard', { error, tenantId, date });
      throw error;
    }
  }
  
  /**
   * Generate optimal production schedule
   * @param data Optimization request
   * @returns Optimization result
   */
  async optimizeProductionSchedule(data: OptimizeScheduleRequest): Promise<OptimizeScheduleResult> {
    try {
      // This is a simplified optimization algorithm
      // In a real-world scenario, this would use more sophisticated algorithms
      
      // Get all schedules in the date range
      const searchParams: ProductionScheduleSearchParams = {
        dateRange: data.dateRange,
        sortBy: 'priority',
        sortDirection: 'desc'
      };
      
      const schedulesResult = await this.productionModel.searchProductionSchedules(searchParams, data.tenantId);
      const schedules = schedulesResult.data;
      
      // Simple optimization: sort by priority and delivery date
      const optimizedSchedules = schedules.sort((a, b) => {
        // First sort by priority
        const priorityOrder = {
          [ProductionPriority.URGENT]: 4,
          [ProductionPriority.HIGH]: 3,
          [ProductionPriority.NORMAL]: 2,
          [ProductionPriority.LOW]: 1
        };
        
        const priorityDiff = priorityOrder[b.priority] - priorityOrder[a.priority];
        if (priorityDiff !== 0) return priorityDiff;
        
        // Then sort by delivery date
        return a.deliveryDate.getTime() - b.deliveryDate.getTime();
      });
      
      // Calculate improvements (simplified)
      const improvements = {
        reducedDelays: Math.floor(Math.random() * 10), // Placeholder
        improvedCapacityUtilization: Math.floor(Math.random() * 20), // Placeholder
        reducedWaste: Math.floor(Math.random() * 15) // Placeholder
      };
      
      logger.info('Production schedule optimized', {
        tenantId: data.tenantId,
        schedulesCount: optimizedSchedules.length,
        improvements
      });
      
      return {
        success: true,
        optimizedSchedules,
        improvements,
        warnings: []
      };
    } catch (error) {
      logger.error('Error optimizing production schedule', { error, data });
      throw error;
    }
  }
  
  /**
   * Generate production report
   * @param data Report request
   * @returns Production report
   */
  async generateProductionReport(data: ProductionReportRequest): Promise<ProductionReport> {
    try {
      // This is a simplified report generation
      // In a real-world scenario, this would generate comprehensive reports
      
      const searchParams: ProductionScheduleSearchParams = {
        dateRange: data.dateRange,
        pagination: { page: 1, limit: 1000 } // Get all schedules for the period
      };
      
      const schedulesResult = await this.productionModel.searchProductionSchedules(searchParams, data.tenantId);
      const schedules = schedulesResult.data;
      
      // Calculate summary statistics
      const totalScheduledItems = schedules.length;
      const completedItems = schedules.filter(s => s.status === ProductionStatus.COMPLETED).length;
      const completionRate = totalScheduledItems > 0 ? (completedItems / totalScheduledItems) * 100 : 0;
      
      // Calculate average delay
      const delayedSchedules = schedules.filter(s => 
        s.actualEndTime && s.actualEndTime > s.scheduledEndTime
      );
      
      const totalDelayMinutes = delayedSchedules.reduce((sum, schedule) => {
        if (schedule.actualEndTime && schedule.scheduledEndTime) {
          return sum + (schedule.actualEndTime.getTime() - schedule.scheduledEndTime.getTime()) / 60000;
        }
        return sum;
      }, 0);
      
      const averageDelayMinutes = delayedSchedules.length > 0 ? totalDelayMinutes / delayedSchedules.length : 0;
      
      // Calculate capacity utilization (simplified)
      const capacityUtilization = Math.min(100, (completedItems / Math.max(1, totalScheduledItems)) * 100);
      
      // Generate daily breakdown
      const dailyBreakdown = this.generateDailyBreakdown(schedules, data.dateRange);
      
      // Generate top recipes
      const topRecipes = this.generateTopRecipes(schedules);
      
      // Generate conflict summary
      const conflicts = this.generateConflictSummary(schedules);
      
      // Generate recommendations
      const recommendations = this.generateRecommendations(schedules);
      
      const report: ProductionReport = {
        tenantId: data.tenantId,
        reportType: data.reportType,
        dateRange: data.dateRange,
        summary: {
          totalScheduledItems,
          completedItems,
          completionRate,
          averageDelayMinutes,
          capacityUtilization
        },
        dailyBreakdown,
        topRecipes,
        conflicts,
        recommendations
      };
      
      logger.info('Production report generated', {
        tenantId: data.tenantId,
        reportType: data.reportType,
        totalScheduledItems,
        completedItems
      });
      
      return report;
    } catch (error) {
      logger.error('Error generating production report', { error, data });
      throw error;
    }
  }
  
  /**
   * Validate create production schedule request
   * @param data Request data
   */
  private validateCreateProductionScheduleRequest(data: CreateProductionScheduleRequest): void {
    if (!data.tenantId) {
      throw new ValidationError('Tenant ID is required');
    }
    
    if (!data.orderId) {
      throw new ValidationError('Order ID is required');
    }
    
    if (!data.recipeId) {
      throw new ValidationError('Recipe ID is required');
    }
    
    if (!data.quantity || data.quantity <= 0) {
      throw new ValidationError('Quantity must be greater than 0');
    }
    
    if (!data.deliveryDate) {
      throw new ValidationError('Delivery date is required');
    }
  }
  
  /**
   * Validate update production schedule request
   * @param data Request data
   */
  private validateUpdateProductionScheduleRequest(data: UpdateProductionScheduleRequest): void {
    // Note: quantity is not updatable in UpdateProductionScheduleRequest
    // If needed, it should be added to the interface
  }
  
  /**
   * Validate production schedule search parameters
   * @param params Search parameters
   */
  private validateProductionScheduleSearchParams(params: ProductionScheduleSearchParams): void {
    if (params.pagination) {
      if (params.pagination.page < 1) {
        throw new ValidationError('Page must be greater than 0');
      }
      
      if (params.pagination.limit < 1 || params.pagination.limit > 100) {
        throw new ValidationError('Limit must be between 1 and 100');
      }
    }
    
    if (params.dateRange) {
      if (params.dateRange.start >= params.dateRange.end) {
        throw new ValidationError('Date range start must be before end');
      }
    }
  }
  
  /**
   * Validate production capacity check request
   * @param data Request data
   */
  private validateProductionCapacityCheckRequest(data: ProductionCapacityCheckRequest): void {
    if (!data.tenantId) {
      throw new ValidationError('Tenant ID is required');
    }
    
    if (!data.startTime || !data.endTime) {
      throw new ValidationError('Start time and end time are required');
    }
    
    if (data.startTime >= data.endTime) {
      throw new ValidationError('Start time must be before end time');
    }
    
    if (!data.requiredCapacity || data.requiredCapacity <= 0) {
      throw new ValidationError('Required capacity must be greater than 0');
    }
  }
  
  /**
   * Validate allocate ingredients request
   * @param data Request data
   */
  private validateAllocateIngredientsRequest(data: AllocateIngredientsRequest): void {
    if (!data.tenantId) {
      throw new ValidationError('Tenant ID is required');
    }
    
    if (!data.productionScheduleId) {
      throw new ValidationError('Production schedule ID is required');
    }
    
    if (!data.ingredients || data.ingredients.length === 0) {
      throw new ValidationError('At least one ingredient is required');
    }
    
    for (const ingredient of data.ingredients) {
      if (!ingredient.inventoryItemId) {
        throw new ValidationError('Inventory item ID is required for all ingredients');
      }
      
      if (!ingredient.requiredQuantity || ingredient.requiredQuantity <= 0) {
        throw new ValidationError('Required quantity must be greater than 0 for all ingredients');
      }
    }
  }
  
  /**
   * Generate daily breakdown for report
   * @param schedules Production schedules
   * @param dateRange Date range
   * @returns Daily breakdown
   */
  private generateDailyBreakdown(schedules: ProductionSchedule[], dateRange: { start: Date; end: Date }) {
    const dailyMap = new Map();
    
    // Initialize all days in range
    const currentDate = new Date(dateRange.start);
    while (currentDate <= dateRange.end) {
      const dateKey = currentDate.toISOString().split('T')[0];
      dailyMap.set(dateKey, {
        date: new Date(currentDate),
        scheduledItems: 0,
        completedItems: 0,
        delayedItems: 0,
        capacityUtilization: 0
      });
      currentDate.setDate(currentDate.getDate() + 1);
    }
    
    // Populate with actual data
    schedules.forEach(schedule => {
      const dateKey = schedule.scheduledStartTime.toISOString().split('T')[0];
      const dayData = dailyMap.get(dateKey);
      
      if (dayData) {
        dayData.scheduledItems++;
        
        if (schedule.status === ProductionStatus.COMPLETED) {
          dayData.completedItems++;
        }
        
        if (schedule.status === ProductionStatus.DELAYED) {
          dayData.delayedItems++;
        }
        
        // Simplified capacity utilization calculation
        dayData.capacityUtilization = Math.min(100, (dayData.completedItems / Math.max(1, dayData.scheduledItems)) * 100);
      }
    });
    
    return Array.from(dailyMap.values());
  }
  
  /**
   * Generate top recipes for report
   * @param schedules Production schedules
   * @returns Top recipes
   */
  private generateTopRecipes(schedules: ProductionSchedule[]) {
    const recipeMap = new Map();
    
    schedules.forEach(schedule => {
      const existing = recipeMap.get(schedule.recipeId) || {
        recipeId: schedule.recipeId,
        recipeName: schedule.recipeName,
        totalQuantity: 0,
        completedQuantity: 0,
        totalDuration: 0,
        completedCount: 0
      };
      
      existing.totalQuantity += schedule.quantity;
      
      if (schedule.status === ProductionStatus.COMPLETED) {
        existing.completedQuantity += schedule.quantity;
        existing.completedCount++;
        
        if (schedule.actualDuration) {
          existing.totalDuration += schedule.actualDuration;
        }
      }
      
      recipeMap.set(schedule.recipeId, existing);
    });
    
    return Array.from(recipeMap.values())
      .map(recipe => ({
        ...recipe,
        averageDuration: recipe.completedCount > 0 ? recipe.totalDuration / recipe.completedCount : 0,
        completionRate: recipe.totalQuantity > 0 ? (recipe.completedQuantity / recipe.totalQuantity) * 100 : 0
      }))
      .sort((a, b) => b.totalQuantity - a.totalQuantity)
      .slice(0, 10);
  }
  
  /**
   * Generate conflict summary for report
   * @param schedules Production schedules
   * @returns Conflict summary
   */
  private generateConflictSummary(schedules: ProductionSchedule[]) {
    const conflictMap = new Map();
    
    schedules.forEach(schedule => {
      schedule.conflicts.forEach(conflict => {
        const existing = conflictMap.get(conflict.type) || {
          type: conflict.type,
          count: 0,
          resolvedCount: 0,
          totalResolutionTime: 0
        };
        
        existing.count++;
        
        if (conflict.isResolved) {
          existing.resolvedCount++;
          
          if (conflict.resolvedAt) {
            // Calculate resolution time (simplified)
            existing.totalResolutionTime += 60; // Placeholder: 60 minutes average
          }
        }
        
        conflictMap.set(conflict.type, existing);
      });
    });
    
    return Array.from(conflictMap.values()).map(conflict => ({
      ...conflict,
      averageResolutionTime: conflict.resolvedCount > 0 ? conflict.totalResolutionTime / conflict.resolvedCount : 0
    }));
  }
  
  /**
   * Generate recommendations for report
   * @param schedules Production schedules
   * @returns Recommendations
   */
  private generateRecommendations(schedules: ProductionSchedule[]): string[] {
    const recommendations: string[] = [];
    
    const completedCount = schedules.filter(s => s.status === ProductionStatus.COMPLETED).length;
    const delayedCount = schedules.filter(s => s.status === ProductionStatus.DELAYED).length;
    const totalConflicts = schedules.reduce((sum, s) => sum + s.conflicts.filter(c => !c.isResolved).length, 0);
    
    if (completedCount / schedules.length < 0.8) {
      recommendations.push('Consider reviewing production capacity and scheduling to improve completion rates');
    }
    
    if (delayedCount > 0) {
      recommendations.push('Implement better capacity planning to reduce production delays');
    }
    
    if (totalConflicts > 0) {
      recommendations.push('Address recurring production conflicts to improve efficiency');
    }
    
    if (recommendations.length === 0) {
      recommendations.push('Production performance is good. Continue current practices');
    }
    
    return recommendations;
  }
}