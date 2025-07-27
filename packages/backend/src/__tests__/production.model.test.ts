import { Pool } from 'pg';
import {
  ProductionStatus,
  ProductionPriority,
  ConflictType,
  CapacityUnit,
  CreateProductionScheduleRequest,
  UpdateProductionScheduleRequest,
  ProductionScheduleSearchParams,
  ProductionCapacityCheckRequest,
  AllocateIngredientsRequest
} from '@bakery-crm-erp/shared';
import { ProductionModel } from '../models/production.model';
import { setupTestDatabase, cleanupTestDatabase, createTestTenant, createTestUser, createTestCustomer, createTestRecipe, createTestOrder, createTestInventoryItem } from './setup';

describe('ProductionModel', () => {
  let pool: Pool;
  let productionModel: ProductionModel;
  let testTenantId: string;
  let testUserId: string;
  let testCustomerId: string;
  let testRecipeId: string;
  let testOrderId: string;
  let testInventoryItemId: string;

  beforeAll(async () => {
    pool = await setupTestDatabase();
    productionModel = new ProductionModel(pool);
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
        deliveryDate: new Date(Date.now() + 24 * 60 * 60 * 1000), // Tomorrow
        notes: 'Test production schedule'
      };

      const schedule = await productionModel.createProductionSchedule(data);

      expect(schedule).toBeDefined();
      expect(schedule.id).toBeDefined();
      expect(schedule.tenantId).toBe(testTenantId);
      expect(schedule.orderId).toBe(testOrderId);
      expect(schedule.recipeId).toBe(testRecipeId);
      expect(schedule.quantity).toBe(5);
      expect(schedule.status).toBe(ProductionStatus.PLANNED);
      expect(schedule.priority).toBe(ProductionPriority.NORMAL);
      expect(schedule.notes).toBe('Test production schedule');
      expect(schedule.ingredients).toBeDefined();
      expect(schedule.ingredients.length).toBeGreaterThan(0);
      expect(schedule.conflicts).toBeDefined();
    });

    it('should create production schedule with preferred start time', async () => {
      const preferredStartTime = new Date(Date.now() + 2 * 60 * 60 * 1000); // 2 hours from now
      const data: CreateProductionScheduleRequest = {
        tenantId: testTenantId,
        orderId: testOrderId,
        recipeId: testRecipeId,
        quantity: 3,
        preferredStartTime,
        deliveryDate: new Date(Date.now() + 24 * 60 * 60 * 1000)
      };

      const schedule = await productionModel.createProductionSchedule(data);

      expect(schedule.scheduledStartTime).toEqual(preferredStartTime);
    });

    it('should assign user if provided', async () => {
      const data: CreateProductionScheduleRequest = {
        tenantId: testTenantId,
        orderId: testOrderId,
        recipeId: testRecipeId,
        quantity: 2,
        assignedUserId: testUserId,
        deliveryDate: new Date(Date.now() + 24 * 60 * 60 * 1000)
      };

      const schedule = await productionModel.createProductionSchedule(data);

      expect(schedule.assignedUserId).toBe(testUserId);
      expect(schedule.assignedUserName).toBeDefined();
    });

    it('should throw error for non-existent recipe', async () => {
      const data: CreateProductionScheduleRequest = {
        tenantId: testTenantId,
        orderId: testOrderId,
        recipeId: 'non-existent-recipe-id',
        quantity: 1,
        deliveryDate: new Date(Date.now() + 24 * 60 * 60 * 1000)
      };

      await expect(productionModel.createProductionSchedule(data)).rejects.toThrow();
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

      const schedule = await productionModel.createProductionSchedule(data);
      scheduleId = schedule.id;
    });

    it('should update production schedule status', async () => {
      const updateData: UpdateProductionScheduleRequest = {
        status: ProductionStatus.IN_PROGRESS
      };

      const updatedSchedule = await productionModel.updateProductionSchedule(scheduleId, updateData, testTenantId);

      expect(updatedSchedule.status).toBe(ProductionStatus.IN_PROGRESS);
    });

    it('should update production schedule priority', async () => {
      const updateData: UpdateProductionScheduleRequest = {
        priority: ProductionPriority.HIGH
      };

      const updatedSchedule = await productionModel.updateProductionSchedule(scheduleId, updateData, testTenantId);

      expect(updatedSchedule.priority).toBe(ProductionPriority.HIGH);
    });

    it('should update scheduled times', async () => {
      const newStartTime = new Date(Date.now() + 60 * 60 * 1000); // 1 hour from now
      const newEndTime = new Date(Date.now() + 3 * 60 * 60 * 1000); // 3 hours from now

      const updateData: UpdateProductionScheduleRequest = {
        scheduledStartTime: newStartTime,
        scheduledEndTime: newEndTime
      };

      const updatedSchedule = await productionModel.updateProductionSchedule(scheduleId, updateData, testTenantId);

      expect(updatedSchedule.scheduledStartTime).toEqual(newStartTime);
      expect(updatedSchedule.scheduledEndTime).toEqual(newEndTime);
    });

    it('should update actual times and calculate duration', async () => {
      const actualStartTime = new Date(Date.now() - 2 * 60 * 60 * 1000); // 2 hours ago
      const actualEndTime = new Date(Date.now() - 60 * 60 * 1000); // 1 hour ago

      const updateData: UpdateProductionScheduleRequest = {
        actualStartTime,
        actualEndTime
      };

      const updatedSchedule = await productionModel.updateProductionSchedule(scheduleId, updateData, testTenantId);

      expect(updatedSchedule.actualStartTime).toEqual(actualStartTime);
      expect(updatedSchedule.actualEndTime).toEqual(actualEndTime);
      expect(updatedSchedule.actualDuration).toBe(60); // 60 minutes
    });

    it('should update assigned user', async () => {
      const updateData: UpdateProductionScheduleRequest = {
        assignedUserId: testUserId
      };

      const updatedSchedule = await productionModel.updateProductionSchedule(scheduleId, updateData, testTenantId);

      expect(updatedSchedule.assignedUserId).toBe(testUserId);
      expect(updatedSchedule.assignedUserName).toBeDefined();
    });

    it('should throw error for non-existent schedule', async () => {
      const updateData: UpdateProductionScheduleRequest = {
        status: ProductionStatus.COMPLETED
      };

      await expect(
        productionModel.updateProductionSchedule('non-existent-id', updateData, testTenantId)
      ).rejects.toThrow();
    });
  });

  describe('getProductionScheduleWithDetails', () => {
    let scheduleId: string;

    beforeEach(async () => {
      const data: CreateProductionScheduleRequest = {
        tenantId: testTenantId,
        orderId: testOrderId,
        recipeId: testRecipeId,
        quantity: 2,
        deliveryDate: new Date(Date.now() + 24 * 60 * 60 * 1000)
      };

      const schedule = await productionModel.createProductionSchedule(data);
      scheduleId = schedule.id;
    });

    it('should get production schedule with all details', async () => {
      const schedule = await productionModel.getProductionScheduleWithDetails(scheduleId, testTenantId);

      expect(schedule).toBeDefined();
      expect(schedule.id).toBe(scheduleId);
      expect(schedule.ingredients).toBeDefined();
      expect(schedule.ingredients.length).toBeGreaterThan(0);
      expect(schedule.conflicts).toBeDefined();
    });

    it('should throw error for non-existent schedule', async () => {
      await expect(
        productionModel.getProductionScheduleWithDetails('non-existent-id', testTenantId)
      ).rejects.toThrow();
    });
  });

  describe('searchProductionSchedules', () => {
    let scheduleId1: string;
    let scheduleId2: string;

    beforeEach(async () => {
      // Create multiple schedules for testing
      const data1: CreateProductionScheduleRequest = {
        tenantId: testTenantId,
        orderId: testOrderId,
        recipeId: testRecipeId,
        quantity: 2,
        priority: ProductionPriority.HIGH,
        deliveryDate: new Date(Date.now() + 24 * 60 * 60 * 1000)
      };

      const data2: CreateProductionScheduleRequest = {
        tenantId: testTenantId,
        orderId: testOrderId,
        recipeId: testRecipeId,
        quantity: 3,
        priority: ProductionPriority.LOW,
        deliveryDate: new Date(Date.now() + 48 * 60 * 60 * 1000)
      };

      const schedule1 = await productionModel.createProductionSchedule(data1);
      const schedule2 = await productionModel.createProductionSchedule(data2);
      scheduleId1 = schedule1.id;
      scheduleId2 = schedule2.id;
    });

    it('should search all schedules without filters', async () => {
      const params: ProductionScheduleSearchParams = {};
      const result = await productionModel.searchProductionSchedules(params, testTenantId);

      expect(result.data).toBeDefined();
      expect(result.data.length).toBe(2);
      expect(result.total).toBe(2);
    });

    it('should filter by status', async () => {
      // Update one schedule to different status
      await productionModel.updateProductionSchedule(scheduleId1, { status: ProductionStatus.IN_PROGRESS }, testTenantId);

      const params: ProductionScheduleSearchParams = {
        status: ProductionStatus.IN_PROGRESS
      };
      const result = await productionModel.searchProductionSchedules(params, testTenantId);

      expect(result.data.length).toBe(1);
      expect(result.data[0].id).toBe(scheduleId1);
    });

    it('should filter by priority', async () => {
      const params: ProductionScheduleSearchParams = {
        priority: ProductionPriority.HIGH
      };
      const result = await productionModel.searchProductionSchedules(params, testTenantId);

      expect(result.data.length).toBe(1);
      expect(result.data[0].priority).toBe(ProductionPriority.HIGH);
    });

    it('should filter by order ID', async () => {
      const params: ProductionScheduleSearchParams = {
        orderId: testOrderId
      };
      const result = await productionModel.searchProductionSchedules(params, testTenantId);

      expect(result.data.length).toBe(2);
    });

    it('should filter by recipe ID', async () => {
      const params: ProductionScheduleSearchParams = {
        recipeId: testRecipeId
      };
      const result = await productionModel.searchProductionSchedules(params, testTenantId);

      expect(result.data.length).toBe(2);
    });

    it('should support pagination', async () => {
      const params: ProductionScheduleSearchParams = {
        pagination: { page: 1, limit: 1 }
      };
      const result = await productionModel.searchProductionSchedules(params, testTenantId);

      expect(result.data.length).toBe(1);
      expect(result.total).toBe(2);
      expect(result.totalPages).toBe(2);
    });

    it('should support sorting', async () => {
      const params: ProductionScheduleSearchParams = {
        sortBy: 'priority',
        sortDirection: 'desc'
      };
      const result = await productionModel.searchProductionSchedules(params, testTenantId);

      expect(result.data.length).toBe(2);
      // HIGH priority should come first when sorting desc
      expect(result.data[0].priority).toBe(ProductionPriority.HIGH);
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

    it('should check available capacity', async () => {
      const data: ProductionCapacityCheckRequest = {
        tenantId: testTenantId,
        startTime: new Date(Date.now() + 60 * 60 * 1000), // 1 hour from now
        endTime: new Date(Date.now() + 3 * 60 * 60 * 1000), // 3 hours from now
        requiredCapacity: 5,
        unit: CapacityUnit.BATCHES
      };

      const result = await productionModel.checkProductionCapacity(data);

      expect(result).toBeDefined();
      expect(result.available).toBe(true);
      expect(result.totalCapacity).toBe(20); // 10 per hour * 2 hours
      expect(result.usedCapacity).toBe(0);
      expect(result.availableCapacity).toBe(20);
    });

    it('should detect capacity conflicts', async () => {
      // Create a schedule that uses capacity
      const scheduleData: CreateProductionScheduleRequest = {
        tenantId: testTenantId,
        orderId: testOrderId,
        recipeId: testRecipeId,
        quantity: 15, // More than available capacity
        preferredStartTime: new Date(Date.now() + 60 * 60 * 1000),
        deliveryDate: new Date(Date.now() + 24 * 60 * 60 * 1000)
      };

      await productionModel.createProductionSchedule(scheduleData);

      const data: ProductionCapacityCheckRequest = {
        tenantId: testTenantId,
        startTime: new Date(Date.now() + 60 * 60 * 1000),
        endTime: new Date(Date.now() + 3 * 60 * 60 * 1000),
        requiredCapacity: 10,
        unit: CapacityUnit.BATCHES
      };

      const result = await productionModel.checkProductionCapacity(data);

      expect(result.available).toBe(false);
      expect(result.conflicts).toBeDefined();
      expect(result.conflicts!.length).toBeGreaterThan(0);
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

      const schedule = await productionModel.createProductionSchedule(data);
      scheduleId = schedule.id;

      // Ensure inventory has sufficient stock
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

      const result = await productionModel.allocateIngredients(data);

      expect(result.success).toBe(true);
      expect(result.allocatedIngredients).toBeDefined();
      expect(result.allocatedIngredients.length).toBe(1);
      expect(result.allocatedIngredients[0].isAllocated).toBe(true);
      expect(result.shortages).toBeUndefined();
    });

    it('should detect ingredient shortages', async () => {
      // Set low stock
      const client = await pool.connect();
      try {
        await client.query('SET LOCAL app.current_tenant_id TO $1', [testTenantId]);
        await client.query(
          'UPDATE inventory_items SET current_stock = 5 WHERE id = $1',
          [testInventoryItemId]
        );
      } finally {
        client.release();
      }

      const data: AllocateIngredientsRequest = {
        tenantId: testTenantId,
        productionScheduleId: scheduleId,
        ingredients: [
          {
            inventoryItemId: testInventoryItemId,
            requiredQuantity: 10 // More than available
          }
        ]
      };

      const result = await productionModel.allocateIngredients(data);

      expect(result.success).toBe(false);
      expect(result.shortages).toBeDefined();
      expect(result.shortages!.length).toBe(1);
      expect(result.shortages![0].shortageQuantity).toBe(5);
    });
  });

  describe('getProductionDashboard', () => {
    beforeEach(async () => {
      // Create multiple schedules with different statuses
      const schedules = [
        {
          quantity: 2,
          status: ProductionStatus.PLANNED
        },
        {
          quantity: 3,
          status: ProductionStatus.IN_PROGRESS
        },
        {
          quantity: 1,
          status: ProductionStatus.COMPLETED
        },
        {
          quantity: 2,
          status: ProductionStatus.DELAYED
        }
      ];

      for (const scheduleData of schedules) {
        const data: CreateProductionScheduleRequest = {
          tenantId: testTenantId,
          orderId: testOrderId,
          recipeId: testRecipeId,
          quantity: scheduleData.quantity,
          deliveryDate: new Date(Date.now() + 24 * 60 * 60 * 1000)
        };

        const schedule = await productionModel.createProductionSchedule(data);
        
        if (scheduleData.status !== ProductionStatus.PLANNED) {
          await productionModel.updateProductionSchedule(
            schedule.id,
            { status: scheduleData.status },
            testTenantId
          );
        }
      }
    });

    it('should get production dashboard data', async () => {
      const dashboard = await productionModel.getProductionDashboard(testTenantId);

      expect(dashboard).toBeDefined();
      expect(dashboard.tenantId).toBe(testTenantId);
      expect(dashboard.totalScheduledItems).toBe(4);
      expect(dashboard.completedItems).toBe(1);
      expect(dashboard.inProgressItems).toBe(1);
      expect(dashboard.delayedItems).toBe(1);
      expect(dashboard.capacityUtilization).toBeGreaterThanOrEqual(0);
      expect(dashboard.upcomingDeadlines).toBeDefined();
      expect(dashboard.ingredientAllocations).toBeDefined();
    });

    it('should get dashboard for specific date', async () => {
      const specificDate = new Date();
      const dashboard = await productionModel.getProductionDashboard(testTenantId, specificDate);

      expect(dashboard.date).toEqual(specificDate);
    });
  });
});