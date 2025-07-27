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

describe('User Acceptance Testing - Bakery Business Scenarios', () => {
  let ownerToken: string;
  let managerToken: string;
  let employeeToken: string;
  let tenantId: string;

  // Test data storage
  const testData = {
    customers: [] as any[],
    recipes: [] as any[],
    inventory: [] as any[],
    orders: [] as any[]
  };

  beforeAll(async () => {
    await DatabaseService.runMigrations();
    await setupTestUsers();
    await seedTestData();
  });

  afterAll(async () => {
    await DatabaseService.cleanup();
  });

  const setupTestUsers = async () => {
    // Create bakery owner
    const ownerResponse = await request(app)
      .post('/api/auth/register')
      .send({
        email: 'owner@sweetbakery.com',
        password: 'BakeryOwner123!',
        businessName: 'Sweet Dreams Bakery',
        ownerName: 'Sarah Johnson'
      });

    ownerToken = ownerResponse.body.token;
    tenantId = ownerResponse.body.tenant.id;

    // Create manager user
    const managerResponse = await request(app)
      .post('/api/users')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        email: 'manager@sweetbakery.com',
        password: 'Manager123!',
        role: 'manager',
        firstName: 'Mike',
        lastName: 'Chen'
      });

    managerToken = managerResponse.body.token;

    // Create employee user
    const employeeResponse = await request(app)
      .post('/api/users')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        email: 'employee@sweetbakery.com',
        password: 'Employee123!',
        role: 'employee',
        firstName: 'Emma',
        lastName: 'Davis'
      });

    employeeToken = employeeResponse.body.token;
  };

  const seedTestData = async () => {
    // Create sample customers
    const customers = [
      {
        personalInfo: {
          firstName: 'Alice',
          lastName: 'Williams',
          email: 'alice@email.com',
          phone: '+1234567890'
        },
        preferences: {
          favoriteProducts: ['croissant', 'coffee cake'],
          communicationPreference: 'email'
        },
        allergies: ['nuts']
      },
      {
        personalInfo: {
          firstName: 'Bob',
          lastName: 'Miller',
          email: 'bob@email.com',
          phone: '+1234567891'
        },
        preferences: {
          favoriteProducts: ['sourdough', 'danish'],
          communicationPreference: 'sms'
        },
        allergies: []
      },
      {
        personalInfo: {
          firstName: 'Carol',
          lastName: 'Brown',
          email: 'carol@email.com',
          phone: '+1234567892'
        },
        preferences: {
          favoriteProducts: ['wedding cake'],
          communicationPreference: 'phone'
        },
        allergies: ['gluten']
      }
    ];

    for (const customer of customers) {
      const response = await request(app)
        .post('/api/customers')
        .set('Authorization', `Bearer ${ownerToken}`)
        .send(customer);
      testData.customers.push(response.body);
    }

    // Create sample recipes
    const recipes = [
      {
        name: 'Classic Croissant',
        ingredients: [
          { name: 'flour', quantity: 500, unit: 'g' },
          { name: 'butter', quantity: 250, unit: 'g' },
          { name: 'milk', quantity: 200, unit: 'ml' },
          { name: 'yeast', quantity: 7, unit: 'g' },
          { name: 'sugar', quantity: 50, unit: 'g' },
          { name: 'salt', quantity: 10, unit: 'g' }
        ],
        instructions: [
          'Mix flour, sugar, salt, and yeast',
          'Add milk and knead into dough',
          'Incorporate butter through lamination',
          'Fold and chill dough multiple times',
          'Shape croissants and proof',
          'Bake at 375°F for 15-20 minutes'
        ],
        yield: 12,
        prepTime: 240,
        allergens: ['gluten', 'dairy']
      },
      {
        name: 'Chocolate Chip Cookies',
        ingredients: [
          { name: 'flour', quantity: 300, unit: 'g' },
          { name: 'butter', quantity: 200, unit: 'g' },
          { name: 'brown sugar', quantity: 150, unit: 'g' },
          { name: 'white sugar', quantity: 100, unit: 'g' },
          { name: 'eggs', quantity: 2, unit: 'pieces' },
          { name: 'chocolate chips', quantity: 200, unit: 'g' },
          { name: 'vanilla', quantity: 5, unit: 'ml' },
          { name: 'baking soda', quantity: 5, unit: 'g' },
          { name: 'salt', quantity: 3, unit: 'g' }
        ],
        instructions: [
          'Cream butter and sugars',
          'Add eggs and vanilla',
          'Mix in dry ingredients',
          'Fold in chocolate chips',
          'Scoop onto baking sheets',
          'Bake at 350°F for 10-12 minutes'
        ],
        yield: 24,
        prepTime: 45,
        allergens: ['gluten', 'dairy', 'eggs']
      },
      {
        name: 'Sourdough Bread',
        ingredients: [
          { name: 'sourdough starter', quantity: 200, unit: 'g' },
          { name: 'bread flour', quantity: 400, unit: 'g' },
          { name: 'water', quantity: 300, unit: 'ml' },
          { name: 'salt', quantity: 10, unit: 'g' }
        ],
        instructions: [
          'Mix starter with water',
          'Add flour and salt',
          'Knead until smooth',
          'Bulk fermentation for 4-6 hours',
          'Shape and final proof',
          'Bake in dutch oven at 450°F'
        ],
        yield: 1,
        prepTime: 480,
        allergens: ['gluten']
      }
    ];

    for (const recipe of recipes) {
      const response = await request(app)
        .post('/api/recipes')
        .set('Authorization', `Bearer ${ownerToken}`)
        .send(recipe);
      testData.recipes.push(response.body);
    }

    // Create inventory items
    const inventoryItems = [
      { name: 'flour', category: 'ingredients', currentStock: 25000, minimumThreshold: 5000, unit: 'g', unitCost: 0.002 },
      { name: 'butter', category: 'ingredients', currentStock: 5000, minimumThreshold: 1000, unit: 'g', unitCost: 0.008 },
      { name: 'milk', category: 'ingredients', currentStock: 10000, minimumThreshold: 2000, unit: 'ml', unitCost: 0.001 },
      { name: 'eggs', category: 'ingredients', currentStock: 120, minimumThreshold: 24, unit: 'pieces', unitCost: 0.25 },
      { name: 'sugar', category: 'ingredients', currentStock: 10000, minimumThreshold: 2000, unit: 'g', unitCost: 0.001 },
      { name: 'chocolate chips', category: 'ingredients', currentStock: 2000, minimumThreshold: 500, unit: 'g', unitCost: 0.012 }
    ];

    for (const item of inventoryItems) {
      const response = await request(app)
        .post('/api/inventory')
        .set('Authorization', `Bearer ${ownerToken}`)
        .send(item);
      testData.inventory.push(response.body);
    }
  };

  describe('Scenario 1: Daily Bakery Operations', () => {
    it('should handle morning preparation workflow', async () => {
      // Manager checks production schedule for the day
      const scheduleResponse = await request(app)
        .get('/api/production/schedule')
        .set('Authorization', `Bearer ${managerToken}`)
        .query({ date: new Date().toISOString().split('T')[0] });

      expect(scheduleResponse.status).toBe(200);

      // Check inventory levels before production
      const inventoryResponse = await request(app)
        .get('/api/inventory')
        .set('Authorization', `Bearer ${managerToken}`)
        .query({ lowStock: true });

      expect(inventoryResponse.status).toBe(200);

      // Create production schedule for croissants
      const productionResponse = await request(app)
        .post('/api/production/schedule')
        .set('Authorization', `Bearer ${managerToken}`)
        .send({
          date: new Date().toISOString().split('T')[0],
          items: [
            {
              recipeId: testData.recipes[0].id, // Croissant
              quantity: 48,
              priority: 'high',
              startTime: '05:00',
              estimatedDuration: 240
            }
          ]
        });

      expect(productionResponse.status).toBe(201);

      // Employee updates inventory after using ingredients
      const inventoryUpdateResponse = await request(app)
        .put(`/api/inventory/${testData.inventory[0].id}`) // Flour
        .set('Authorization', `Bearer ${employeeToken}`)
        .send({
          currentStock: testData.inventory[0].currentStock - 2400 // Used for 48 croissants
        });

      expect(inventoryUpdateResponse.status).toBe(200);
    });

    it('should handle customer order processing', async () => {
      // Customer calls to place an order (employee takes the order)
      const orderResponse = await request(app)
        .post('/api/orders')
        .set('Authorization', `Bearer ${employeeToken}`)
        .send({
          customerId: testData.customers[0].id, // Alice
          items: [
            {
              recipeId: testData.recipes[0].id, // Croissant
              quantity: 6,
              unitPrice: 3.50,
              specialInstructions: 'Extra flaky please'
            },
            {
              recipeId: testData.recipes[1].id, // Cookies
              quantity: 12,
              unitPrice: 2.00
            }
          ],
          deliveryDate: new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString(), // 2 hours from now
          specialInstructions: 'Customer will pick up at 2 PM'
        });

      expect(orderResponse.status).toBe(201);
      const orderId = orderResponse.body.id;
      testData.orders.push(orderResponse.body);

      // Process payment
      const paymentResponse = await request(app)
        .post(`/api/orders/${orderId}/payment`)
        .set('Authorization', `Bearer ${employeeToken}`)
        .send({
          amount: 45.00, // 6 * 3.50 + 12 * 2.00
          paymentMethod: 'cash'
        });

      expect(paymentResponse.status).toBe(200);

      // Send order confirmation to customer
      const notificationResponse = await request(app)
        .post('/api/notifications/send')
        .set('Authorization', `Bearer ${employeeToken}`)
        .send({
          type: 'order_confirmation',
          recipientId: testData.customers[0].id,
          orderId,
          template: 'order_confirmation_email'
        });

      expect(notificationResponse.status).toBe(200);
    });

    it('should handle order fulfillment workflow', async () => {
      const orderId = testData.orders[0].id;

      // Manager updates order status to in production
      const productionStatusResponse = await request(app)
        .put(`/api/orders/${orderId}/status`)
        .set('Authorization', `Bearer ${managerToken}`)
        .send({ status: 'in_production' });

      expect(productionStatusResponse.status).toBe(200);

      // Employee marks order as ready
      const readyStatusResponse = await request(app)
        .put(`/api/orders/${orderId}/status`)
        .set('Authorization', `Bearer ${employeeToken}`)
        .send({ status: 'ready' });

      expect(readyStatusResponse.status).toBe(200);

      // Send pickup notification
      const pickupNotificationResponse = await request(app)
        .post('/api/notifications/send')
        .set('Authorization', `Bearer ${employeeToken}`)
        .send({
          type: 'order_ready',
          recipientId: testData.customers[0].id,
          orderId,
          template: 'order_ready_notification'
        });

      expect(pickupNotificationResponse.status).toBe(200);

      // Complete order when customer picks up
      const completedStatusResponse = await request(app)
        .put(`/api/orders/${orderId}/status`)
        .set('Authorization', `Bearer ${employeeToken}`)
        .send({ status: 'completed' });

      expect(completedStatusResponse.status).toBe(200);
    });
  });

  describe('Scenario 2: Custom Wedding Cake Order', () => {
    it('should handle complex custom order workflow', async () => {
      // Customer consultation for wedding cake
      const customRecipeResponse = await request(app)
        .post('/api/recipes')
        .set('Authorization', `Bearer ${managerToken}`)
        .send({
          name: 'Custom Wedding Cake - Carol Brown',
          ingredients: [
            { name: 'gluten-free flour', quantity: 800, unit: 'g' },
            { name: 'almond flour', quantity: 200, unit: 'g' },
            { name: 'eggs', quantity: 8, unit: 'pieces' },
            { name: 'sugar', quantity: 400, unit: 'g' },
            { name: 'vanilla buttercream', quantity: 1000, unit: 'g' },
            { name: 'fresh berries', quantity: 500, unit: 'g' }
          ],
          instructions: [
            'Prepare gluten-free sponge layers',
            'Make vanilla buttercream',
            'Assemble 3-tier cake',
            'Decorate with fresh berries',
            'Add custom message'
          ],
          yield: 1,
          prepTime: 360,
          allergens: ['eggs', 'dairy'],
          isCustom: true
        });

      expect(customRecipeResponse.status).toBe(201);
      const customRecipeId = customRecipeResponse.body.id;

      // Create custom order with special pricing
      const customOrderResponse = await request(app)
        .post('/api/orders')
        .set('Authorization', `Bearer ${managerToken}`)
        .send({
          customerId: testData.customers[2].id, // Carol (gluten allergy)
          items: [
            {
              recipeId: customRecipeId,
              quantity: 1,
              unitPrice: 250.00,
              specialInstructions: 'Gluten-free, 3-tier, serves 50 people, message: "Congratulations Sarah & John"'
            }
          ],
          deliveryDate: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(), // 1 week from now
          specialInstructions: 'Wedding on Saturday, delivery to venue at 3 PM',
          isCustomOrder: true
        });

      expect(customOrderResponse.status).toBe(201);
      const customOrderId = customOrderResponse.body.id;

      // Require deposit for custom order
      const depositResponse = await request(app)
        .post(`/api/orders/${customOrderId}/payment`)
        .set('Authorization', `Bearer ${managerToken}`)
        .send({
          amount: 125.00, // 50% deposit
          paymentMethod: 'card',
          paymentType: 'deposit',
          paymentDetails: {
            token: 'deposit_token_123'
          }
        });

      expect(depositResponse.status).toBe(200);

      // Schedule production with lead time
      const customProductionResponse = await request(app)
        .post('/api/production/schedule')
        .set('Authorization', `Bearer ${managerToken}`)
        .send({
          date: new Date(Date.now() + 6 * 24 * 60 * 60 * 1000).toISOString().split('T')[0], // Day before delivery
          items: [
            {
              recipeId: customRecipeId,
              quantity: 1,
              priority: 'critical',
              startTime: '08:00',
              estimatedDuration: 360,
              specialNotes: 'Wedding cake - handle with extra care'
            }
          ]
        });

      expect(customProductionResponse.status).toBe(201);
    });
  });

  describe('Scenario 3: Inventory Management and Restocking', () => {
    it('should handle low inventory alerts and restocking', async () => {
      // Simulate heavy usage reducing inventory below threshold
      const flourInventory = testData.inventory.find(item => item.name === 'flour');
      
      const lowStockUpdateResponse = await request(app)
        .put(`/api/inventory/${flourInventory.id}`)
        .set('Authorization', `Bearer ${employeeToken}`)
        .send({
          currentStock: 3000 // Below 5000 threshold
        });

      expect(lowStockUpdateResponse.status).toBe(200);

      // Check low stock alerts
      const alertsResponse = await request(app)
        .get('/api/inventory/alerts')
        .set('Authorization', `Bearer ${managerToken}`);

      expect(alertsResponse.status).toBe(200);
      expect(alertsResponse.body.alerts.some((alert: any) => 
        alert.itemName === 'flour' && alert.type === 'low_stock'
      )).toBe(true);

      // Generate shopping list
      const shoppingListResponse = await request(app)
        .get('/api/inventory/shopping-list')
        .set('Authorization', `Bearer ${managerToken}`);

      expect(shoppingListResponse.status).toBe(200);
      expect(shoppingListResponse.body.items.some((item: any) => 
        item.name === 'flour'
      )).toBe(true);

      // Manager places order with supplier (simulated by restocking)
      const restockResponse = await request(app)
        .put(`/api/inventory/${flourInventory.id}`)
        .set('Authorization', `Bearer ${managerToken}`)
        .send({
          currentStock: 30000, // Restocked
          lastRestockDate: new Date().toISOString(),
          restockQuantity: 27000,
          restockCost: 54.00
        });

      expect(restockResponse.status).toBe(200);

      // Verify alert is cleared
      const clearedAlertsResponse = await request(app)
        .get('/api/inventory/alerts')
        .set('Authorization', `Bearer ${managerToken}`);

      expect(clearedAlertsResponse.status).toBe(200);
      expect(clearedAlertsResponse.body.alerts.some((alert: any) => 
        alert.itemName === 'flour' && alert.type === 'low_stock'
      )).toBe(false);
    });
  });

  describe('Scenario 4: Financial Management and Reporting', () => {
    it('should handle end-of-day financial reconciliation', async () => {
      // Owner reviews daily sales report
      const dailyReportResponse = await request(app)
        .get('/api/financial/reports/daily')
        .set('Authorization', `Bearer ${ownerToken}`)
        .query({ date: new Date().toISOString().split('T')[0] });

      expect(dailyReportResponse.status).toBe(200);
      expect(dailyReportResponse.body.totalRevenue).toBeGreaterThan(0);
      expect(dailyReportResponse.body.orderCount).toBeGreaterThan(0);

      // Add business expenses
      const expenseResponse = await request(app)
        .post('/api/financial/expenses')
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({
          description: 'Flour restock',
          amount: 54.00,
          category: 'ingredients',
          date: new Date().toISOString(),
          vendor: 'Wholesale Flour Co.'
        });

      expect(expenseResponse.status).toBe(201);

      // Generate weekly profit/loss report
      const weeklyReportResponse = await request(app)
        .get('/api/financial/reports/weekly')
        .set('Authorization', `Bearer ${ownerToken}`)
        .query({ 
          startDate: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
          endDate: new Date().toISOString().split('T')[0]
        });

      expect(weeklyReportResponse.status).toBe(200);
      expect(weeklyReportResponse.body.totalRevenue).toBeDefined();
      expect(weeklyReportResponse.body.totalExpenses).toBeDefined();
      expect(weeklyReportResponse.body.netProfit).toBeDefined();

      // Export financial data for tax purposes
      const taxExportResponse = await request(app)
        .get('/api/financial/export/tax')
        .set('Authorization', `Bearer ${ownerToken}`)
        .query({ 
          year: new Date().getFullYear(),
          format: 'csv'
        });

      expect(taxExportResponse.status).toBe(200);
      expect(taxExportResponse.headers['content-type']).toContain('text/csv');
    });
  });

  describe('Scenario 5: Customer Relationship Management', () => {
    it('should handle customer loyalty and communication', async () => {
      // Track customer order history
      const customerHistoryResponse = await request(app)
        .get(`/api/customers/${testData.customers[0].id}/history`)
        .set('Authorization', `Bearer ${employeeToken}`);

      expect(customerHistoryResponse.status).toBe(200);
      expect(customerHistoryResponse.body.orders.length).toBeGreaterThan(0);

      // Send promotional email to frequent customers
      const promotionResponse = await request(app)
        .post('/api/notifications/campaign')
        .set('Authorization', `Bearer ${managerToken}`)
        .send({
          type: 'promotion',
          subject: 'Special Weekend Discount!',
          template: 'weekend_promotion',
          targetAudience: 'frequent_customers',
          content: {
            discount: '15%',
            validUntil: new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString()
          }
        });

      expect(promotionResponse.status).toBe(200);

      // Update customer preferences based on order history
      const preferencesUpdateResponse = await request(app)
        .put(`/api/customers/${testData.customers[0].id}`)
        .set('Authorization', `Bearer ${employeeToken}`)
        .send({
          preferences: {
            favoriteProducts: ['croissant', 'cookies', 'coffee cake'],
            communicationPreference: 'email',
            loyaltyTier: 'gold'
          }
        });

      expect(preferencesUpdateResponse.status).toBe(200);

      // Generate customer analytics
      const analyticsResponse = await request(app)
        .get('/api/customers/analytics')
        .set('Authorization', `Bearer ${ownerToken}`)
        .query({ period: '30days' });

      expect(analyticsResponse.status).toBe(200);
      expect(analyticsResponse.body.totalCustomers).toBeGreaterThan(0);
      expect(analyticsResponse.body.repeatCustomers).toBeDefined();
      expect(analyticsResponse.body.averageOrderValue).toBeDefined();
    });
  });

  describe('Scenario 6: Subscription and Feature Management', () => {
    it('should handle subscription upgrade for advanced features', async () => {
      // Check current subscription features
      const currentFeaturesResponse = await request(app)
        .get('/api/subscriptions/features')
        .set('Authorization', `Bearer ${ownerToken}`);

      expect(currentFeaturesResponse.status).toBe(200);

      // Upgrade to professional plan for AI analytics
      const upgradeResponse = await request(app)
        .post('/api/subscriptions/upgrade')
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({
          planId: 'professional',
          paymentMethod: 'card',
          paymentToken: 'upgrade_token_123'
        });

      expect(upgradeResponse.status).toBe(200);

      // Access AI-powered demand forecasting
      const forecastResponse = await request(app)
        .get('/api/ai/demand-forecast')
        .set('Authorization', `Bearer ${ownerToken}`)
        .query({ 
          items: [testData.recipes[0].id, testData.recipes[1].id],
          period: '7days'
        });

      expect(forecastResponse.status).toBe(200);
      expect(forecastResponse.body.predictions).toBeDefined();

      // Get AI recommendations for pricing
      const pricingResponse = await request(app)
        .get('/api/ai/pricing-recommendations')
        .set('Authorization', `Bearer ${ownerToken}`)
        .query({ recipeId: testData.recipes[0].id });

      expect(pricingResponse.status).toBe(200);
      expect(pricingResponse.body.recommendedPrice).toBeDefined();
      expect(pricingResponse.body.reasoning).toBeDefined();
    });
  });

  describe('Scenario 7: Mobile Operations', () => {
    it('should handle mobile order taking at farmers market', async () => {
      // Employee uses mobile app at farmers market
      const mobileOrderResponse = await request(app)
        .post('/api/orders')
        .set('Authorization', `Bearer ${employeeToken}`)
        .set('User-Agent', 'BakeryApp/1.0 Mobile')
        .send({
          customerId: testData.customers[1].id, // Bob
          items: [
            {
              recipeId: testData.recipes[2].id, // Sourdough
              quantity: 2,
              unitPrice: 8.00
            }
          ],
          deliveryDate: new Date().toISOString(),
          orderSource: 'farmers_market',
          paymentMethod: 'cash'
        });

      expect(mobileOrderResponse.status).toBe(201);

      // Process immediate payment
      const mobilePaymentResponse = await request(app)
        .post(`/api/orders/${mobileOrderResponse.body.id}/payment`)
        .set('Authorization', `Bearer ${employeeToken}`)
        .send({
          amount: 16.00,
          paymentMethod: 'cash',
          immediate: true
        });

      expect(mobilePaymentResponse.status).toBe(200);

      // Update inventory in real-time
      const sourdoughInventory = testData.inventory.find(item => item.name === 'bread flour');
      if (sourdoughInventory) {
        const mobileInventoryResponse = await request(app)
          .put(`/api/inventory/${sourdoughInventory.id}`)
          .set('Authorization', `Bearer ${employeeToken}`)
          .send({
            currentStock: sourdoughInventory.currentStock - 800 // Used for 2 loaves
          });

        expect(mobileInventoryResponse.status).toBe(200);
      }
    });
  });

  describe('Scenario 8: Emergency and Error Handling', () => {
    it('should handle equipment failure and order adjustments', async () => {
      // Simulate oven breakdown affecting production
      const emergencyNotificationResponse = await request(app)
        .post('/api/notifications/emergency')
        .set('Authorization', `Bearer ${managerToken}`)
        .send({
          type: 'equipment_failure',
          equipment: 'main_oven',
          impact: 'production_delay',
          estimatedDowntime: 240 // 4 hours
        });

      expect(emergencyNotificationResponse.status).toBe(200);

      // Reschedule affected orders
      const rescheduleResponse = await request(app)
        .put('/api/production/reschedule')
        .set('Authorization', `Bearer ${managerToken}`)
        .send({
          date: new Date().toISOString().split('T')[0],
          delay: 240, // 4 hours
          reason: 'equipment_failure'
        });

      expect(rescheduleResponse.status).toBe(200);

      // Notify affected customers
      const customerNotificationResponse = await request(app)
        .post('/api/notifications/bulk')
        .set('Authorization', `Bearer ${managerToken}`)
        .send({
          type: 'order_delay',
          template: 'order_delay_notification',
          orderIds: testData.orders.map(order => order.id),
          content: {
            reason: 'equipment maintenance',
            newDeliveryTime: '2 hours later than scheduled'
          }
        });

      expect(customerNotificationResponse.status).toBe(200);
    });

    it('should handle payment processing failures gracefully', async () => {
      // Create order
      const orderResponse = await request(app)
        .post('/api/orders')
        .set('Authorization', `Bearer ${employeeToken}`)
        .send({
          customerId: testData.customers[0].id,
          items: [
            {
              recipeId: testData.recipes[1].id,
              quantity: 6,
              unitPrice: 2.00
            }
          ],
          deliveryDate: new Date(Date.now() + 60 * 60 * 1000).toISOString()
        });

      const orderId = orderResponse.body.id;

      // Simulate payment failure
      const failedPaymentResponse = await request(app)
        .post(`/api/orders/${orderId}/payment`)
        .set('Authorization', `Bearer ${employeeToken}`)
        .send({
          amount: 12.00,
          paymentMethod: 'card',
          paymentDetails: {
            token: 'invalid_token'
          }
        });

      expect(failedPaymentResponse.status).toBe(400);

      // Retry with different payment method
      const retryPaymentResponse = await request(app)
        .post(`/api/orders/${orderId}/payment`)
        .set('Authorization', `Bearer ${employeeToken}`)
        .send({
          amount: 12.00,
          paymentMethod: 'cash'
        });

      expect(retryPaymentResponse.status).toBe(200);

      // Verify order status is updated correctly
      const orderStatusResponse = await request(app)
        .get(`/api/orders/${orderId}`)
        .set('Authorization', `Bearer ${employeeToken}`);

      expect(orderStatusResponse.body.paymentStatus).toBe('completed');
    });
  });

  describe('User Experience Validation', () => {
    it('should provide intuitive workflow for new employees', async () => {
      // New employee logs in for first time
      const newEmployeeResponse = await request(app)
        .post('/api/users')
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({
          email: 'newbie@sweetbakery.com',
          password: 'NewEmployee123!',
          role: 'employee',
          firstName: 'Alex',
          lastName: 'Smith'
        });

      const newEmployeeToken = newEmployeeResponse.body.token;

      // Check onboarding status
      const onboardingResponse = await request(app)
        .get('/api/users/onboarding')
        .set('Authorization', `Bearer ${newEmployeeToken}`);

      expect(onboardingResponse.status).toBe(200);
      expect(onboardingResponse.body.completed).toBe(false);

      // Complete basic training modules
      const trainingResponse = await request(app)
        .post('/api/users/training/complete')
        .set('Authorization', `Bearer ${newEmployeeToken}`)
        .send({
          modules: ['basic_operations', 'customer_service', 'pos_system']
        });

      expect(trainingResponse.status).toBe(200);

      // Verify new employee can perform basic tasks
      const basicTaskResponse = await request(app)
        .get('/api/customers')
        .set('Authorization', `Bearer ${newEmployeeToken}`)
        .query({ limit: 10 });

      expect(basicTaskResponse.status).toBe(200);
    });

    it('should provide comprehensive business insights for owners', async () => {
      // Owner accesses business dashboard
      const dashboardResponse = await request(app)
        .get('/api/dashboard/overview')
        .set('Authorization', `Bearer ${ownerToken}`);

      expect(dashboardResponse.status).toBe(200);
      expect(dashboardResponse.body.todaysSales).toBeDefined();
      expect(dashboardResponse.body.pendingOrders).toBeDefined();
      expect(dashboardResponse.body.lowStockItems).toBeDefined();
      expect(dashboardResponse.body.upcomingDeliveries).toBeDefined();

      // Access detailed analytics
      const analyticsResponse = await request(app)
        .get('/api/analytics/business-performance')
        .set('Authorization', `Bearer ${ownerToken}`)
        .query({ period: '30days' });

      expect(analyticsResponse.status).toBe(200);
      expect(analyticsResponse.body.salesTrends).toBeDefined();
      expect(analyticsResponse.body.customerGrowth).toBeDefined();
      expect(analyticsResponse.body.profitMargins).toBeDefined();

      // Export comprehensive business report
      const reportResponse = await request(app)
        .get('/api/reports/comprehensive')
        .set('Authorization', `Bearer ${ownerToken}`)
        .query({ 
          startDate: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
          endDate: new Date().toISOString().split('T')[0],
          format: 'pdf'
        });

      expect(reportResponse.status).toBe(200);
      expect(reportResponse.headers['content-type']).toContain('application/pdf');
    });
  });
});