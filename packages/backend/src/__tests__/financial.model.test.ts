import { Pool } from 'pg';
import { 
  RevenueSource, 
  ExpenseCategory, 
  ReportPeriod,
  CreateRevenueRecordRequest,
  CreateExpenseRecordRequest,
  UpdateExpenseRecordRequest,
  FinancialSearchParams,
  TransactionType
} from '@bakery-crm-erp/shared';
import { FinancialModel } from '../models/financial.model';
import { setupTestDatabase, cleanupTestDatabase, createTestTenant } from './setup';

describe('FinancialModel', () => {
  let pool: Pool;
  let financialModel: FinancialModel;
  let testTenantId: string;

  beforeAll(async () => {
    pool = await setupTestDatabase();
    financialModel = new FinancialModel(pool);
  });

  beforeEach(async () => {
    testTenantId = await createTestTenant(pool);
  });

  afterAll(async () => {
    await cleanupTestDatabase(pool);
  });

  describe('createRevenueRecord', () => {
    it('should create a revenue record successfully', async () => {
      const data: CreateRevenueRecordRequest = {
        tenantId: testTenantId,
        source: RevenueSource.ORDER_SALE,
        amount: 150.00,
        currency: 'USD',
        date: new Date('2024-01-15'),
        description: 'Order #12345 - Wedding cake',
        taxAmount: 12.00
      };

      const revenueRecord = await financialModel.createRevenueRecord(data);

      expect(revenueRecord).toBeDefined();
      expect(revenueRecord.id).toBeDefined();
      expect(revenueRecord.tenantId).toBe(testTenantId);
      expect(revenueRecord.source).toBe(RevenueSource.ORDER_SALE);
      expect(revenueRecord.amount).toBe(150.00);
      expect(revenueRecord.currency).toBe('USD');
      expect(revenueRecord.description).toBe('Order #12345 - Wedding cake');
      expect(revenueRecord.taxAmount).toBe(12.00);
      expect(revenueRecord.netAmount).toBe(138.00);
      expect(revenueRecord.createdAt).toBeDefined();
      expect(revenueRecord.updatedAt).toBeDefined();
    });

    it('should create revenue record with order ID', async () => {
      const data: CreateRevenueRecordRequest = {
        tenantId: testTenantId,
        source: RevenueSource.ORDER_SALE,
        amount: 75.50,
        currency: 'USD',
        date: new Date('2024-01-15'),
        orderId: '550e8400-e29b-41d4-a716-446655440000',
        description: 'Order payment',
        customerId: '550e8400-e29b-41d4-a716-446655440001'
      };

      const revenueRecord = await financialModel.createRevenueRecord(data);

      expect(revenueRecord.orderId).toBe('550e8400-e29b-41d4-a716-446655440000');
      expect(revenueRecord.customerId).toBe('550e8400-e29b-41d4-a716-446655440001');
      expect(revenueRecord.netAmount).toBe(75.50);
    });

    it('should handle subscription revenue', async () => {
      const data: CreateRevenueRecordRequest = {
        tenantId: testTenantId,
        source: RevenueSource.SUBSCRIPTION,
        amount: 29.99,
        currency: 'USD',
        date: new Date('2024-01-01'),
        subscriptionId: '550e8400-e29b-41d4-a716-446655440002',
        description: 'Monthly subscription payment'
      };

      const revenueRecord = await financialModel.createRevenueRecord(data);

      expect(revenueRecord.source).toBe(RevenueSource.SUBSCRIPTION);
      expect(revenueRecord.subscriptionId).toBe('550e8400-e29b-41d4-a716-446655440002');
      expect(revenueRecord.amount).toBe(29.99);
    });
  });

  describe('createExpenseRecord', () => {
    it('should create an expense record successfully', async () => {
      const data: CreateExpenseRecordRequest = {
        tenantId: testTenantId,
        category: ExpenseCategory.INGREDIENTS,
        amount: 85.75,
        currency: 'USD',
        date: new Date('2024-01-15'),
        description: 'Flour and sugar purchase',
        vendorName: 'Local Supplier Co.',
        taxAmount: 6.86,
        taxDeductible: true
      };

      const expenseRecord = await financialModel.createExpenseRecord(data);

      expect(expenseRecord).toBeDefined();
      expect(expenseRecord.id).toBeDefined();
      expect(expenseRecord.tenantId).toBe(testTenantId);
      expect(expenseRecord.category).toBe(ExpenseCategory.INGREDIENTS);
      expect(expenseRecord.amount).toBe(85.75);
      expect(expenseRecord.currency).toBe('USD');
      expect(expenseRecord.description).toBe('Flour and sugar purchase');
      expect(expenseRecord.vendorName).toBe('Local Supplier Co.');
      expect(expenseRecord.taxAmount).toBe(6.86);
      expect(expenseRecord.taxDeductible).toBe(true);
      expect(expenseRecord.isRecurring).toBe(false);
      expect(expenseRecord.createdAt).toBeDefined();
      expect(expenseRecord.updatedAt).toBeDefined();
    });

    it('should create recurring expense record', async () => {
      const data: CreateExpenseRecordRequest = {
        tenantId: testTenantId,
        category: ExpenseCategory.RENT,
        amount: 1200.00,
        currency: 'USD',
        date: new Date('2024-01-01'),
        description: 'Monthly kitchen rent',
        isRecurring: true,
        recurringFrequency: 'monthly'
      };

      const expenseRecord = await financialModel.createExpenseRecord(data);

      expect(expenseRecord.isRecurring).toBe(true);
      expect(expenseRecord.recurringFrequency).toBe('monthly');
      expect(expenseRecord.nextRecurrenceDate).toBeDefined();
      
      // Check that next recurrence date is one month later
      const expectedNextDate = new Date('2024-02-01');
      expect(expenseRecord.nextRecurrenceDate?.toDateString()).toBe(expectedNextDate.toDateString());
    });

    it('should handle different recurring frequencies', async () => {
      const frequencies = [
        { freq: 'daily' as const, expectedDays: 1 },
        { freq: 'weekly' as const, expectedDays: 7 },
        { freq: 'yearly' as const, expectedDays: 365 }
      ];

      for (const { freq, expectedDays } of frequencies) {
        const data: CreateExpenseRecordRequest = {
          tenantId: testTenantId,
          category: ExpenseCategory.UTILITIES,
          amount: 100.00,
          currency: 'USD',
          date: new Date('2024-01-01'),
          description: `${freq} expense`,
          isRecurring: true,
          recurringFrequency: freq
        };

        const expenseRecord = await financialModel.createExpenseRecord(data);
        
        expect(expenseRecord.recurringFrequency).toBe(freq);
        expect(expenseRecord.nextRecurrenceDate).toBeDefined();
        
        if (freq !== 'yearly') {
          const baseDate = new Date('2024-01-01');
          const expectedDate = new Date(baseDate.getTime() + expectedDays * 24 * 60 * 60 * 1000);
          expect(expenseRecord.nextRecurrenceDate?.toDateString()).toBe(expectedDate.toDateString());
        }
      }
    });
  });

  describe('updateExpenseRecord', () => {
    it('should update expense record successfully', async () => {
      // Create expense record first
      const createData: CreateExpenseRecordRequest = {
        tenantId: testTenantId,
        category: ExpenseCategory.EQUIPMENT,
        amount: 500.00,
        currency: 'USD',
        date: new Date('2024-01-15'),
        description: 'Stand mixer'
      };

      const created = await financialModel.createExpenseRecord(createData);

      // Update the record
      const updateData: UpdateExpenseRecordRequest = {
        amount: 450.00,
        description: 'Stand mixer - discounted',
        vendorName: 'Kitchen Supply Store',
        taxDeductible: true
      };

      const updated = await financialModel.updateExpenseRecord(created.id, updateData, testTenantId);

      expect(updated.id).toBe(created.id);
      expect(updated.amount).toBe(450.00);
      expect(updated.description).toBe('Stand mixer - discounted');
      expect(updated.vendorName).toBe('Kitchen Supply Store');
      expect(updated.taxDeductible).toBe(true);
      expect(updated.category).toBe(ExpenseCategory.EQUIPMENT); // Unchanged
      expect(updated.updatedAt.getTime()).toBeGreaterThan(created.updatedAt.getTime());
    });

    it('should throw error when updating non-existent expense', async () => {
      const updateData: UpdateExpenseRecordRequest = {
        amount: 100.00
      };

      await expect(
        financialModel.updateExpenseRecord('550e8400-e29b-41d4-a716-446655440000', updateData, testTenantId)
      ).rejects.toThrow('not found');
    });
  });

  describe('getRevenueRecord', () => {
    it('should retrieve revenue record by ID', async () => {
      const data: CreateRevenueRecordRequest = {
        tenantId: testTenantId,
        source: RevenueSource.ORDER_SALE,
        amount: 200.00,
        currency: 'USD',
        date: new Date('2024-01-15'),
        description: 'Test revenue'
      };

      const created = await financialModel.createRevenueRecord(data);
      const retrieved = await financialModel.getRevenueRecord(created.id, testTenantId);

      expect(retrieved).toBeDefined();
      expect(retrieved!.id).toBe(created.id);
      expect(retrieved!.amount).toBe(200.00);
      expect(retrieved!.description).toBe('Test revenue');
    });

    it('should return null for non-existent revenue record', async () => {
      const retrieved = await financialModel.getRevenueRecord('550e8400-e29b-41d4-a716-446655440000', testTenantId);
      expect(retrieved).toBeNull();
    });
  });

  describe('getExpenseRecord', () => {
    it('should retrieve expense record by ID', async () => {
      const data: CreateExpenseRecordRequest = {
        tenantId: testTenantId,
        category: ExpenseCategory.SUPPLIES,
        amount: 50.00,
        currency: 'USD',
        date: new Date('2024-01-15'),
        description: 'Packaging supplies'
      };

      const created = await financialModel.createExpenseRecord(data);
      const retrieved = await financialModel.getExpenseRecord(created.id, testTenantId);

      expect(retrieved).toBeDefined();
      expect(retrieved!.id).toBe(created.id);
      expect(retrieved!.amount).toBe(50.00);
      expect(retrieved!.description).toBe('Packaging supplies');
    });

    it('should return null for non-existent expense record', async () => {
      const retrieved = await financialModel.getExpenseRecord('550e8400-e29b-41d4-a716-446655440000', testTenantId);
      expect(retrieved).toBeNull();
    });
  });

  describe('deleteExpenseRecord', () => {
    it('should delete expense record successfully', async () => {
      const data: CreateExpenseRecordRequest = {
        tenantId: testTenantId,
        category: ExpenseCategory.OTHER,
        amount: 25.00,
        currency: 'USD',
        date: new Date('2024-01-15'),
        description: 'Miscellaneous expense'
      };

      const created = await financialModel.createExpenseRecord(data);
      const deleted = await financialModel.deleteExpenseRecord(created.id, testTenantId);

      expect(deleted).toBe(true);

      // Verify it's actually deleted
      const retrieved = await financialModel.getExpenseRecord(created.id, testTenantId);
      expect(retrieved).toBeNull();
    });

    it('should return false when deleting non-existent expense', async () => {
      const deleted = await financialModel.deleteExpenseRecord('550e8400-e29b-41d4-a716-446655440000', testTenantId);
      expect(deleted).toBe(false);
    });
  });

  describe('searchTransactions', () => {
    beforeEach(async () => {
      // Create test data
      await financialModel.createRevenueRecord({
        tenantId: testTenantId,
        source: RevenueSource.ORDER_SALE,
        amount: 100.00,
        currency: 'USD',
        date: new Date('2024-01-15'),
        description: 'Order revenue'
      });

      await financialModel.createExpenseRecord({
        tenantId: testTenantId,
        category: ExpenseCategory.INGREDIENTS,
        amount: 50.00,
        currency: 'USD',
        date: new Date('2024-01-16'),
        description: 'Ingredient purchase'
      });
    });

    it('should search all transactions', async () => {
      const params: FinancialSearchParams = {
        tenantId: testTenantId,
        pagination: { page: 1, limit: 10 }
      };

      const result = await financialModel.searchTransactions(params);

      expect(result.data).toHaveLength(2);
      expect(result.total).toBe(2);
      expect(result.page).toBe(1);
      expect(result.limit).toBe(10);
      expect(result.totalPages).toBe(1);
    });

    it('should filter by transaction type', async () => {
      const params: FinancialSearchParams = {
        tenantId: testTenantId,
        type: TransactionType.REVENUE,
        pagination: { page: 1, limit: 10 }
      };

      const result = await financialModel.searchTransactions(params);

      expect(result.data).toHaveLength(1);
      expect(result.data[0].type).toBe(TransactionType.REVENUE);
    });

    it('should filter by category', async () => {
      const params: FinancialSearchParams = {
        tenantId: testTenantId,
        category: ExpenseCategory.INGREDIENTS,
        pagination: { page: 1, limit: 10 }
      };

      const result = await financialModel.searchTransactions(params);

      expect(result.data).toHaveLength(1);
      expect(result.data[0].category).toBe(ExpenseCategory.INGREDIENTS);
    });

    it('should filter by date range', async () => {
      const params: FinancialSearchParams = {
        tenantId: testTenantId,
        dateRange: {
          start: new Date('2024-01-15'),
          end: new Date('2024-01-15')
        },
        pagination: { page: 1, limit: 10 }
      };

      const result = await financialModel.searchTransactions(params);

      expect(result.data).toHaveLength(1);
      expect(result.data[0].description).toBe('Order revenue');
    });

    it('should filter by amount range', async () => {
      const params: FinancialSearchParams = {
        tenantId: testTenantId,
        minAmount: 75.00,
        maxAmount: 125.00,
        pagination: { page: 1, limit: 10 }
      };

      const result = await financialModel.searchTransactions(params);

      expect(result.data).toHaveLength(1);
      expect(result.data[0].amount).toBe(100.00);
    });

    it('should search by description', async () => {
      const params: FinancialSearchParams = {
        tenantId: testTenantId,
        query: 'ingredient',
        pagination: { page: 1, limit: 10 }
      };

      const result = await financialModel.searchTransactions(params);

      expect(result.data).toHaveLength(1);
      expect(result.data[0].description).toContain('Ingredient');
    });

    it('should handle pagination', async () => {
      const params: FinancialSearchParams = {
        tenantId: testTenantId,
        pagination: { page: 1, limit: 1 }
      };

      const result = await financialModel.searchTransactions(params);

      expect(result.data).toHaveLength(1);
      expect(result.total).toBe(2);
      expect(result.totalPages).toBe(2);
    });

    it('should sort results', async () => {
      const params: FinancialSearchParams = {
        tenantId: testTenantId,
        sortBy: 'amount',
        sortDirection: 'asc',
        pagination: { page: 1, limit: 10 }
      };

      const result = await financialModel.searchTransactions(params);

      expect(result.data).toHaveLength(2);
      expect(result.data[0].amount).toBe(50.00);
      expect(result.data[1].amount).toBe(100.00);
    });
  });

  describe('generateFinancialSummary', () => {
    beforeEach(async () => {
      // Create test data for summary
      await financialModel.createRevenueRecord({
        tenantId: testTenantId,
        source: RevenueSource.ORDER_SALE,
        amount: 500.00,
        currency: 'USD',
        date: new Date('2024-01-15'),
        description: 'Order 1'
      });

      await financialModel.createRevenueRecord({
        tenantId: testTenantId,
        source: RevenueSource.SUBSCRIPTION,
        amount: 29.99,
        currency: 'USD',
        date: new Date('2024-01-16'),
        description: 'Subscription'
      });

      await financialModel.createExpenseRecord({
        tenantId: testTenantId,
        category: ExpenseCategory.INGREDIENTS,
        amount: 150.00,
        currency: 'USD',
        date: new Date('2024-01-17'),
        description: 'Ingredients'
      });

      await financialModel.createExpenseRecord({
        tenantId: testTenantId,
        category: ExpenseCategory.RENT,
        amount: 200.00,
        currency: 'USD',
        date: new Date('2024-01-18'),
        description: 'Rent'
      });
    });

    it('should generate financial summary correctly', async () => {
      const startDate = new Date('2024-01-01');
      const endDate = new Date('2024-01-31');

      const summary = await financialModel.generateFinancialSummary(
        testTenantId,
        ReportPeriod.MONTHLY,
        startDate,
        endDate
      );

      expect(summary.period).toBe(ReportPeriod.MONTHLY);
      expect(summary.startDate).toEqual(startDate);
      expect(summary.endDate).toEqual(endDate);
      expect(summary.totalRevenue).toBe(529.99);
      expect(summary.totalExpenses).toBe(350.00);
      expect(summary.netProfit).toBe(179.99);
      expect(summary.profitMargin).toBeCloseTo(33.96, 2);
      expect(summary.currency).toBe('USD');

      // Check revenue by source
      expect(summary.revenueBySource[RevenueSource.ORDER_SALE]).toBe(500.00);
      expect(summary.revenueBySource[RevenueSource.SUBSCRIPTION]).toBe(29.99);
      expect(summary.revenueBySource[RevenueSource.OTHER]).toBe(0);

      // Check expenses by category
      expect(summary.expensesByCategory[ExpenseCategory.INGREDIENTS]).toBe(150.00);
      expect(summary.expensesByCategory[ExpenseCategory.RENT]).toBe(200.00);
      expect(summary.expensesByCategory[ExpenseCategory.EQUIPMENT]).toBe(0);
    });

    it('should handle empty date range', async () => {
      const startDate = new Date('2024-02-01');
      const endDate = new Date('2024-02-28');

      const summary = await financialModel.generateFinancialSummary(
        testTenantId,
        ReportPeriod.MONTHLY,
        startDate,
        endDate
      );

      expect(summary.totalRevenue).toBe(0);
      expect(summary.totalExpenses).toBe(0);
      expect(summary.netProfit).toBe(0);
      expect(summary.profitMargin).toBe(0);
    });
  });

  describe('generateDailyFinancialSummaries', () => {
    beforeEach(async () => {
      // Create test data for different days
      await financialModel.createRevenueRecord({
        tenantId: testTenantId,
        source: RevenueSource.ORDER_SALE,
        amount: 100.00,
        currency: 'USD',
        date: new Date('2024-01-15'),
        description: 'Order 1'
      });

      await financialModel.createRevenueRecord({
        tenantId: testTenantId,
        source: RevenueSource.ORDER_SALE,
        amount: 150.00,
        currency: 'USD',
        date: new Date('2024-01-15'),
        description: 'Order 2'
      });

      await financialModel.createExpenseRecord({
        tenantId: testTenantId,
        category: ExpenseCategory.INGREDIENTS,
        amount: 50.00,
        currency: 'USD',
        date: new Date('2024-01-15'),
        description: 'Ingredients'
      });

      await financialModel.createRevenueRecord({
        tenantId: testTenantId,
        source: RevenueSource.ORDER_SALE,
        amount: 200.00,
        currency: 'USD',
        date: new Date('2024-01-16'),
        description: 'Order 3'
      });
    });

    it('should generate daily summaries correctly', async () => {
      const startDate = new Date('2024-01-15');
      const endDate = new Date('2024-01-16');

      const dailySummaries = await financialModel.generateDailyFinancialSummaries(
        testTenantId,
        startDate,
        endDate
      );

      expect(dailySummaries).toHaveLength(2);

      // Check first day (2024-01-15)
      const day1 = dailySummaries.find(d => d.date.toDateString() === new Date('2024-01-15').toDateString());
      expect(day1).toBeDefined();
      expect(day1!.revenue).toBe(250.00);
      expect(day1!.expenses).toBe(50.00);
      expect(day1!.netProfit).toBe(200.00);
      expect(day1!.orderCount).toBe(2);
      expect(day1!.averageOrderValue).toBe(125.00);

      // Check second day (2024-01-16)
      const day2 = dailySummaries.find(d => d.date.toDateString() === new Date('2024-01-16').toDateString());
      expect(day2).toBeDefined();
      expect(day2!.revenue).toBe(200.00);
      expect(day2!.expenses).toBe(0);
      expect(day2!.netProfit).toBe(200.00);
      expect(day2!.orderCount).toBe(1);
      expect(day2!.averageOrderValue).toBe(200.00);
    });
  });

  describe('generateFinancialMetrics', () => {
    beforeEach(async () => {
      // Create current period data
      await financialModel.createRevenueRecord({
        tenantId: testTenantId,
        source: RevenueSource.ORDER_SALE,
        amount: 1000.00,
        currency: 'USD',
        date: new Date('2024-01-15'),
        description: 'Current period revenue'
      });

      await financialModel.createExpenseRecord({
        tenantId: testTenantId,
        category: ExpenseCategory.INGREDIENTS,
        amount: 300.00,
        currency: 'USD',
        date: new Date('2024-01-15'),
        description: 'Current period expense'
      });

      // Create previous period data for growth calculation
      await financialModel.createRevenueRecord({
        tenantId: testTenantId,
        source: RevenueSource.ORDER_SALE,
        amount: 800.00,
        currency: 'USD',
        date: new Date('2023-12-15'),
        description: 'Previous period revenue'
      });

      await financialModel.createExpenseRecord({
        tenantId: testTenantId,
        category: ExpenseCategory.INGREDIENTS,
        amount: 250.00,
        currency: 'USD',
        date: new Date('2023-12-15'),
        description: 'Previous period expense'
      });
    });

    it('should generate financial metrics with growth calculations', async () => {
      const startDate = new Date('2024-01-01');
      const endDate = new Date('2024-01-31');

      const metrics = await financialModel.generateFinancialMetrics(
        testTenantId,
        ReportPeriod.MONTHLY,
        startDate,
        endDate
      );

      expect(metrics.tenantId).toBe(testTenantId);
      expect(metrics.period).toBe(ReportPeriod.MONTHLY);
      expect(metrics.totalRevenue).toBe(1000.00);
      expect(metrics.totalExpenses).toBe(300.00);
      expect(metrics.netProfit).toBe(700.00);
      expect(metrics.profitMargin).toBe(70.00);
      expect(metrics.totalOrders).toBe(1);
      expect(metrics.averageOrderValue).toBe(1000.00);
      expect(metrics.revenueGrowth).toBe(25.00); // (1000 - 800) / 800 * 100
      expect(metrics.expenseGrowth).toBe(20.00); // (300 - 250) / 250 * 100
      expect(metrics.currency).toBe('USD');

      expect(metrics.topExpenseCategories).toHaveLength(1);
      expect(metrics.topExpenseCategories[0].category).toBe(ExpenseCategory.INGREDIENTS);
      expect(metrics.topExpenseCategories[0].amount).toBe(300.00);
      expect(metrics.topExpenseCategories[0].percentage).toBe(100.00);

      expect(metrics.topRevenueSource).toHaveLength(1);
      expect(metrics.topRevenueSource[0].source).toBe(RevenueSource.ORDER_SALE);
      expect(metrics.topRevenueSource[0].amount).toBe(1000.00);
      expect(metrics.topRevenueSource[0].percentage).toBe(100.00);
    });
  });

  describe('generateTaxReport', () => {
    beforeEach(async () => {
      // Create test data for tax year 2024
      await financialModel.createRevenueRecord({
        tenantId: testTenantId,
        source: RevenueSource.ORDER_SALE,
        amount: 10000.00,
        currency: 'USD',
        date: new Date('2024-03-15'),
        description: 'Q1 Revenue',
        taxAmount: 800.00
      });

      await financialModel.createExpenseRecord({
        tenantId: testTenantId,
        category: ExpenseCategory.INGREDIENTS,
        amount: 3000.00,
        currency: 'USD',
        date: new Date('2024-03-15'),
        description: 'Q1 Ingredients',
        taxDeductible: true
      });

      await financialModel.createExpenseRecord({
        tenantId: testTenantId,
        category: ExpenseCategory.EQUIPMENT,
        amount: 2000.00,
        currency: 'USD',
        date: new Date('2024-03-15'),
        description: 'Q1 Equipment',
        taxDeductible: true
      });
    });

    it('should generate annual tax report', async () => {
      const taxReport = await financialModel.generateTaxReport(testTenantId, 2024);

      expect(taxReport.id).toBe(`tax-report-${testTenantId}-2024`);
      expect(taxReport.tenantId).toBe(testTenantId);
      expect(taxReport.taxYear).toBe(2024);
      expect(taxReport.quarter).toBeUndefined();
      expect(taxReport.totalRevenue).toBe(10000.00);
      expect(taxReport.totalExpenses).toBe(5000.00);
      expect(taxReport.taxableIncome).toBe(5000.00);
      expect(taxReport.salesTaxCollected).toBe(800.00);
      expect(taxReport.salesTaxOwed).toBe(800.00);
      expect(taxReport.deductibleExpenses).toBe(5000.00);
      expect(taxReport.currency).toBe('USD');
      expect(taxReport.generatedAt).toBeDefined();

      expect(taxReport.revenueBySource[RevenueSource.ORDER_SALE]).toBe(10000.00);
      expect(taxReport.expensesByCategory[ExpenseCategory.INGREDIENTS]).toBe(3000.00);
      expect(taxReport.expensesByCategory[ExpenseCategory.EQUIPMENT]).toBe(2000.00);
    });

    it('should generate quarterly tax report', async () => {
      const taxReport = await financialModel.generateTaxReport(testTenantId, 2024, 1);

      expect(taxReport.id).toBe(`tax-report-${testTenantId}-2024-q1`);
      expect(taxReport.quarter).toBe(1);
      expect(taxReport.totalRevenue).toBe(10000.00);
      expect(taxReport.totalExpenses).toBe(5000.00);
    });

    it('should handle empty tax period', async () => {
      const taxReport = await financialModel.generateTaxReport(testTenantId, 2023);

      expect(taxReport.totalRevenue).toBe(0);
      expect(taxReport.totalExpenses).toBe(0);
      expect(taxReport.taxableIncome).toBe(0);
      expect(taxReport.salesTaxCollected).toBe(0);
    });
  });

  describe('processRecurringExpenses', () => {
    beforeEach(async () => {
      // Create recurring expense due today
      await financialModel.createExpenseRecord({
        tenantId: testTenantId,
        category: ExpenseCategory.RENT,
        amount: 1000.00,
        currency: 'USD',
        date: new Date('2024-01-01'),
        description: 'Monthly rent',
        isRecurring: true,
        recurringFrequency: 'monthly'
      });

      // Manually set next recurrence date to today for testing
      const client = await pool.connect();
      try {
        await client.query('SET LOCAL app.current_tenant_id TO $1', [testTenantId]);
        await client.query(
          'UPDATE expense_records SET next_recurrence_date = CURRENT_DATE WHERE description = $1',
          ['Monthly rent']
        );
      } finally {
        client.release();
      }
    });

    it('should process recurring expenses', async () => {
      const processedCount = await financialModel.processRecurringExpenses();

      expect(processedCount).toBeGreaterThan(0);

      // Verify new expense was created
      const searchResult = await financialModel.searchTransactions({
        tenantId: testTenantId,
        type: TransactionType.EXPENSE,
        category: ExpenseCategory.RENT,
        pagination: { page: 1, limit: 10 }
      });

      expect(searchResult.data.length).toBeGreaterThan(1);
    });
  });
});