import request from 'supertest';
import { app } from '../index';
import { pool, initializeDatabase } from '../utils/database';
import { createMigrationManager } from '../utils/migrations';
import path from 'path';

// Database service mock for testing
class DatabaseService {
  static async runMigrations() {
    try {
      await initializeDatabase();
      const migrationsDir = path.join(__dirname, '../migrations');
      const migrationManager = createMigrationManager(pool, migrationsDir);
      await migrationManager.runMigrations();
    } catch (error) {
      console.warn('Migration failed in test environment:', error);
    }
  }
  
  static async cleanup() {
    try {
      await pool.end();
    } catch (error) {
      console.warn('Database cleanup failed:', error);
    }
  }
}

describe('Comprehensive End-to-End Business Workflows', () => {
  let authToken: string;
  let tenantId: string;
  let customerId: string;
  let recipeId: string;
  let inventoryItemId: string;
  let orderId: string;

  beforeAll(async () => {
    // Setup test database
    await DatabaseService.runMigrations();
    
    // Create test tenant and authenticate
    const tenantResponse = await request(app)
      .post('/api/auth/register')
      .send({
        email: 'bakery@test.com',
        password: 'SecurePass123!',
        businessName: 'Test Bakery',
        ownerName: 'John Baker'
      });
    
    tenantId = tenantResponse.body.tenant.id;
    authToken = tenantResponse.body.token;
  });

  afterAll(async () => {
    await DatabaseService.cleanup();
  });

  describe('Complete Bakery Business Workflow', () => {
    it('should complete full customer order lifecycle', async () => {
      // Step 1: Create customer
      const customerResponse = await request(app)
        .post('/api/customers')
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          personalInfo: {
            firstName: 'Jane',
            lastName: 'Doe',
            email: 'jane@example.com',
            phone: '+1234567890'
          },
          preferences: {
            favoriteProducts: ['croissant', 'sourdough'],
            communicationPreference: 'email'
          },
          allergies: ['nuts']
        });

      expect(customerResponse.status).toBe(201);
      customerId = customerResponse.body.id;

      // Step 2: Create recipe
      const recipeResponse = await request(app)
        .post('/api/recipes')
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          name: 'Classic Croissant',
          ingredients: [
            { name: 'flour', quantity: 500, unit: 'g' },
            { name: 'butter', quantity: 250, unit: 'g' },
            { name: 'milk', quantity: 200, unit: 'ml' }
          ],
          instructions: ['Mix ingredients', 'Knead dough', 'Shape and bake'],
          yield: 12,
          prepTime: 180,
          allergens: ['gluten', 'dairy']
        });

      expect(recipeResponse.status).toBe(201);
      recipeId = recipeResponse.body.id;

      // Step 3: Add inventory items
      const inventoryResponse = await request(app)
        .post('/api/inventory')
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          name: 'flour',
          category: 'ingredients',
          currentStock: 10000,
          minimumThreshold: 1000,
          unit: 'g',
          unitCost: 0.002
        });

      expect(inventoryResponse.status).toBe(201);
      inventoryItemId = inventoryResponse.body.id;

      // Step 4: Create order
      const orderResponse = await request(app)
        .post('/api/orders')
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          customerId,
          items: [
            {
              recipeId,
              quantity: 2,
              unitPrice: 3.50,
              specialInstructions: 'Extra crispy'
            }
          ],
          deliveryDate: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
          specialInstructions: 'Handle with care'
        });

      expect(orderResponse.status).toBe(201);
      orderId = orderResponse.body.id;

      // Step 5: Process payment
      const paymentResponse = await request(app)
        .post(`/api/orders/${orderId}/payment`)
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          amount: 7.00,
          paymentMethod: 'card',
          paymentDetails: {
            token: 'test_token_123'
          }
        });

      expect(paymentResponse.status).toBe(200);
      expect(paymentResponse.body.status).toBe('completed');

      // Step 6: Update order status through production workflow
      const productionResponse = await request(app)
        .put(`/api/orders/${orderId}/status`)
        .set('Authorization', `Bearer ${authToken}`)
        .send({ status: 'in_production' });

      expect(productionResponse.status).toBe(200);

      // Step 7: Complete order
      const completionResponse = await request(app)
        .put(`/api/orders/${orderId}/status`)
        .set('Authorization', `Bearer ${authToken}`)
        .send({ status: 'completed' });

      expect(completionResponse.status).toBe(200);

      // Step 8: Verify financial records
      const financialResponse = await request(app)
        .get('/api/financial/reports/daily')
        .set('Authorization', `Bearer ${authToken}`)
        .query({ date: new Date().toISOString().split('T')[0] });

      expect(financialResponse.status).toBe(200);
      expect(financialResponse.body.totalRevenue).toBeGreaterThan(0);

      // Step 9: Verify inventory updates
      const inventoryCheckResponse = await request(app)
        .get(`/api/inventory/${inventoryItemId}`)
        .set('Authorization', `Bearer ${authToken}`);

      expect(inventoryCheckResponse.status).toBe(200);
      expect(inventoryCheckResponse.body.currentStock).toBeLessThan(10000);
    });

    it('should handle subscription upgrade workflow', async () => {
      // Get current subscription
      const currentSubResponse = await request(app)
        .get('/api/subscriptions/current')
        .set('Authorization', `Bearer ${authToken}`);

      expect(currentSubResponse.status).toBe(200);

      // Upgrade subscription
      const upgradeResponse = await request(app)
        .post('/api/subscriptions/upgrade')
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          planId: 'professional',
          paymentMethod: 'card',
          paymentToken: 'upgrade_token_123'
        });

      expect(upgradeResponse.status).toBe(200);
      expect(upgradeResponse.body.plan).toBe('professional');

      // Verify feature access
      const featureResponse = await request(app)
        .get('/api/subscriptions/features')
        .set('Authorization', `Bearer ${authToken}`);

      expect(featureResponse.status).toBe(200);
      expect(featureResponse.body.features).toContain('advanced_analytics');
    });

    it('should handle production planning workflow', async () => {
      // Create production schedule
      const scheduleResponse = await request(app)
        .post('/api/production/schedule')
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          date: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString().split('T')[0],
          items: [
            {
              recipeId,
              quantity: 24,
              priority: 'high',
              startTime: '06:00',
              estimatedDuration: 180
            }
          ]
        });

      expect(scheduleResponse.status).toBe(201);

      // Check capacity
      const capacityResponse = await request(app)
        .get('/api/production/capacity')
        .set('Authorization', `Bearer ${authToken}`)
        .query({ date: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString().split('T')[0] });

      expect(capacityResponse.status).toBe(200);
      expect(capacityResponse.body.utilizationPercentage).toBeGreaterThan(0);
    });

    it('should handle notification automation workflow', async () => {
      // Create low stock scenario
      await request(app)
        .put(`/api/inventory/${inventoryItemId}`)
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          currentStock: 500 // Below minimum threshold
        });

      // Check notifications
      const notificationsResponse = await request(app)
        .get('/api/notifications')
        .set('Authorization', `Bearer ${authToken}`);

      expect(notificationsResponse.status).toBe(200);
      expect(notificationsResponse.body.some((n: any) => n.type === 'low_stock')).toBe(true);

      // Test order confirmation notification
      const orderNotificationResponse = await request(app)
        .post('/api/notifications/send')
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          type: 'order_confirmation',
          recipientId: customerId,
          orderId,
          template: 'order_confirmation_email'
        });

      expect(orderNotificationResponse.status).toBe(200);
    });
  });

  describe('Multi-tenant Isolation Tests', () => {
    it('should maintain complete data isolation between tenants', async () => {
      // Create second tenant
      const tenant2Response = await request(app)
        .post('/api/auth/register')
        .send({
          email: 'bakery2@test.com',
          password: 'SecurePass123!',
          businessName: 'Second Bakery',
          ownerName: 'Jane Baker'
        });

      const tenant2Token = tenant2Response.body.token;

      // Try to access first tenant's data with second tenant's token
      const unauthorizedResponse = await request(app)
        .get(`/api/customers/${customerId}`)
        .set('Authorization', `Bearer ${tenant2Token}`);

      expect(unauthorizedResponse.status).toBe(404);

      // Verify second tenant can create their own data
      const tenant2CustomerResponse = await request(app)
        .post('/api/customers')
        .set('Authorization', `Bearer ${tenant2Token}`)
        .send({
          personalInfo: {
            firstName: 'Bob',
            lastName: 'Smith',
            email: 'bob@example.com',
            phone: '+1987654321'
          }
        });

      expect(tenant2CustomerResponse.status).toBe(201);
      expect(tenant2CustomerResponse.body.tenantId).not.toBe(tenantId);
    });
  });

  describe('Error Handling and Recovery', () => {
    it('should handle payment failures gracefully', async () => {
      // Create order
      const orderResponse = await request(app)
        .post('/api/orders')
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          customerId,
          items: [{ recipeId, quantity: 1, unitPrice: 5.00 }],
          deliveryDate: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString()
        });

      const failedOrderId = orderResponse.body.id;

      // Simulate payment failure
      const paymentFailureResponse = await request(app)
        .post(`/api/orders/${failedOrderId}/payment`)
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          amount: 5.00,
          paymentMethod: 'card',
          paymentDetails: {
            token: 'invalid_token'
          }
        });

      expect(paymentFailureResponse.status).toBe(400);

      // Verify order status remains pending
      const orderStatusResponse = await request(app)
        .get(`/api/orders/${failedOrderId}`)
        .set('Authorization', `Bearer ${authToken}`);

      expect(orderStatusResponse.body.paymentStatus).toBe('pending');
    });

    it('should handle inventory shortage scenarios', async () => {
      // Set very low inventory
      await request(app)
        .put(`/api/inventory/${inventoryItemId}`)
        .set('Authorization', `Bearer ${authToken}`)
        .send({ currentStock: 10 });

      // Try to create large order
      const largeOrderResponse = await request(app)
        .post('/api/orders')
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          customerId,
          items: [{ recipeId, quantity: 100, unitPrice: 3.50 }],
          deliveryDate: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString()
        });

      expect(largeOrderResponse.status).toBe(400);
      expect(largeOrderResponse.body.error.message).toContain('insufficient inventory');
    });
  });
});