import request from 'supertest';
import { Pool } from 'pg';
import express from 'express';
import { 
  RevenueSource, 
  ExpenseCategory, 
  ReportPeriod,
  CreateRevenueRecordRequest,
  CreateExpenseRecordRequest,
  UpdateExpenseRecordRequest
} from '@bakery-crm-erp/shared';
import { FinancialController } from '../controllers/financial.controller';
import { setupTestDatabase, cleanupTestDatabase, createTestTenant, createTestUser } from './setup';

describe('Financial API', () => {
  let app: express.Application;
  let pool: Pool;
  let testTenantId: string;
  let testUserId: string;
  let authToken: string;

  beforeAll(async () => {
    pool = await setupTestDatabase();
    
    // Create Express app with financial routes
    app = express();
    app.use(express.json());
    
    // Mock authentication middleware
    app.use((req, res, next) => {
      req.user = {
        id: testUserId,
        tenantId: testTenantId,
        email: 'test@example.com',
        role: 'owner'
      };
      next();
    });
    
    const financialController = new FinancialController(pool);
    
    // Define routes
    app.post('/api/financial/revenue', financialController.createRevenueRecord);
    app.post('/api/financial/expenses', financialController.createExpenseRecord);
    app.put('/api/financial/expenses/:id', financialController.updateExpenseRecord);
    app.get('/api/financial/revenue/:id', financialController.getRevenueRecord);
    app.get('/api/financial/expenses/:id', financialController.getExpenseRecord);
    app.delete('/api/financial/expenses/:id', financialController.deleteExpenseRecord);
    app.get('/api/financial/transactions', financialController.searchTransactions);
    app.get('/api/financial/summary', financialController.generateFinancialSummary);
    app.post('/api/financial/reports', financialController.generateFinancialReport);
    app.get('/api/financial/metrics', financialController.generateFinancialMetrics);
    app.get('/api/financial/tax-report', financialController.generateTaxReport);
    app.get('/api/financial/dashboard', financialController.getFinancialDashboard);
    app.post('/api/financial/process-recurring', financialController.processRecurringExpenses);
    app.get('/api/financial/validate', financialController.validateFinancialDataIntegrity);
  });

  beforeEach(async () => {
    testTenantId = await createTestTenant(pool);
    testUserId = await createTestUser(pool, testTenantId);
  });

  afterAll(async () => {
    await cleanupTestDatabase(pool);
  });

  describe('POST /api/financial/revenue', () => {
    it('should create revenue record successfully', async () => {
      const data: CreateRevenueRecordRequest = {
        tenantId: testTenantId,
        source: RevenueSource.ORDER_SALE,
        amount: 350.00,
        currency: 'USD',
        date: new Date('2024-01-15'),
        description: 'Custom wedding cake',
        taxAmount: 28.00
      };

      const response = await request(app)
        .post('/api/financial/revenue')
        .send(data)
        .expect(201);

      expect(response.body).toBeDefined();
      expect(response.body.id).toBeDefined();
      expect(response.body.tenantId).toBe(testTenantId);
      expect(response.body.source).toBe(RevenueSource.ORDER_SALE);
      expect(response.body.amount).toBe(350.00);
      expect(response.body.description).toBe('Custom wedding cake');
      expect(response.body.taxAmount).toBe(28.00);
      expect(response.body.netAmount).toBe(322.00);
    });

    it('should handle invalid data', async () => {
      const invalidData = {
        source: 'invalid_source',
        amount: 'not_a_number',
        currency: 'USD',
        date: 'invalid_date',
        description: 'Test'
      };

      await request(app)
        .post('/api/financial/revenue')
        .send(invalidData)
        .expect(500);
    });

    it('should require authentication', async () => {
      // Create app without auth middleware
      const noAuthApp = express();
      noAuthApp.use(express.json());
      const financialController = new FinancialController(pool);
      noAuthApp.post('/api/financial/revenue', financialController.createRevenueRecord);

      const data: CreateRevenueRecordRequest = {
        tenantId: testTenantId,
        source: RevenueSource.ORDER_SALE,
        amount: 100.00,
        currency: 'USD',
        date: new Date(),
        description: 'Test'
      };

      await request(noAuthApp)
        .post('/api/financial/revenue')
        .send(data)
        .expect(401);
    });
  });

  describe('POST /api/financial/expenses', () => {
    it('should create expense record successfully', async () => {
      const data: CreateExpenseRecordRequest = {
        tenantId: testTenantId,
        category: ExpenseCategory.INGREDIENTS,
        amount: 175.50,
        currency: 'USD',
        date: new Date('2024-01-15'),
        description: 'Premium organic ingredients',
        vendorName: 'Organic Foods Co.',
        taxDeductible: true
      };

      const response = await request(app)
        .post('/api/financial/expenses')
        .send(data)
        .expect(201);

      expect(response.body).toBeDefined();
      expect(response.body.id).toBeDefined();
      expect(response.body.tenantId).toBe(testTenantId);
      expect(response.body.category).toBe(ExpenseCategory.INGREDIENTS);
      expect(response.body.amount).toBe(175.50);
      expect(response.body.description).toBe('Premium organic ingredients');
      expect(response.body.vendorName).toBe('Organic Foods Co.');
      expect(response.body.taxDeductible).toBe(true);
    });

    it('should create recurring expense', async () => {
      const data: CreateExpenseRecordRequest = {
        tenantId: testTenantId,
        category: ExpenseCategory.RENT,
        amount: 1500.00,
        currency: 'USD',
        date: new Date('2024-01-01'),
        description: 'Monthly kitchen rent',
        isRecurring: true,
        recurringFrequency: 'monthly'
      };

      const response = await request(app)
        .post('/api/financial/expenses')
        .send(data)
        .expect(201);

      expect(response.body.isRecurring).toBe(true);
      expect(response.body.recurringFrequency).toBe('monthly');
      expect(response.body.nextRecurrenceDate).toBeDefined();
    });
  });

  describe('PUT /api/financial/expenses/:id', () => {
    it('should update expense record successfully', async () => {
      // Create expense first
      const createData: CreateExpenseRecordRequest = {
        tenantId: testTenantId,
        category: ExpenseCategory.EQUIPMENT,
        amount: 1200.00,
        currency: 'USD',
        date: new Date('2024-01-15'),
        description: 'Professional mixer'
      };

      const createResponse = await request(app)
        .post('/api/financial/expenses')
        .send(createData)
        .expect(201);

      const expenseId = createResponse.body.id;

      // Update the expense
      const updateData: UpdateExpenseRecordRequest = {
        amount: 1100.00,
        description: 'Professional mixer - discounted',
        vendorName: 'Equipment Supplier',
        taxDeductible: true
      };

      const updateResponse = await request(app)
        .put(`/api/financial/expenses/${expenseId}`)
        .send(updateData)
        .expect(200);

      expect(updateResponse.body.id).toBe(expenseId);
      expect(updateResponse.body.amount).toBe(1100.00);
      expect(updateResponse.body.description).toBe('Professional mixer - discounted');
      expect(updateResponse.body.vendorName).toBe('Equipment Supplier');
      expect(updateResponse.body.taxDeductible).toBe(true);
    });

    it('should return 404 for non-existent expense', async () => {
      const updateData: UpdateExpenseRecordRequest = {
        amount: 100.00
      };

      await request(app)
        .put('/api/financial/expenses/550e8400-e29b-41d4-a716-446655440000')
        .send(updateData)
        .expect(404);
    });
  });

  describe('GET /api/financial/revenue/:id', () => {
    it('should retrieve revenue record by ID', async () => {
      // Create revenue first
      const createData: CreateRevenueRecordRequest = {
        tenantId: testTenantId,
        source: RevenueSource.SUBSCRIPTION,
        amount: 79.99,
        currency: 'USD',
        date: new Date('2024-01-01'),
        description: 'Annual subscription'
      };

      const createResponse = await request(app)
        .post('/api/financial/revenue')
        .send(createData)
        .expect(201);

      const revenueId = createResponse.body.id;

      // Retrieve the revenue
      const getResponse = await request(app)
        .get(`/api/financial/revenue/${revenueId}`)
        .expect(200);

      expect(getResponse.body.id).toBe(revenueId);
      expect(getResponse.body.source).toBe(RevenueSource.SUBSCRIPTION);
      expect(getResponse.body.amount).toBe(79.99);
      expect(getResponse.body.description).toBe('Annual subscription');
    });

    it('should return 404 for non-existent revenue', async () => {
      await request(app)
        .get('/api/financial/revenue/550e8400-e29b-41d4-a716-446655440000')
        .expect(404);
    });
  });

  describe('GET /api/financial/expenses/:id', () => {
    it('should retrieve expense record by ID', async () => {
      // Create expense first
      const createData: CreateExpenseRecordRequest = {
        tenantId: testTenantId,
        category: ExpenseCategory.MARKETING,
        amount: 250.00,
        currency: 'USD',
        date: new Date('2024-01-15'),
        description: 'Facebook advertising campaign'
      };

      const createResponse = await request(app)
        .post('/api/financial/expenses')
        .send(createData)
        .expect(201);

      const expenseId = createResponse.body.id;

      // Retrieve the expense
      const getResponse = await request(app)
        .get(`/api/financial/expenses/${expenseId}`)
        .expect(200);

      expect(getResponse.body.id).toBe(expenseId);
      expect(getResponse.body.category).toBe(ExpenseCategory.MARKETING);
      expect(getResponse.body.amount).toBe(250.00);
      expect(getResponse.body.description).toBe('Facebook advertising campaign');
    });

    it('should return 404 for non-existent expense', async () => {
      await request(app)
        .get('/api/financial/expenses/550e8400-e29b-41d4-a716-446655440000')
        .expect(404);
    });
  });

  describe('DELETE /api/financial/expenses/:id', () => {
    it('should delete expense record successfully', async () => {
      // Create expense first
      const createData: CreateExpenseRecordRequest = {
        tenantId: testTenantId,
        category: ExpenseCategory.SUPPLIES,
        amount: 85.00,
        currency: 'USD',
        date: new Date('2024-01-15'),
        description: 'Disposable containers'
      };

      const createResponse = await request(app)
        .post('/api/financial/expenses')
        .send(createData)
        .expect(201);

      const expenseId = createResponse.body.id;

      // Delete the expense
      await request(app)
        .delete(`/api/financial/expenses/${expenseId}`)
        .expect(204);

      // Verify it's deleted
      await request(app)
        .get(`/api/financial/expenses/${expenseId}`)
        .expect(404);
    });

    it('should return 404 for non-existent expense', async () => {
      await request(app)
        .delete('/api/financial/expenses/550e8400-e29b-41d4-a716-446655440000')
        .expect(404);
    });
  });

  describe('GET /api/financial/transactions', () => {
    beforeEach(async () => {
      // Create test data
      await request(app)
        .post('/api/financial/revenue')
        .send({
          tenantId: testTenantId,
          source: RevenueSource.ORDER_SALE,
          amount: 400.00,
          currency: 'USD',
          date: new Date('2024-01-15'),
          description: 'Search test revenue'
        });

      await request(app)
        .post('/api/financial/expenses')
        .send({
          tenantId: testTenantId,
          category: ExpenseCategory.INGREDIENTS,
          amount: 120.00,
          currency: 'USD',
          date: new Date('2024-01-16'),
          description: 'Search test expense'
        });
    });

    it('should search all transactions', async () => {
      const response = await request(app)
        .get('/api/financial/transactions')
        .expect(200);

      expect(response.body.data).toHaveLength(2);
      expect(response.body.total).toBe(2);
      expect(response.body.page).toBe(1);
      expect(response.body.limit).toBe(20);
    });

    it('should filter by transaction type', async () => {
      const response = await request(app)
        .get('/api/financial/transactions?type=revenue')
        .expect(200);

      expect(response.body.data).toHaveLength(1);
      expect(response.body.data[0].type).toBe('revenue');
    });

    it('should filter by category', async () => {
      const response = await request(app)
        .get('/api/financial/transactions?category=ingredients')
        .expect(200);

      expect(response.body.data).toHaveLength(1);
      expect(response.body.data[0].category).toBe('ingredients');
    });

    it('should filter by date range', async () => {
      const response = await request(app)
        .get('/api/financial/transactions?startDate=2024-01-15&endDate=2024-01-15')
        .expect(200);

      expect(response.body.data).toHaveLength(1);
      expect(response.body.data[0].description).toBe('Search test revenue');
    });

    it('should filter by amount range', async () => {
      const response = await request(app)
        .get('/api/financial/transactions?minAmount=300&maxAmount=500')
        .expect(200);

      expect(response.body.data).toHaveLength(1);
      expect(response.body.data[0].amount).toBe(400.00);
    });

    it('should search by description', async () => {
      const response = await request(app)
        .get('/api/financial/transactions?query=expense')
        .expect(200);

      expect(response.body.data).toHaveLength(1);
      expect(response.body.data[0].description).toContain('expense');
    });

    it('should handle pagination', async () => {
      const response = await request(app)
        .get('/api/financial/transactions?page=1&limit=1')
        .expect(200);

      expect(response.body.data).toHaveLength(1);
      expect(response.body.total).toBe(2);
      expect(response.body.totalPages).toBe(2);
    });
  });

  describe('GET /api/financial/summary', () => {
    beforeEach(async () => {
      // Create test data for summary
      await request(app)
        .post('/api/financial/revenue')
        .send({
          tenantId: testTenantId,
          source: RevenueSource.ORDER_SALE,
          amount: 800.00,
          currency: 'USD',
          date: new Date('2024-01-15'),
          description: 'Summary test revenue'
        });

      await request(app)
        .post('/api/financial/expenses')
        .send({
          tenantId: testTenantId,
          category: ExpenseCategory.INGREDIENTS,
          amount: 200.00,
          currency: 'USD',
          date: new Date('2024-01-15'),
          description: 'Summary test expense'
        });
    });

    it('should generate financial summary', async () => {
      const response = await request(app)
        .get('/api/financial/summary?period=monthly&startDate=2024-01-01&endDate=2024-01-31')
        .expect(200);

      expect(response.body.period).toBe('monthly');
      expect(response.body.totalRevenue).toBe(800.00);
      expect(response.body.totalExpenses).toBe(200.00);
      expect(response.body.netProfit).toBe(600.00);
      expect(response.body.profitMargin).toBe(75.00);
      expect(response.body.revenueBySource).toBeDefined();
      expect(response.body.expensesByCategory).toBeDefined();
    });

    it('should require valid date range', async () => {
      await request(app)
        .get('/api/financial/summary?period=monthly&startDate=invalid&endDate=2024-01-31')
        .expect(400);
    });
  });

  describe('POST /api/financial/reports', () => {
    beforeEach(async () => {
      // Create test data for reports
      await request(app)
        .post('/api/financial/revenue')
        .send({
          tenantId: testTenantId,
          source: RevenueSource.ORDER_SALE,
          amount: 1200.00,
          currency: 'USD',
          date: new Date('2024-01-15'),
          description: 'Report test revenue'
        });

      await request(app)
        .post('/api/financial/expenses')
        .send({
          tenantId: testTenantId,
          category: ExpenseCategory.INGREDIENTS,
          amount: 300.00,
          currency: 'USD',
          date: new Date('2024-01-15'),
          description: 'Report test expense'
        });
    });

    it('should generate profit and loss report', async () => {
      const reportRequest = {
        reportType: 'profit_loss',
        period: ReportPeriod.MONTHLY,
        startDate: '2024-01-01',
        endDate: '2024-01-31'
      };

      const response = await request(app)
        .post('/api/financial/reports')
        .send(reportRequest)
        .expect(200);

      expect(response.body.id).toBeDefined();
      expect(response.body.tenantId).toBe(testTenantId);
      expect(response.body.reportType).toBe('profit_loss');
      expect(response.body.period).toBe(ReportPeriod.MONTHLY);
      expect(response.body.summary).toBeDefined();
      expect(response.body.dailySummaries).toBeDefined();
      expect(response.body.generatedAt).toBeDefined();

      expect(response.body.summary.totalRevenue).toBe(1200.00);
      expect(response.body.summary.totalExpenses).toBe(300.00);
      expect(response.body.summary.netProfit).toBe(900.00);
    });

    it('should generate revenue summary report', async () => {
      const reportRequest = {
        reportType: 'revenue_summary',
        period: ReportPeriod.WEEKLY,
        startDate: '2024-01-08',
        endDate: '2024-01-21'
      };

      const response = await request(app)
        .post('/api/financial/reports')
        .send(reportRequest)
        .expect(200);

      expect(response.body.reportType).toBe('revenue_summary');
      expect(response.body.period).toBe(ReportPeriod.WEEKLY);
    });

    it('should require valid date range', async () => {
      const reportRequest = {
        reportType: 'profit_loss',
        period: ReportPeriod.MONTHLY,
        startDate: 'invalid-date',
        endDate: '2024-01-31'
      };

      await request(app)
        .post('/api/financial/reports')
        .send(reportRequest)
        .expect(400);
    });
  });

  describe('GET /api/financial/metrics', () => {
    beforeEach(async () => {
      // Create current period data
      await request(app)
        .post('/api/financial/revenue')
        .send({
          tenantId: testTenantId,
          source: RevenueSource.ORDER_SALE,
          amount: 2000.00,
          currency: 'USD',
          date: new Date('2024-01-15'),
          description: 'Metrics test revenue'
        });

      await request(app)
        .post('/api/financial/expenses')
        .send({
          tenantId: testTenantId,
          category: ExpenseCategory.INGREDIENTS,
          amount: 600.00,
          currency: 'USD',
          date: new Date('2024-01-15'),
          description: 'Metrics test expense'
        });
    });

    it('should generate financial metrics', async () => {
      const response = await request(app)
        .get('/api/financial/metrics?period=monthly&startDate=2024-01-01&endDate=2024-01-31')
        .expect(200);

      expect(response.body.tenantId).toBe(testTenantId);
      expect(response.body.period).toBe('monthly');
      expect(response.body.totalRevenue).toBe(2000.00);
      expect(response.body.totalExpenses).toBe(600.00);
      expect(response.body.netProfit).toBe(1400.00);
      expect(response.body.profitMargin).toBe(70.00);
      expect(response.body.totalOrders).toBe(1);
      expect(response.body.averageOrderValue).toBe(2000.00);
      expect(response.body.topExpenseCategories).toBeDefined();
      expect(response.body.topRevenueSource).toBeDefined();
    });

    it('should require valid date range', async () => {
      await request(app)
        .get('/api/financial/metrics?period=monthly&startDate=invalid&endDate=2024-01-31')
        .expect(400);
    });
  });

  describe('GET /api/financial/tax-report', () => {
    beforeEach(async () => {
      // Create tax-relevant data
      await request(app)
        .post('/api/financial/revenue')
        .send({
          tenantId: testTenantId,
          source: RevenueSource.ORDER_SALE,
          amount: 20000.00,
          currency: 'USD',
          date: new Date('2024-03-15'),
          description: 'Q1 Revenue',
          taxAmount: 1600.00
        });

      await request(app)
        .post('/api/financial/expenses')
        .send({
          tenantId: testTenantId,
          category: ExpenseCategory.INGREDIENTS,
          amount: 6000.00,
          currency: 'USD',
          date: new Date('2024-03-15'),
          description: 'Q1 Ingredients',
          taxDeductible: true
        });
    });

    it('should generate annual tax report', async () => {
      const response = await request(app)
        .get('/api/financial/tax-report?taxYear=2024')
        .expect(200);

      expect(response.body.tenantId).toBe(testTenantId);
      expect(response.body.taxYear).toBe(2024);
      expect(response.body.totalRevenue).toBe(20000.00);
      expect(response.body.totalExpenses).toBe(6000.00);
      expect(response.body.taxableIncome).toBe(14000.00);
      expect(response.body.salesTaxCollected).toBe(1600.00);
      expect(response.body.deductibleExpenses).toBe(6000.00);
      expect(response.body.revenueBySource).toBeDefined();
      expect(response.body.expensesByCategory).toBeDefined();
    });

    it('should generate quarterly tax report', async () => {
      const response = await request(app)
        .get('/api/financial/tax-report?taxYear=2024&quarter=1')
        .expect(200);

      expect(response.body.quarter).toBe(1);
      expect(response.body.totalRevenue).toBe(20000.00);
    });

    it('should validate tax year', async () => {
      await request(app)
        .get('/api/financial/tax-report?taxYear=1999')
        .expect(400);
    });

    it('should validate quarter', async () => {
      await request(app)
        .get('/api/financial/tax-report?taxYear=2024&quarter=5')
        .expect(400);
    });
  });

  describe('GET /api/financial/dashboard', () => {
    beforeEach(async () => {
      // Create dashboard test data
      await request(app)
        .post('/api/financial/revenue')
        .send({
          tenantId: testTenantId,
          source: RevenueSource.ORDER_SALE,
          amount: 1000.00,
          currency: 'USD',
          date: new Date(),
          description: 'Dashboard revenue'
        });

      await request(app)
        .post('/api/financial/expenses')
        .send({
          tenantId: testTenantId,
          category: ExpenseCategory.INGREDIENTS,
          amount: 250.00,
          currency: 'USD',
          date: new Date(),
          description: 'Dashboard expense'
        });
    });

    it('should return comprehensive dashboard data', async () => {
      const response = await request(app)
        .get('/api/financial/dashboard?period=monthly')
        .expect(200);

      expect(response.body.summary).toBeDefined();
      expect(response.body.metrics).toBeDefined();
      expect(response.body.recentTransactions).toBeDefined();
      expect(response.body.dailySummaries).toBeDefined();

      expect(response.body.summary.totalRevenue).toBe(1000.00);
      expect(response.body.summary.totalExpenses).toBe(250.00);
      expect(response.body.summary.netProfit).toBe(750.00);

      expect(Array.isArray(response.body.recentTransactions)).toBe(true);
      expect(Array.isArray(response.body.dailySummaries)).toBe(true);
    });

    it('should handle different periods', async () => {
      const weeklyResponse = await request(app)
        .get('/api/financial/dashboard?period=weekly')
        .expect(200);

      expect(weeklyResponse.body.summary.period).toBe('weekly');
    });
  });

  describe('POST /api/financial/process-recurring', () => {
    it('should process recurring expenses', async () => {
      const response = await request(app)
        .post('/api/financial/process-recurring')
        .expect(200);

      expect(response.body.processedCount).toBeDefined();
      expect(typeof response.body.processedCount).toBe('number');
      expect(response.body.processedCount).toBeGreaterThanOrEqual(0);
    });
  });

  describe('GET /api/financial/validate', () => {
    beforeEach(async () => {
      await request(app)
        .post('/api/financial/revenue')
        .send({
          tenantId: testTenantId,
          source: RevenueSource.ORDER_SALE,
          amount: 600.00,
          currency: 'USD',
          date: new Date('2024-01-15'),
          description: 'Validation test revenue'
        });

      await request(app)
        .post('/api/financial/expenses')
        .send({
          tenantId: testTenantId,
          category: ExpenseCategory.INGREDIENTS,
          amount: 180.00,
          currency: 'USD',
          date: new Date('2024-01-15'),
          description: 'Validation test expense'
        });
    });

    it('should validate financial data integrity', async () => {
      const response = await request(app)
        .get('/api/financial/validate?startDate=2024-01-01&endDate=2024-01-31')
        .expect(200);

      expect(response.body.isValid).toBeDefined();
      expect(response.body.issues).toBeDefined();
      expect(response.body.summary).toBeDefined();

      expect(response.body.summary.totalTransactions).toBe(2);
      expect(response.body.summary.totalRevenue).toBe(600.00);
      expect(response.body.summary.totalExpenses).toBe(180.00);
      expect(response.body.summary.orphanedTransactions).toBe(0);

      expect(Array.isArray(response.body.issues)).toBe(true);
    });

    it('should require valid date range', async () => {
      await request(app)
        .get('/api/financial/validate?startDate=invalid&endDate=2024-01-31')
        .expect(400);
    });
  });
});