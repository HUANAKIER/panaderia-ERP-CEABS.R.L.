import { Pool } from 'pg';
import {
  ProductionStatus,
  ProductionPriority,
  CreateProductionScheduleRequest,
  UpdateProductionScheduleRequest,
  ProductionScheduleSearchParams,
  ProductionCapacityCheckRequest,
  AllocateIngredientsRequest,
  OptimizeScheduleRequest,
  ProductionReportRequest,
  ValidationError,
  NotFoundError,
  BusinessLogicError,
  CapacityUnit,
  OptimizationGoal
} from '@bakery-crm-erp/shared';
import { ProductionService } from '../services/production.service';
import { setupTestDatabase, cleanupTestDatabase, createTestTenant, createTestUser, createTestCustomer, createTestRecipe, createTestOrder, createTestInventoryItem } from './setup';

describe('ProductionService', () => {
  let pool: Pool;
  let productionService: ProductionService;
  let testTenantId: string;
  let testUserId: string;
  let testCustomerId: string;
  let testRecipeId: string;
  let testOrderId: string;
  let testInventoryItemId: string;

  beforeAll(async () => {
    pool = await setupTestDatabase();
    productionService = new ProductionService(pool);
  });

  afterAll(async () => {
    await cleanupTestDatabase(pool);
  });

  beforeEach(async () => {
    // Create test data
    testTenantId = await createTestTenant(pool);
    testUserId = await createTestUser(pool, testTenantId);
    testCustomerId = await createTestCustomer(pool, testTenantId);
    testInventoryItemId = await createTestInventoryItem(pool, testTenantId);
    testRecipeId = await createTestRecipe(pool, testTenantId, testInventoryItemId);
    testOrderId = await createTestOrder(pool, testTenantId, testCustomerId, testRecipeId);
  });

  afterEach(async () => {
    // Clean up test data
    const client = await pool.connect();
    try {
      await client.query('DELETE FROM production_conflicts');
      await client.query('DELETE FROM production_ingredients');
      await client.query('DELETE FROM production_schedules');
      await client.query('DELETE FROM production_capacities');
      await client.query('DELETE FROM order_items');
      await client.query('DELETE FROM orders');
      await client.query('DELETE FROM recipe_ingredients');
      await client.query('DELETE FROM recipes');
      await client.query('DELETE FROM inventory_items');
      await client.query('DELETE FROM customers');
      await client.query('DELETE FROM users');
      await client.query('DELETE FROM tenants');
    } finally {
      client.release();
    }
  });

  describe('createProductionSchedule', () => {
    it('should create a production schedule successfully', async () => {
      const data: CreateProductionScheduleRequest = {
        tenantId: testTenantId,
        orderId: testOrderId,
        recipeId: testRecipeId,
        quantity: 5,
        priority: ProductionPriority.NORMAL,
        deliveryDate: new Date(Date.now() + 24 * 60 * 60 * 1000),
        notes: 'Test production schedule'
      };

      const schedule = await productionService.createProductionSchedule(data);

      expect(schedule).toBeDefined();
      expect(schedule.id).toBeDefined();
      expect(schedule.tenantId).toBe(testTenantId);
      expect(schedule.orderId).toBe(testOrderId);
      expect(schedule.recipeId).toBe(testRecipeId);
      expect(schedule.quantity).toBe(5);
      expect(schedule.status).toBe(ProductionStatus.PLANNED);
      expect(schedule.priority).toBe(ProductionPriority.NORMAL);
      expect(schedule.notes).toBe('Test production schedule');
    });

    it('should validate required fields', async () => {
      const data = {
        tenantId: testTenantId,
        orderId: testOrderId,
        recipeId: testRecipeId,
        // Missing quantity
        deliveryDate: new Date(Date.now() + 24 * 60 * 60 * 1000)
      } as CreateProductionScheduleRequest;

      await expect(productionService.createProductionSchedule(data)).rejects.toThrow(ValidationError);
    });

    it('should validate delivery date is in future', async () => {
      const data: CreateProductionScheduleRequest = {
        tenantId: testTenantId,
        orderId: testOrderId,
        recipeId: testRecipeId,
        quantity: 1,
        deliveryDate: new Date(Date.now() - 24 * 60 * 60 * 1000) // Yesterday
      };

      await expect(productionService.createProductionSchedule(data)).rejects.toThrow(ValidationError);
    });

    it('should validate preferred start time is before delivery date', async () => {
      const deliveryDate = new Date(Date.now() + 24 * 60 * 60 * 1000);
      const data: CreateProductionScheduleRequest = {
        tenantId: testTenantId,
        orderId: testOrderId,
        recipeId: testRecipeId,
        quantity: 1,
        preferredStartTime: new Date(deliveryDate.getTime() + 60 * 60 * 1000), // After delivery
        deliveryDate
      };

      await expect(productionService.createProductionSchedule(data)).rejects.toThrow(ValidationError);
    });

    it('should validate quantity is positive', async () => {
      const data: CreateProductionScheduleRequest = {
        tenantId: testTenantId,
        orderId: testOrderId,
        recipeId: testRecipeId,
        quantity: 0,
        deliveryDate: new Date(Date.now() + 24 * 60 * 60 * 1000)
      };

      await expect(productionService.createProductionSchedule(data)).rejects.toThrow(ValidationError);
    });
  });

  describe('updateProductionSchedule', () => {
    let scheduleId: string;

    beforeEach(async () => {
      const data: CreateProductionScheduleRequest = {
        tenantId: testTenantId,
        orderId: testOrderId,
        recipeId: testRecipeId,
        quantity: 3,
        deliveryDate: new Date(Date.now() + 24 * 60 * 60 * 1000)
      };

      const schedule = await productionService.createProductionSchedule(data);
      scheduleId = schedule.id;
    });

    it('should update production schedule successfully', async () => {
      const updateData: UpdateProductionScheduleRequest = {
        status: ProductionStatus.IN_PROGRESS,
        priority: ProductionPriority.HIGH,
        notes: 'Updated notes'
      };

      const updatedSchedule = await productionService.updateProductionSchedule(scheduleId, updateData, testTenantId);

      expect(updatedSchedule.status).toBe(ProductionStatus.IN_PROGRESS);
      expect(updatedSchedule.priority).toBe(ProductionPriority.HIGH);
      expect(updatedSchedule.notes).toBe('Updated notes');
    });

    it('should validate scheduled times', async () => {
      const startTime = new Date(Date.now() + 2 * 60 * 60 * 1000);
      const endTime = new Date(Date.now() + 60 * 60 * 1000); // Before start time

      const updateData: UpdateProductionScheduleRequest = {
        scheduledStartTime: startTime,
        scheduledEndTime: endTime
      };

      await expect(
        productionService.updateProductionSchedule(scheduleId, updateData, testTenantId)
      ).rejects.toThrow(ValidationError);
    });

    it('should validate actual times', async () => {
      const startTime = new Date(Date.now() - 60 * 60 * 1000);
      const endTime = new Date(Date.now() - 2 * 60 * 60 * 1000); // Before start time

      const updateData: UpdateProductionScheduleRequest = {
        actualStartTime: startTime,
        actualEndTime: endTime
      };

      await expect(
        productionService.updateProductionSchedule(scheduleId, updateData, testTenantId)
      ).rejects.toThrow(ValidationError);
    });

    it('should throw NotFoundError for non-existent schedule', async () => {
      const updateData: UpdateProductionScheduleRequest = {
        status: ProductionStatus.COMPLETED
      };

      await expect(
        productionService.updateProductionSchedule('non-existent-id', updateData, testTenantId)
      ).rejects.toThrow(NotFoundError);
    });
  });

  describe('getProductionSchedule', () => {
    let scheduleId: string;

    beforeEach(async () => {
      const data: CreateProductionScheduleRequest = {
        tenantId: testTenantId,
        orderId: testOrderId,
        recipeId: testRecipeId,
        quantity: 2,
        deliveryDate: new Date(Date.now() + 24 * 60 * 60 * 1000)
      };

      const schedule = await productionService.createProductionSchedule(data);
      scheduleId = schedule.id;
    });

    it('should get production schedule successfully', async () => {
      const schedule = await productionService.getProductionSchedule(scheduleId, testTenantId);

      expect(schedule).toBeDefined();
      expect(schedule.id).toBe(scheduleId);
      expect(schedule.tenantId).toBe(testTenantId);
    });

    it('should throw NotFoundError for non-existent schedule', async () => {
      await expect(
        productionService.getProductionSchedule('non-existent-id', testTenantId)
      ).rejects.toThrow(NotFoundError);
    });
  });

  describe('searchProductionSchedules', () => {
    beforeEach(async () => {
      // Create multiple schedules for testing
      const schedules = [
        { quantity: 2, priority: ProductionPriority.HIGH },
        { quantity: 3, priority: ProductionPriority.LOW },
        { quantity: 1, priority: ProductionPriority.NORMAL }
      ];

      for (const scheduleData of schedules) {
        const data: CreateProductionScheduleRequest = {
          tenantId: testTenantId,
          orderId: testOrderId,
          recipeId: testRecipeId,
          quantity: scheduleData.quantity,
          priority: scheduleData.priority,
          deliveryDate: new Date(Date.now() + 24 * 60 * 60 * 1000)
        };

        await productionService.createProductionSchedule(data);
      }
    });

    it('should search schedules without filters', async () => {
      const params: ProductionScheduleSearchParams = {};
      const result = await productionService.searchProductionSchedules(params, testTenantId);

      expect(result.data).toBeDefined();
      expect(result.data.length).toBe(3);
      expect(result.total).toBe(3);
    });

    it('should filter by priority', async () => {
      const params: ProductionScheduleSearchParams = {
        priority: ProductionPriority.HIGH
      };
      const result = await productionService.searchProductionSchedules(params, testTenantId);

      expect(result.data.length).toBe(1);
      expect(result.data[0].priority).toBe(ProductionPriority.HIGH);
    });

    it('should validate pagination parameters', async () => {
      const params: ProductionScheduleSearchParams = {
        pagination: { page: 0, limit: 10 } // Invalid page
      };

      await expect(
        productionService.searchProductionSchedules(params, testTenantId)
      ).rejects.toThrow(ValidationError);
    });

    it('should validate date range', async () => {
      const params: ProductionScheduleSearchParams = {
        dateRange: {
          start: new Date(Date.now() + 24 * 60 * 60 * 1000),
          end: new Date(Date.now()) // End before start
        }
      };

      await expect(
        productionService.searchProductionSchedules(params, testTenantId)
      ).rejects.toThrow(ValidationError);
    });
  });

  describe('checkProductionCapacity', () => {
    beforeEach(async () => {
      // Create a production capacity configuration
      const client = await pool.connect();
      try {
        await client.query('SET LOCAL app.current_tenant_id TO $1', [testTenantId]);
        await client.query(
          `INSERT INTO production_capacities (tenant_id, name, max_capacity_per_hour, unit, working_hours)
           VALUES ($1, 'Test Capacity', 10.0, 'batches', '{}')`,
          [testTenantId]
        );
      } finally {
        client.release();
      }
    });

    it('should check capacity successfully', async () => {
      const data: ProductionCapacityCheckRequest = {
        tenantId: testTenantId,
        startTime: new Date(Date.now() + 60 * 60 * 1000),
        endTime: new Date(Date.now() + 3 * 60 * 60 * 1000),
        requiredCapacity: 5,
        unit: CapacityUnit.BATCHES
      };

      const result = await productionService.checkProductionCapacity(data);

      expect(result).toBeDefined();
      expect(result.available).toBe(true);
      expect(result.totalCapacity).toBeGreaterThan(0);
    });

    it('should validate required fields', async () => {
      const data = {
        tenantId: testTenantId,
        startTime: new Date(Date.now() + 60 * 60 * 1000),
        endTime: new Date(Date.now() + 3 * 60 * 60 * 1000),
        // Missing requiredCapacity
        unit: CapacityUnit.BATCHES
      } as ProductionCapacityCheckRequest;

      await expect(productionService.checkProductionCapacity(data)).rejects.toThrow(ValidationError);
    });

    it('should validate time range', async () => {
      const data: ProductionCapacityCheckRequest = {
        tenantId: testTenantId,
        startTime: new Date(Date.now() + 3 * 60 * 60 * 1000),
        endTime: new Date(Date.now() + 60 * 60 * 1000), // End before start
        requiredCapacity: 5,
        unit: CapacityUnit.BATCHES
      };

      await expect(productionService.checkProductionCapacity(data)).rejects.toThrow(ValidationError);
    });

    it('should validate positive capacity', async () => {
      const data: ProductionCapacityCheckRequest = {
        tenantId: testTenantId,
        startTime: new Date(Date.now() + 60 * 60 * 1000),
        endTime: new Date(Date.now() + 3 * 60 * 60 * 1000),
        requiredCapacity: 0, // Invalid
        unit: CapacityUnit.BATCHES
      };

      await expect(productionService.checkProductionCapacity(data)).rejects.toThrow(ValidationError);
    });
  });

  describe('allocateIngredients', () => {
    let scheduleId: string;

    beforeEach(async () => {
      const data: CreateProductionScheduleRequest = {
        tenantId: testTenantId,
        orderId: testOrderId,
        recipeId: testRecipeId,
        quantity: 2,
        deliveryDate: new Date(Date.now() + 24 * 60 * 60 * 1000)
      };

      const schedule = await productionService.createProductionSchedule(data);
      scheduleId = schedule.id;

      // Set sufficient inventory stock
      const client = await pool.connect();
      try {
        await client.query('SET LOCAL app.current_tenant_id TO $1', [testTenantId]);
        await client.query(
          'UPDATE inventory_items SET current_stock = 100 WHERE id = $1',
          [testInventoryItemId]
        );
      } finally {
        client.release();
      }
    });

    it('should allocate ingredients successfully', async () => {
      const data: AllocateIngredientsRequest = {
        tenantId: testTenantId,
        productionScheduleId: scheduleId,
        ingredients: [
          {
            inventoryItemId: testInventoryItemId,
            requiredQuantity: 10
          }
        ]
      };

      const result = await productionService.allocateIngredients(data);

      expect(result.success).toBe(true);
      expect(result.allocatedIngredients).toBeDefined();
      expect(result.allocatedIngredients.length).toBe(1);
    });

    it('should validate required fields', async () => {
      const data = {
        tenantId: testTenantId,
        productionScheduleId: scheduleId,
        ingredients: [] // Empty ingredients
      } as AllocateIngredientsRequest;

      await expect(productionService.allocateIngredients(data)).rejects.toThrow(ValidationError);
    });

    it('should validate ingredient quantities', async () => {
      const data: AllocateIngredientsRequest = {
        tenantId: testTenantId,
        productionScheduleId: scheduleId,
        ingredients: [
          {
            inventoryItemId: testInventoryItemId,
            requiredQuantity: 0 // Invalid quantity
          }
        ]
      };

      await expect(productionService.allocateIngredients(data)).rejects.toThrow(ValidationError);
    });
  });

  describe('startProduction', () => {
    let scheduleId: string;

    beforeEach(async () => {
      const data: CreateProductionScheduleRequest = {
        tenantId: testTenantId,
        orderId: testOrderId,
        recipeId: testRecipeId,
        quantity: 1,
        deliveryDate: new Date(Date.now() + 24 * 60 * 60 * 1000)
      };

      const schedule = await productionService.createProductionSchedule(data);
      scheduleId = schedule.id;

      // Allocate ingredients first
      const client = await pool.connect();
      try {
        await client.query('SET LOCAL app.current_tenant_id TO $1', [testTenantId]);
        await client.query(
          'UPDATE inventory_items SET current_stock = 100 WHERE id = $1',
          [testInventoryItemId]
        );
        await client.query(
          'UPDATE production_ingredients SET allocated_quantity = required_quantity, is_allocated = true WHERE production_schedule_id = $1',
          [scheduleId]
        );
      } finally {
        client.release();
      }
    });

    it('should start production successfully', async () => {
      const updatedSchedule = await productionService.startProduction(scheduleId, testTenantId, testUserId);

      expect(updatedSchedule.status).toBe(ProductionStatus.IN_PROGRESS);
      expect(updatedSchedule.actualStartTime).toBeDefined();
      expect(updatedSchedule.assignedUserId).toBe(testUserId);
    });

    it('should throw error for non-planned schedule', async () => {
      // Update schedule to in progress first
      await productionService.updateProductionSchedule(
        scheduleId,
        { status: ProductionStatus.IN_PROGRESS },
        testTenantId
      );

      await expect(
        productionService.startProduction(scheduleId, testTenantId, testUserId)
      ).rejects.toThrow(BusinessLogicError);
    });

    it('should throw error for unallocated ingredients', async () => {
      // Remove ingredient allocation
      const client = await pool.connect();
      try {
        await client.query('SET LOCAL app.current_tenant_id TO $1', [testTenantId]);
        await client.query(
          'UPDATE production_ingredients SET allocated_quantity = 0, is_allocated = false WHERE production_schedule_id = $1',
          [scheduleId]
        );
      } finally {
        client.release();
      }

      await expect(
        productionService.startProduction(scheduleId, testTenantId, testUserId)
      ).rejects.toThrow(BusinessLogicError);
    });
  });

  describe('completeProduction', () => {
    let scheduleId: string;

    beforeEach(async () => {
      const data: CreateProductionScheduleRequest = {
        tenantId: testTenantId,
        orderId: testOrderId,
        recipeId: testRecipeId,
        quantity: 1,
        deliveryDate: new Date(Date.now() + 24 * 60 * 60 * 1000)
      };

      const schedule = await productionService.createProductionSchedule(data);
      scheduleId = schedule.id;

      // Set schedule to in progress
      await productionService.updateProductionSchedule(
        scheduleId,
        { status: ProductionStatus.IN_PROGRESS },
        testTenantId
      );
    });

    it('should complete production successfully', async () => {
      const completionNotes = 'Production completed successfully';
      const updatedSchedule = await productionService.completeProduction(
        scheduleId,
        testTenantId,
        testUserId,
        completionNotes
      );

      expect(updatedSchedule.status).toBe(ProductionStatus.COMPLETED);
      expect(updatedSchedule.actualEndTime).toBeDefined();
      expect(updatedSchedule.notes).toBe(completionNotes);
    });

    it('should throw error for non-in-progress schedule', async () => {
      // Update schedule back to planned
      await productionService.updateProductionSchedule(
        scheduleId,
        { status: ProductionStatus.PLANNED },
        testTenantId
      );

      await expect(
        productionService.completeProduction(scheduleId, testTenantId, testUserId)
      ).rejects.toThrow(BusinessLogicError);
    });
  });

  describe('getProductionDashboard', () => {
    beforeEach(async () => {
      // Create schedules with different statuses
      const schedules = [
        { status: ProductionStatus.PLANNED },
        { status: ProductionStatus.IN_PROGRESS },
        { status: ProductionStatus.COMPLETED },
        { status: ProductionStatus.DELAYED }
      ];

      for (const scheduleData of schedules) {
        const data: CreateProductionScheduleRequest = {
          tenantId: testTenantId,
          orderId: testOrderId,
          recipeId: testRecipeId,
          quantity: 1,
          deliveryDate: new Date(Date.now() + 24 * 60 * 60 * 1000)
        };

        const schedule = await productionService.createProductionSchedule(data);
        
        if (scheduleData.status !== ProductionStatus.PLANNED) {
          await productionService.updateProductionSchedule(
            schedule.id,
            { status: scheduleData.status },
            testTenantId
          );
        }
      }
    });

    it('should get dashboard data successfully', async () => {
      const dashboard = await productionService.getProductionDashboard(testTenantId);

      expect(dashboard).toBeDefined();
      expect(dashboard.tenantId).toBe(testTenantId);
      expect(dashboard.totalScheduledItems).toBe(4);
      expect(dashboard.completedItems).toBe(1);
      expect(dashboard.inProgressItems).toBe(1);
      expect(dashboard.delayedItems).toBe(1);
      expect(dashboard.upcomingDeadlines).toBeDefined();
      expect(dashboard.ingredientAllocations).toBeDefined();
    });

    it('should get dashboard for specific date', async () => {
      const specificDate = new Date();
      const dashboard = await productionService.getProductionDashboard(testTenantId, specificDate);

      expect(dashboard.date).toEqual(specificDate);
    });
  });

  describe('optimizeProductionSchedule', () => {
    beforeEach(async () => {
      // Create multiple schedules for optimization
      const schedules = [
        { priority: ProductionPriority.HIGH, quantity: 2 },
        { priority: ProductionPriority.LOW, quantity: 3 },
        { priority: ProductionPriority.NORMAL, quantity: 1 }
      ];

      for (const scheduleData of schedules) {
        const data: CreateProductionScheduleRequest = {
          tenantId: testTenantId,
          orderId: testOrderId,
          recipeId: testRecipeId,
          quantity: scheduleData.quantity,
          priority: scheduleData.priority,
          deliveryDate: new Date(Date.now() + 24 * 60 * 60 * 1000)
        };

        await productionService.createProductionSchedule(data);
      }
    });

    it('should optimize schedule successfully', async () => {
      const data: OptimizeScheduleRequest = {
        tenantId: testTenantId,
        dateRange: {
          start: new Date(),
          end: new Date(Date.now() + 48 * 60 * 60 * 1000)
        },
        optimizationGoals: [OptimizationGoal.MINIMIZE_DELAYS]
      };

      const result = await productionService.optimizeProductionSchedule(data);

      expect(result.success).toBe(true);
      expect(result.optimizedSchedules).toBeDefined();
      expect(result.optimizedSchedules.length).toBe(3);
      expect(result.improvements).toBeDefined();
      
      // Check that schedules are sorted by priority (HIGH first)
      expect(result.optimizedSchedules[0].priority).toBe(ProductionPriority.HIGH);
    });
  });

  describe('generateProductionReport', () => {
    beforeEach(async () => {
      // Create schedules for report
      const schedules = [
        { status: ProductionStatus.COMPLETED, quantity: 2 },
        { status: ProductionStatus.IN_PROGRESS, quantity: 1 },
        { status: ProductionStatus.DELAYED, quantity: 3 }
      ];

      for (const scheduleData of schedules) {
        const data: CreateProductionScheduleRequest = {
          tenantId: testTenantId,
          orderId: testOrderId,
          recipeId: testRecipeId,
          quantity: scheduleData.quantity,
          deliveryDate: new Date(Date.now() + 24 * 60 * 60 * 1000)
        };

        const schedule = await productionService.createProductionSchedule(data);
        
        if (scheduleData.status !== ProductionStatus.PLANNED) {
          await productionService.updateProductionSchedule(
            schedule.id,
            { status: scheduleData.status },
            testTenantId
          );
        }
      }
    });

    it('should generate production report successfully', async () => {
      const data: ProductionReportRequest = {
        tenantId: testTenantId,
        reportType: 'daily',
        dateRange: {
          start: new Date(Date.now() - 24 * 60 * 60 * 1000),
          end: new Date(Date.now() + 24 * 60 * 60 * 1000)
        }
      };

      const report = await productionService.generateProductionReport(data);

      expect(report).toBeDefined();
      expect(report.tenantId).toBe(testTenantId);
      expect(report.reportType).toBe('daily');
      expect(report.summary).toBeDefined();
      expect(report.summary.totalScheduledItems).toBe(3);
      expect(report.summary.completedItems).toBe(1);
      expect(report.dailyBreakdown).toBeDefined();
      expect(report.topRecipes).toBeDefined();
      expect(report.conflicts).toBeDefined();
      expect(report.recommendations).toBeDefined();
      expect(report.recommendations.length).toBeGreaterThan(0);
    });
  });
});