import request from 'supertest';
import { Pool } from 'pg';
import express from 'express';
import {
  ProductionStatus,
  ProductionPriority,
  CapacityUnit,
  OptimizationGoal
} from '@bakery-crm-erp/shared';
import { ProductionController } from '../controllers/production.controller';
import { setupTestDatabase, cleanupTestDatabase, createTestTenant, createTestUser, createTestCustomer, createTestRecipe, createTestOrder, createTestInventoryItem, generateTestJWT } from './setup';

describe('Production API', () => {
  let app: express.Application;
  let pool: Pool;
  let productionController: ProductionController;
  let testTenantId: string;
  let testUserId: string;
  let testCustomerId: string;
  let testRecipeId: string;
  let testOrderId: string;
  let testInventoryItemId: string;
  let authToken: string;

  beforeAll(async () => {
    pool = await setupTestDatabase();
    productionController = new ProductionController(pool);

    // Setup Express app
    app = express();
    app.use(express.json());

    // Mock authentication middleware
    app.use((req, res, next) => {
      req.user = {
        userId: testUserId,
        tenantId: testTenantId,
        role: 'owner' as any,
        permissions: []
      };
      next();
    });

    // Setup routes
    app.post('/production/schedules', productionController.createProductionSchedule);
    app.get('/production/schedules/search', productionController.searchProductionSchedules);
    app.get('/production/schedules/:id', productionController.getProductionSchedule);
    app.put('/production/schedules/:id', productionController.updateProductionSchedule);
    app.delete('/production/schedules/:id', productionController.deleteProductionSchedule);
    app.post('/production/schedules/:id/start', productionController.startProduction);
    app.post('/production/schedules/:id/complete', productionController.completeProduction);
    app.post('/production/capacity/check', productionController.checkProductionCapacity);
    app.post('/production/ingredients/allocate', productionController.allocateIngredients);
    app.get('/production/dashboard', productionController.getProductionDashboard);
    app.post('/production/optimize', productionController.optimizeProductionSchedule);
    app.post('/production/reports', productionController.generateProductionReport);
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
    authToken = generateTestJWT(testUserId, testTenantId);

    // Create production capacity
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

  describe('POST /production/schedules', () => {
    it('should create a production schedule', async () => {
      const scheduleData = {
        orderId: testOrderId,
        recipeId: testRecipeId,
        quantity: 5,
        priority: ProductionPriority.NORMAL,
        deliveryDate: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
        notes: 'Test production schedule'
      };

      const response = await request(app)
        .post('/production/schedules')
        .send(scheduleData)
        .expect(201);

      expect(response.body).toBeDefined();
      expect(response.body.id).toBeDefined();
      expect(response.body.orderId).toBe(testOrderId);
      expect(response.body.recipeId).toBe(testRecipeId);
      expect(response.body.quantity).toBe(5);
      expect(response.body.status).toBe(ProductionStatus.PLANNED);
      expect(response.body.priority).toBe(ProductionPriority.NORMAL);
      expect(response.body.notes).toBe('Test production schedule');
    });

    it('should return 400 for invalid data', async () => {
      const scheduleData = {
        orderId: testOrderId,
        recipeId: testRecipeId,
        // Missing quantity
        deliveryDate: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString()
      };

      await request(app)
        .post('/production/schedules')
        .send(scheduleData)
        .expect(400);
    });

    it('should return 400 for past delivery date', async () => {
      const scheduleData = {
        orderId: testOrderId,
        recipeId: testRecipeId,
        quantity: 1,
        deliveryDate: new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString() // Yesterday
      };

      await request(app)
        .post('/production/schedules')
        .send(scheduleData)
        .expect(400);
    });
  });

  describe('GET /production/schedules/search', () => {
    let scheduleId1: string;
    let scheduleId2: string;

    beforeEach(async () => {
      // Create test schedules
      const schedule1Data = {
        orderId: testOrderId,
        recipeId: testRecipeId,
        quantity: 2,
        priority: ProductionPriority.HIGH,
        deliveryDate: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString()
      };

      const schedule2Data = {
        orderId: testOrderId,
        recipeId: testRecipeId,
        quantity: 3,
        priority: ProductionPriority.LOW,
        deliveryDate: new Date(Date.now() + 48 * 60 * 60 * 1000).toISOString()
      };

      const response1 = await request(app)
        .post('/production/schedules')
        .send(schedule1Data);
      scheduleId1 = response1.body.id;

      const response2 = await request(app)
        .post('/production/schedules')
        .send(schedule2Data);
      scheduleId2 = response2.body.id;
    });

    it('should search all schedules', async () => {
      const response = await request(app)
        .get('/production/schedules/search')
        .expect(200);

      expect(response.body.data).toBeDefined();
      expect(response.body.data.length).toBe(2);
      expect(response.body.total).toBe(2);
    });

    it('should filter by priority', async () => {
      const response = await request(app)
        .get('/production/schedules/search')
        .query({ priority: ProductionPriority.HIGH })
        .expect(200);

      expect(response.body.data.length).toBe(1);
      expect(response.body.data[0].priority).toBe(ProductionPriority.HIGH);
    });

    it('should filter by status', async () => {
      // Update one schedule status first
      await request(app)
        .put(`/production/schedules/${scheduleId1}`)
        .send({ status: ProductionStatus.IN_PROGRESS });

      const response = await request(app)
        .get('/production/schedules/search')
        .query({ status: ProductionStatus.IN_PROGRESS })
        .expect(200);

      expect(response.body.data.length).toBe(1);
      expect(response.body.data[0].status).toBe(ProductionStatus.IN_PROGRESS);
    });

    it('should support pagination', async () => {
      const response = await request(app)
        .get('/production/schedules/search')
        .query({ page: 1, limit: 1 })
        .expect(200);

      expect(response.body.data.length).toBe(1);
      expect(response.body.total).toBe(2);
      expect(response.body.totalPages).toBe(2);
    });

    it('should return 400 for invalid pagination', async () => {
      await request(app)
        .get('/production/schedules/search')
        .query({ page: 0, limit: 10 })
        .expect(400);
    });
  });

  describe('GET /production/schedules/:id', () => {
    let scheduleId: string;

    beforeEach(async () => {
      const scheduleData = {
        orderId: testOrderId,
        recipeId: testRecipeId,
        quantity: 2,
        deliveryDate: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString()
      };

      const response = await request(app)
        .post('/production/schedules')
        .send(scheduleData);
      scheduleId = response.body.id;
    });

    it('should get production schedule by ID', async () => {
      const response = await request(app)
        .get(`/production/schedules/${scheduleId}`)
        .expect(200);

      expect(response.body).toBeDefined();
      expect(response.body.id).toBe(scheduleId);
      expect(response.body.ingredients).toBeDefined();
      expect(response.body.conflicts).toBeDefined();
    });

    it('should return 404 for non-existent schedule', async () => {
      await request(app)
        .get('/production/schedules/non-existent-id')
        .expect(404);
    });
  });

  describe('PUT /production/schedules/:id', () => {
    let scheduleId: string;

    beforeEach(async () => {
      const scheduleData = {
        orderId: testOrderId,
        recipeId: testRecipeId,
        quantity: 2,
        deliveryDate: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString()
      };

      const response = await request(app)
        .post('/production/schedules')
        .send(scheduleData);
      scheduleId = response.body.id;
    });

    it('should update production schedule', async () => {
      const updateData = {
        status: ProductionStatus.IN_PROGRESS,
        priority: ProductionPriority.HIGH,
        notes: 'Updated notes'
      };

      const response = await request(app)
        .put(`/production/schedules/${scheduleId}`)
        .send(updateData)
        .expect(200);

      expect(response.body.status).toBe(ProductionStatus.IN_PROGRESS);
      expect(response.body.priority).toBe(ProductionPriority.HIGH);
      expect(response.body.notes).toBe('Updated notes');
    });

    it('should return 400 for invalid time range', async () => {
      const updateData = {
        scheduledStartTime: new Date(Date.now() + 3 * 60 * 60 * 1000).toISOString(),
        scheduledEndTime: new Date(Date.now() + 60 * 60 * 1000).toISOString() // Before start
      };

      await request(app)
        .put(`/production/schedules/${scheduleId}`)
        .send(updateData)
        .expect(400);
    });

    it('should return 404 for non-existent schedule', async () => {
      const updateData = {
        status: ProductionStatus.COMPLETED
      };

      await request(app)
        .put('/production/schedules/non-existent-id')
        .send(updateData)
        .expect(404);
    });
  });

  describe('POST /production/schedules/:id/start', () => {
    let scheduleId: string;

    beforeEach(async () => {
      const scheduleData = {
        orderId: testOrderId,
        recipeId: testRecipeId,
        quantity: 1,
        deliveryDate: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString()
      };

      const response = await request(app)
        .post('/production/schedules')
        .send(scheduleData);
      scheduleId = response.body.id;

      // Allocate ingredients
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

    it('should start production', async () => {
      const response = await request(app)
        .post(`/production/schedules/${scheduleId}/start`)
        .expect(200);

      expect(response.body.status).toBe(ProductionStatus.IN_PROGRESS);
      expect(response.body.actualStartTime).toBeDefined();
    });

    it('should return 400 for non-planned schedule', async () => {
      // Update schedule to in progress first
      await request(app)
        .put(`/production/schedules/${scheduleId}`)
        .send({ status: ProductionStatus.IN_PROGRESS });

      await request(app)
        .post(`/production/schedules/${scheduleId}/start`)
        .expect(400);
    });

    it('should return 404 for non-existent schedule', async () => {
      await request(app)
        .post('/production/schedules/non-existent-id/start')
        .expect(404);
    });
  });

  describe('POST /production/schedules/:id/complete', () => {
    let scheduleId: string;

    beforeEach(async () => {
      const scheduleData = {
        orderId: testOrderId,
        recipeId: testRecipeId,
        quantity: 1,
        deliveryDate: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString()
      };

      const response = await request(app)
        .post('/production/schedules')
        .send(scheduleData);
      scheduleId = response.body.id;

      // Set schedule to in progress
      await request(app)
        .put(`/production/schedules/${scheduleId}`)
        .send({ status: ProductionStatus.IN_PROGRESS });
    });

    it('should complete production', async () => {
      const completionData = {
        notes: 'Production completed successfully'
      };

      const response = await request(app)
        .post(`/production/schedules/${scheduleId}/complete`)
        .send(completionData)
        .expect(200);

      expect(response.body.status).toBe(ProductionStatus.COMPLETED);
      expect(response.body.actualEndTime).toBeDefined();
      expect(response.body.notes).toBe('Production completed successfully');
    });

    it('should return 400 for non-in-progress schedule', async () => {
      // Update schedule back to planned
      await request(app)
        .put(`/production/schedules/${scheduleId}`)
        .send({ status: ProductionStatus.PLANNED });

      await request(app)
        .post(`/production/schedules/${scheduleId}/complete`)
        .expect(400);
    });
  });

  describe('POST /production/capacity/check', () => {
    it('should check production capacity', async () => {
      const capacityData = {
        startTime: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
        endTime: new Date(Date.now() + 3 * 60 * 60 * 1000).toISOString(),
        requiredCapacity: 5,
        unit: CapacityUnit.BATCHES
      };

      const response = await request(app)
        .post('/production/capacity/check')
        .send(capacityData)
        .expect(200);

      expect(response.body.available).toBeDefined();
      expect(response.body.totalCapacity).toBeGreaterThan(0);
      expect(response.body.usedCapacity).toBeGreaterThanOrEqual(0);
      expect(response.body.availableCapacity).toBeGreaterThanOrEqual(0);
    });

    it('should return 400 for invalid time range', async () => {
      const capacityData = {
        startTime: new Date(Date.now() + 3 * 60 * 60 * 1000).toISOString(),
        endTime: new Date(Date.now() + 60 * 60 * 1000).toISOString(), // Before start
        requiredCapacity: 5,
        unit: CapacityUnit.BATCHES
      };

      await request(app)
        .post('/production/capacity/check')
        .send(capacityData)
        .expect(400);
    });

    it('should return 400 for missing required fields', async () => {
      const capacityData = {
        startTime: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
        endTime: new Date(Date.now() + 3 * 60 * 60 * 1000).toISOString(),
        // Missing requiredCapacity
        unit: CapacityUnit.BATCHES
      };

      await request(app)
        .post('/production/capacity/check')
        .send(capacityData)
        .expect(400);
    });
  });

  describe('POST /production/ingredients/allocate', () => {
    let scheduleId: string;

    beforeEach(async () => {
      const scheduleData = {
        orderId: testOrderId,
        recipeId: testRecipeId,
        quantity: 2,
        deliveryDate: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString()
      };

      const response = await request(app)
        .post('/production/schedules')
        .send(scheduleData);
      scheduleId = response.body.id;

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

    it('should allocate ingredients', async () => {
      const allocationData = {
        productionScheduleId: scheduleId,
        ingredients: [
          {
            inventoryItemId: testInventoryItemId,
            requiredQuantity: 10
          }
        ]
      };

      const response = await request(app)
        .post('/production/ingredients/allocate')
        .send(allocationData)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.allocatedIngredients).toBeDefined();
      expect(response.body.allocatedIngredients.length).toBe(1);
    });

    it('should return 400 for empty ingredients', async () => {
      const allocationData = {
        productionScheduleId: scheduleId,
        ingredients: []
      };

      await request(app)
        .post('/production/ingredients/allocate')
        .send(allocationData)
        .expect(400);
    });

    it('should return 400 for invalid quantity', async () => {
      const allocationData = {
        productionScheduleId: scheduleId,
        ingredients: [
          {
            inventoryItemId: testInventoryItemId,
            requiredQuantity: 0 // Invalid
          }
        ]
      };

      await request(app)
        .post('/production/ingredients/allocate')
        .send(allocationData)
        .expect(400);
    });
  });

  describe('GET /production/dashboard', () => {
    beforeEach(async () => {
      // Create schedules with different statuses
      const schedules = [
        { status: ProductionStatus.PLANNED },
        { status: ProductionStatus.IN_PROGRESS },
        { status: ProductionStatus.COMPLETED },
        { status: ProductionStatus.DELAYED }
      ];

      for (const scheduleData of schedules) {
        const data = {
          orderId: testOrderId,
          recipeId: testRecipeId,
          quantity: 1,
          deliveryDate: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString()
        };

        const response = await request(app)
          .post('/production/schedules')
          .send(data);

        if (scheduleData.status !== ProductionStatus.PLANNED) {
          await request(app)
            .put(`/production/schedules/${response.body.id}`)
            .send({ status: scheduleData.status });
        }
      }
    });

    it('should get production dashboard', async () => {
      const response = await request(app)
        .get('/production/dashboard')
        .expect(200);

      expect(response.body).toBeDefined();
      expect(response.body.totalScheduledItems).toBe(4);
      expect(response.body.completedItems).toBe(1);
      expect(response.body.inProgressItems).toBe(1);
      expect(response.body.delayedItems).toBe(1);
      expect(response.body.upcomingDeadlines).toBeDefined();
      expect(response.body.ingredientAllocations).toBeDefined();
    });

    it('should get dashboard for specific date', async () => {
      const specificDate = new Date().toISOString();

      const response = await request(app)
        .get('/production/dashboard')
        .query({ date: specificDate })
        .expect(200);

      expect(new Date(response.body.date)).toEqual(new Date(specificDate));
    });
  });

  describe('POST /production/optimize', () => {
    beforeEach(async () => {
      // Create multiple schedules for optimization
      const schedules = [
        { priority: ProductionPriority.HIGH, quantity: 2 },
        { priority: ProductionPriority.LOW, quantity: 3 },
        { priority: ProductionPriority.NORMAL, quantity: 1 }
      ];

      for (const scheduleData of schedules) {
        const data = {
          orderId: testOrderId,
          recipeId: testRecipeId,
          quantity: scheduleData.quantity,
          priority: scheduleData.priority,
          deliveryDate: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString()
        };

        await request(app)
          .post('/production/schedules')
          .send(data);
      }
    });

    it('should optimize production schedule', async () => {
      const optimizationData = {
        dateRange: {
          start: new Date().toISOString(),
          end: new Date(Date.now() + 48 * 60 * 60 * 1000).toISOString()
        },
        optimizationGoals: [OptimizationGoal.MINIMIZE_DELAYS]
      };

      const response = await request(app)
        .post('/production/optimize')
        .send(optimizationData)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.optimizedSchedules).toBeDefined();
      expect(response.body.optimizedSchedules.length).toBe(3);
      expect(response.body.improvements).toBeDefined();
      
      // Check that schedules are sorted by priority (HIGH first)
      expect(response.body.optimizedSchedules[0].priority).toBe(ProductionPriority.HIGH);
    });
  });

  describe('POST /production/reports', () => {
    beforeEach(async () => {
      // Create schedules for report
      const schedules = [
        { status: ProductionStatus.COMPLETED, quantity: 2 },
        { status: ProductionStatus.IN_PROGRESS, quantity: 1 },
        { status: ProductionStatus.DELAYED, quantity: 3 }
      ];

      for (const scheduleData of schedules) {
        const data = {
          orderId: testOrderId,
          recipeId: testRecipeId,
          quantity: scheduleData.quantity,
          deliveryDate: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString()
        };

        const response = await request(app)
          .post('/production/schedules')
          .send(data);

        if (scheduleData.status !== ProductionStatus.PLANNED) {
          await request(app)
            .put(`/production/schedules/${response.body.id}`)
            .send({ status: scheduleData.status });
        }
      }
    });

    it('should generate production report', async () => {
      const reportData = {
        reportType: 'daily',
        dateRange: {
          start: new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString(),
          end: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString()
        }
      };

      const response = await request(app)
        .post('/production/reports')
        .send(reportData)
        .expect(200);

      expect(response.body).toBeDefined();
      expect(response.body.reportType).toBe('daily');
      expect(response.body.summary).toBeDefined();
      expect(response.body.summary.totalScheduledItems).toBe(3);
      expect(response.body.summary.completedItems).toBe(1);
      expect(response.body.dailyBreakdown).toBeDefined();
      expect(response.body.topRecipes).toBeDefined();
      expect(response.body.conflicts).toBeDefined();
      expect(response.body.recommendations).toBeDefined();
    });
  });

  describe('DELETE /production/schedules/:id', () => {
    let scheduleId: string;

    beforeEach(async () => {
      const scheduleData = {
        orderId: testOrderId,
        recipeId: testRecipeId,
        quantity: 1,
        deliveryDate: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString()
      };

      const response = await request(app)
        .post('/production/schedules')
        .send(scheduleData);
      scheduleId = response.body.id;
    });

    it('should cancel production schedule', async () => {
      await request(app)
        .delete(`/production/schedules/${scheduleId}`)
        .expect(204);

      // Verify schedule is cancelled
      const response = await request(app)
        .get(`/production/schedules/${scheduleId}`)
        .expect(200);

      expect(response.body.status).toBe('cancelled');
    });

    it('should return 400 for in-progress schedule', async () => {
      // Set schedule to in progress
      await request(app)
        .put(`/production/schedules/${scheduleId}`)
        .send({ status: ProductionStatus.IN_PROGRESS });

      await request(app)
        .delete(`/production/schedules/${scheduleId}`)
        .expect(400);
    });

    it('should return 404 for non-existent schedule', async () => {
      await request(app)
        .delete('/production/schedules/non-existent-id')
        .expect(404);
    });
  });
});