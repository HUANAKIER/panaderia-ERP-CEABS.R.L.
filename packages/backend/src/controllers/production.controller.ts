import { Request, Response } from 'express';
import { Pool } from 'pg';
import {
  CreateProductionScheduleRequest,
  UpdateProductionScheduleRequest,
  ProductionScheduleSearchParams,
  ProductionCapacityCheckRequest,
  AllocateIngredientsRequest,
  OptimizeScheduleRequest,
  ProductionReportRequest,
  ValidationError,
  NotFoundError,
  BusinessLogicError
} from '@bakery-crm-erp/shared';
import { ProductionService } from '../services/production.service';
import { createLogger } from '../utils/logger';

const logger = createLogger('ProductionController');

/**
 * Production controller for handling production planning and scheduling requests
 */
export class ProductionController {
  private productionService: ProductionService;
  
  constructor(pool: Pool) {
    this.productionService = new ProductionService(pool);
  }
  
  /**
   * Create a new production schedule
   */
  createProductionSchedule = async (req: Request, res: Response): Promise<void> => {
    try {
      const tenantId = req.user?.tenantId;
      
      if (!tenantId) {
        res.status(401).json({ error: 'Tenant ID not found in request' });
        return;
      }
      
      const data: CreateProductionScheduleRequest = {
        ...req.body,
        tenantId,
        deliveryDate: new Date(req.body.deliveryDate),
        preferredStartTime: req.body.preferredStartTime ? new Date(req.body.preferredStartTime) : undefined
      };
      
      const schedule = await this.productionService.createProductionSchedule(data);
      
      res.status(201).json(schedule);
    } catch (error) {
      logger.error('Error in createProductionSchedule', { error, body: req.body });
      
      if (error instanceof ValidationError) {
        res.status(400).json({ error: error.message });
      } else {
        res.status(500).json({ error: 'Internal server error' });
      }
    }
  };
  
  /**
   * Update a production schedule
   */
  updateProductionSchedule = async (req: Request, res: Response): Promise<void> => {
    try {
      const { id } = req.params;
      const tenantId = req.user?.tenantId;
      
      if (!tenantId) {
        res.status(401).json({ error: 'Tenant ID not found in request' });
        return;
      }
      
      const data: UpdateProductionScheduleRequest = {
        ...req.body,
        scheduledStartTime: req.body.scheduledStartTime ? new Date(req.body.scheduledStartTime) : undefined,
        scheduledEndTime: req.body.scheduledEndTime ? new Date(req.body.scheduledEndTime) : undefined,
        actualStartTime: req.body.actualStartTime ? new Date(req.body.actualStartTime) : undefined,
        actualEndTime: req.body.actualEndTime ? new Date(req.body.actualEndTime) : undefined
      };
      
      const schedule = await this.productionService.updateProductionSchedule(id, data, tenantId);
      
      res.json(schedule);
    } catch (error) {
      logger.error('Error in updateProductionSchedule', { error, id: req.params.id, body: req.body });
      
      if (error instanceof ValidationError) {
        res.status(400).json({ error: error.message });
      } else if (error instanceof NotFoundError) {
        res.status(404).json({ error: error.message });
      } else {
        res.status(500).json({ error: 'Internal server error' });
      }
    }
  };
  
  /**
   * Get a production schedule by ID
   */
  getProductionSchedule = async (req: Request, res: Response): Promise<void> => {
    try {
      const { id } = req.params;
      const tenantId = req.user?.tenantId;
      
      if (!tenantId) {
        res.status(401).json({ error: 'Tenant ID not found in request' });
        return;
      }
      
      const schedule = await this.productionService.getProductionSchedule(id, tenantId);
      
      res.json(schedule);
    } catch (error) {
      logger.error('Error in getProductionSchedule', { error, id: req.params.id });
      
      if (error instanceof NotFoundError) {
        res.status(404).json({ error: error.message });
      } else {
        res.status(500).json({ error: 'Internal server error' });
      }
    }
  };
  
  /**
   * Search production schedules
   */
  searchProductionSchedules = async (req: Request, res: Response): Promise<void> => {
    try {
      const tenantId = req.user?.tenantId;
      
      if (!tenantId) {
        res.status(401).json({ error: 'Tenant ID not found in request' });
        return;
      }
      
      const params: ProductionScheduleSearchParams = {
        query: req.query.query as string,
        orderId: req.query.orderId as string,
        recipeId: req.query.recipeId as string,
        status: req.query.status as any,
        priority: req.query.priority as any,
        assignedUserId: req.query.assignedUserId as string,
        hasConflicts: req.query.hasConflicts === 'true',
        sortBy: req.query.sortBy as any,
        sortDirection: req.query.sortDirection as any,
        pagination: {
          page: parseInt(req.query.page as string) || 1,
          limit: parseInt(req.query.limit as string) || 20
        }
      };
      
      // Parse date ranges
      if (req.query.dateRangeStart && req.query.dateRangeEnd) {
        params.dateRange = {
          start: new Date(req.query.dateRangeStart as string),
          end: new Date(req.query.dateRangeEnd as string)
        };
      }
      
      if (req.query.deliveryDateRangeStart && req.query.deliveryDateRangeEnd) {
        params.deliveryDateRange = {
          start: new Date(req.query.deliveryDateRangeStart as string),
          end: new Date(req.query.deliveryDateRangeEnd as string)
        };
      }
      
      const result = await this.productionService.searchProductionSchedules(params, tenantId);
      
      res.json(result);
    } catch (error) {
      logger.error('Error in searchProductionSchedules', { error, query: req.query });
      
      if (error instanceof ValidationError) {
        res.status(400).json({ error: error.message });
      } else {
        res.status(500).json({ error: 'Internal server error' });
      }
    }
  };
  
  /**
   * Check production capacity
   */
  checkProductionCapacity = async (req: Request, res: Response): Promise<void> => {
    try {
      const tenantId = req.user?.tenantId;
      
      if (!tenantId) {
        res.status(401).json({ error: 'Tenant ID not found in request' });
        return;
      }
      
      const data: ProductionCapacityCheckRequest = {
        ...req.body,
        tenantId,
        startTime: new Date(req.body.startTime),
        endTime: new Date(req.body.endTime)
      };
      
      const result = await this.productionService.checkProductionCapacity(data);
      
      res.json(result);
    } catch (error) {
      logger.error('Error in checkProductionCapacity', { error, body: req.body });
      
      if (error instanceof ValidationError) {
        res.status(400).json({ error: error.message });
      } else {
        res.status(500).json({ error: 'Internal server error' });
      }
    }
  };
  
  /**
   * Allocate ingredients for production schedule
   */
  allocateIngredients = async (req: Request, res: Response): Promise<void> => {
    try {
      const tenantId = req.user?.tenantId;
      
      if (!tenantId) {
        res.status(401).json({ error: 'Tenant ID not found in request' });
        return;
      }
      
      const data: AllocateIngredientsRequest = {
        ...req.body,
        tenantId
      };
      
      const result = await this.productionService.allocateIngredients(data);
      
      res.json(result);
    } catch (error) {
      logger.error('Error in allocateIngredients', { error, body: req.body });
      
      if (error instanceof ValidationError) {
        res.status(400).json({ error: error.message });
      } else {
        res.status(500).json({ error: 'Internal server error' });
      }
    }
  };
  
  /**
   * Start production for a schedule
   */
  startProduction = async (req: Request, res: Response): Promise<void> => {
    try {
      const { id } = req.params;
      const tenantId = req.user?.tenantId;
      const userId = req.user?.userId;
      
      if (!tenantId) {
        res.status(401).json({ error: 'Tenant ID not found in request' });
        return;
      }
      
      const schedule = await this.productionService.startProduction(id, tenantId, userId);
      
      res.json(schedule);
    } catch (error) {
      logger.error('Error in startProduction', { error, id: req.params.id });
      
      if (error instanceof NotFoundError) {
        res.status(404).json({ error: error.message });
      } else if (error instanceof BusinessLogicError) {
        res.status(400).json({ error: error.message });
      } else {
        res.status(500).json({ error: 'Internal server error' });
      }
    }
  };
  
  /**
   * Complete production for a schedule
   */
  completeProduction = async (req: Request, res: Response): Promise<void> => {
    try {
      const { id } = req.params;
      const tenantId = req.user?.tenantId;
      const userId = req.user?.userId;
      const { notes } = req.body;
      
      if (!tenantId) {
        res.status(401).json({ error: 'Tenant ID not found in request' });
        return;
      }
      
      const schedule = await this.productionService.completeProduction(id, tenantId, userId, notes);
      
      res.json(schedule);
    } catch (error) {
      logger.error('Error in completeProduction', { error, id: req.params.id });
      
      if (error instanceof NotFoundError) {
        res.status(404).json({ error: error.message });
      } else if (error instanceof BusinessLogicError) {
        res.status(400).json({ error: error.message });
      } else {
        res.status(500).json({ error: 'Internal server error' });
      }
    }
  };
  
  /**
   * Get production dashboard
   */
  getProductionDashboard = async (req: Request, res: Response): Promise<void> => {
    try {
      const tenantId = req.user?.tenantId;
      
      if (!tenantId) {
        res.status(401).json({ error: 'Tenant ID not found in request' });
        return;
      }
      
      const date = req.query.date ? new Date(req.query.date as string) : new Date();
      
      const dashboard = await this.productionService.getProductionDashboard(tenantId, date);
      
      res.json(dashboard);
    } catch (error) {
      logger.error('Error in getProductionDashboard', { error, query: req.query });
      res.status(500).json({ error: 'Internal server error' });
    }
  };
  
  /**
   * Optimize production schedule
   */
  optimizeProductionSchedule = async (req: Request, res: Response): Promise<void> => {
    try {
      const tenantId = req.user?.tenantId;
      
      if (!tenantId) {
        res.status(401).json({ error: 'Tenant ID not found in request' });
        return;
      }
      
      const data: OptimizeScheduleRequest = {
        ...req.body,
        tenantId,
        dateRange: {
          start: new Date(req.body.dateRange.start),
          end: new Date(req.body.dateRange.end)
        }
      };
      
      const result = await this.productionService.optimizeProductionSchedule(data);
      
      res.json(result);
    } catch (error) {
      logger.error('Error in optimizeProductionSchedule', { error, body: req.body });
      
      if (error instanceof ValidationError) {
        res.status(400).json({ error: error.message });
      } else {
        res.status(500).json({ error: 'Internal server error' });
      }
    }
  };
  
  /**
   * Generate production report
   */
  generateProductionReport = async (req: Request, res: Response): Promise<void> => {
    try {
      const tenantId = req.user?.tenantId;
      
      if (!tenantId) {
        res.status(401).json({ error: 'Tenant ID not found in request' });
        return;
      }
      
      const data: ProductionReportRequest = {
        ...req.body,
        tenantId,
        dateRange: {
          start: new Date(req.body.dateRange.start),
          end: new Date(req.body.dateRange.end)
        }
      };
      
      const report = await this.productionService.generateProductionReport(data);
      
      res.json(report);
    } catch (error) {
      logger.error('Error in generateProductionReport', { error, body: req.body });
      
      if (error instanceof ValidationError) {
        res.status(400).json({ error: error.message });
      } else {
        res.status(500).json({ error: 'Internal server error' });
      }
    }
  };
  
  /**
   * Delete a production schedule
   */
  deleteProductionSchedule = async (req: Request, res: Response): Promise<void> => {
    try {
      const { id } = req.params;
      const tenantId = req.user?.tenantId;
      
      if (!tenantId) {
        res.status(401).json({ error: 'Tenant ID not found in request' });
        return;
      }
      
      // Get the schedule first to check if it can be deleted
      const schedule = await this.productionService.getProductionSchedule(id, tenantId);
      
      if (schedule.status === 'in_progress') {
        res.status(400).json({ error: 'Cannot delete production schedule that is in progress' });
        return;
      }
      
      // Update status to cancelled instead of deleting
      await this.productionService.updateProductionSchedule(id, { status: 'cancelled' as any }, tenantId);
      
      res.status(204).send();
    } catch (error) {
      logger.error('Error in deleteProductionSchedule', { error, id: req.params.id });
      
      if (error instanceof NotFoundError) {
        res.status(404).json({ error: error.message });
      } else {
        res.status(500).json({ error: 'Internal server error' });
      }
    }
  };
}