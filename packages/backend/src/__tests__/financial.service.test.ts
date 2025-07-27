import { Pool } from 'pg';
import { 
  RevenueSource, 
  ExpenseCategory, 
  ReportPeriod,
  CreateRevenueRecordRequest,
  CreateExpenseRecordRequest,
  UpdateExpenseRecordRequest,
  FinancialSearchParams,
  GenerateReportRequest,
  TransactionType
} from '@bakery-crm-erp/shared';
import { FinancialService } from '../services/financial.service';
import { setupTestDatabase, cleanupTestDatabase, createTestTenant } from './setup';

describe('FinancialService', () => {
  let pool: Pool;
  let financialService: FinancialService;
  let testTenantId: string;

  beforeAll(async () => {
    pool = await setupTestDatabase();
    financialService = new FinancialService(pool);
  });

  beforeEach(async () => {
    testTenantId = await createTestTenant(pool);
  });

  afterAll(async () => {
    await cleanupTestDatabase(pool);
  });

  describe('createRevenueRecord', () => {
    it('should create revenue record successfully', async () => {
      const data: CreateRevenueRecordRequest = {
        tenantId: testTenantId,
        source: RevenueSource.ORDER_SALE,
        amount: 250.00,
        currency: 'USD',
        date: new Date('2024-01-15'),
        description: 'Birthday cake order',
        taxAmount: 20.00
      };

      const revenueRecord = await financialService.createRevenueRecord(data);

      expect(revenueRecord).toBeDefined();
      expect(revenueRecord.id).toBeDefined();
      expect(revenueRecord.tenantId).toBe(testTenantId);
      expect(revenueRecord.source).toBe(RevenueSource.ORDER_SALE);
      expect(revenueRecord.amount).toBe(250.00);
      expect(revenueRecord.description).toBe('Birthday cake order');
      expect(revenueRecord.taxAmount).toBe(20.00);
      expect(revenueRecord.netAmount).toBe(230.00);
    });

    it('should handle service errors gracefully', async () => {
      const invalidData = {
        tenantId: 'invalid-tenant-id',
        source: RevenueSource.ORDER_SALE,
        amount: 100.00,
        currency: 'USD',
        date: new Date(),
        description: 'Test'
      } as CreateRevenueRecordRequest;

      await expect(financialService.createRevenueRecord(invalidData)).rejects.toThrow();
    });
  });

  describe('createExpenseRecord', () => {
    it('should create expense record successfully', async () => {
      const data: CreateExpenseRecordRequest = {
        tenantId: testTenantId,
        category: ExpenseCategory.INGREDIENTS,
        amount: 125.50,
        currency: 'USD',
        date: new Date('2024-01-15'),
        description: 'Organic flour and eggs',
        vendorName: 'Organic Supplies Inc.',
        taxDeductible: true
      };

      const expenseRecord = await financialService.createExpenseRecord(data);

      expect(expenseRecord).toBeDefined();
      expect(expenseRecord.id).toBeDefined();
      expect(expenseRecord.tenantId).toBe(testTenantId);
      expect(expenseRecord.category).toBe(ExpenseCategory.INGREDIENTS);
      expect(expenseRecord.amount).toBe(125.50);
      expect(expenseRecord.description).toBe('Organic flour and eggs');
      expect(expenseRecord.vendorName).toBe('Organic Supplies Inc.');
      expect(expenseRecord.taxDeductible).toBe(true);
    });

    it('should create recurring expense record', async () => {
      const data: CreateExpenseRecordRequest = {
        tenantId: testTenantId,
        category: ExpenseCategory.UTILITIES,
        amount: 150.00,
        currency: 'USD',
        date: new Date('2024-01-01'),
        description: 'Monthly electricity bill',
        isRecurring: true,
        recurringFrequency: 'monthly'
      };

      const expenseRecord = await financialService.createExpenseRecord(data);

      expect(expenseRecord.isRecurring).toBe(true);
      expect(expenseRecord.recurringFrequency).toBe('monthly');
      expect(expenseRecord.nextRecurrenceDate).toBeDefined();
    });
  });

  describe('updateExpenseRecord', () => {
    it('should update expense record successfully', async () => {
      // Create expense first
      const createData: CreateExpenseRecordRequest = {
        tenantId: testTenantId,
        category: ExpenseCategory.EQUIPMENT,
        amount: 800.00,
        currency: 'USD',
        date: new Date('2024-01-15'),
        description: 'Commercial oven'
      };

      const created = await financialService.createExpenseRecord(createData);

      // Update the expense
      const updateData: UpdateExpenseRecordRequest = {
        amount: 750.00,
        description: 'Commercial oven - negotiated price',
        vendorName: 'Restaurant Equipment Co.',
        taxDeductible: true
      };

      const updated = await financialService.updateExpenseRecord(created.id, updateData, testTenantId);

      expect(updated.id).toBe(created.id);
      expect(updated.amount).toBe(750.00);
      expect(updated.description).toBe('Commercial oven - negotiated price');
      expect(updated.vendorName).toBe('Restaurant Equipment Co.');
      expect(updated.taxDeductible).toBe(true);
    });

    it('should throw error for non-existent expense', async () => {
      const updateData: UpdateExpenseRecordRequest = {
        amount: 100.00
      };

      await expect(
        financialService.updateExpenseRecord('550e8400-e29b-41d4-a716-446655440000', updateData, testTenantId)
      ).rejects.toThrow();
    });
  });

  describe('getRevenueRecord', () => {
    it('should retrieve revenue record by ID', async () => {
      const data: CreateRevenueRecordRequest = {
        tenantId: testTenantId,
        source: RevenueSource.SUBSCRIPTION,
        amount: 49.99,
        currency: 'USD',
        date: new Date('2024-01-01'),
        description: 'Premium subscription'
      };

      const created = await financialService.createRevenueRecord(data);
      const retrieved = await financialService.getRevenueRecord(created.id, testTenantId);

      expect(retrieved).toBeDefined();
      expect(retrieved!.id).toBe(created.id);
      expect(retrieved!.source).toBe(RevenueSource.SUBSCRIPTION);
      expect(retrieved!.amount).toBe(49.99);
    });

    it('should return null for non-existent revenue record', async () => {
      const retrieved = await financialService.getRevenueRecord('550e8400-e29b-41d4-a716-446655440000', testTenantId);
      expect(retrieved).toBeNull();
    });
  });

  describe('getExpenseRecord', () => {
    it('should retrieve expense record by ID', async () => {
      const data: CreateExpenseRecordRequest = {
        tenantId: testTenantId,
        category: ExpenseCategory.MARKETING,
        amount: 200.00,
        currency: 'USD',
        date: new Date('2024-01-15'),
        description: 'Social media advertising'
      };

      const created = await financialService.createExpenseRecord(data);
      const retrieved = await financialService.getExpenseRecord(created.id, testTenantId);

      expect(retrieved).toBeDefined();
      expect(retrieved!.id).toBe(created.id);
      expect(retrieved!.category).toBe(ExpenseCategory.MARKETING);
      expect(retrieved!.amount).toBe(200.00);
    });

    it('should return null for non-existent expense record', async () => {
      const retrieved = await financialService.getExpenseRecord('550e8400-e29b-41d4-a716-446655440000', testTenantId);
      expect(retrieved).toBeNull();
    });
  });

  describe('deleteExpenseRecord', () => {
    it('should delete expense record successfully', async () => {
      const data: CreateExpenseRecordRequest = {
        tenantId: testTenantId,
        category: ExpenseCategory.SUPPLIES,
        amount: 75.00,
        currency: 'USD',
        date: new Date('2024-01-15'),
        description: 'Packaging materials'
      };

      const created = await financialService.createExpenseRecord(data);
      const deleted = await financialService.deleteExpenseRecord(created.id, testTenantId);

      expect(deleted).toBe(true);

      // Verify it's deleted
      const retrieved = await financialService.getExpenseRecord(created.id, testTenantId);
      expect(retrieved).toBeNull();
    });

    it('should return false for non-existent expense', async () => {
      const deleted = await financialService.deleteExpenseRecord('550e8400-e29b-41d4-a716-446655440000', testTenantId);
      expect(deleted).toBe(false);
    });
  });

  describe('searchTransactions', () => {
    beforeEach(async () => {
      // Create test data
      await financialService.createRevenueRecord({
        tenantId: testTenantId,
        source: RevenueSource.ORDER_SALE,
        amount: 300.00,
        currency: 'USD',
        date: new Date('2024-01-15'),
        description: 'Wedding cake order'
      });

      await financialService.createExpenseRecord({
        tenantId: testTenantId,
        category: ExpenseCategory.INGREDIENTS,
        amount: 100.00,
        currency: 'USD',
        date: new Date('2024-01-16'),
        description: 'Premium ingredients'
      });
    });

    it('should search all transactions', async () => {
      const params: FinancialSearchParams = {
        tenantId: testTenantId,
        pagination: { page: 1, limit: 10 }
      };

      const result = await financialService.searchTransactions(params);

      expect(result.data).toHaveLength(2);
      expect(result.total).toBe(2);
    });

    it('should filter by transaction type', async () => {
      const params: FinancialSearchParams = {
        tenantId: testTenantId,
        type: TransactionType.EXPENSE,
        pagination: { page: 1, limit: 10 }
      };

      const result = await financialService.searchTransactions(params);

      expect(result.data).toHaveLength(1);
      expect(result.data[0].type).toBe(TransactionType.EXPENSE);
      expect(result.data[0].category).toBe(ExpenseCategory.INGREDIENTS);
    });

    it('should search by description', async () => {
      const params: FinancialSearchParams = {
        tenantId: testTenantId,
        query: 'wedding',
        pagination: { page: 1, limit: 10 }
      };

      const result = await financialService.searchTransactions(params);

      expect(result.data).toHaveLength(1);
      expect(result.data[0].description).toContain('Wedding');
    });
  });

  describe('generateFinancialSummary', () => {
    beforeEach(async () => {
      // Create comprehensive test data
      await financialService.createRevenueRecord({
        tenantId: testTenantId,
        source: RevenueSource.ORDER_SALE,
        amount: 1200.00,
        currency: 'USD',
        date: new Date('2024-01-15'),
        description: 'Multiple orders'
      });

      await financialService.createRevenueRecord({
        tenantId: testTenantId,
        source: RevenueSource.SUBSCRIPTION,
        amount: 99.99,
        currency: 'USD',
        date: new Date('2024-01-16'),
        description: 'Premium subscription'
      });

      await financialService.createExpenseRecord({
        tenantId: testTenantId,
        category: ExpenseCategory.INGREDIENTS,
        amount: 400.00,
        currency: 'USD',
        date: new Date('2024-01-17'),
        description: 'Monthly ingredients'
      });

      await financialService.createExpenseRecord({
        tenantId: testTenantId,
        category: ExpenseCategory.RENT,
        amount: 500.00,
        currency: 'USD',
        date: new Date('2024-01-18'),
        description: 'Kitchen rent'
      });
    });

    it('should generate comprehensive financial summary', async () => {
      const startDate = new Date('2024-01-01');
      const endDate = new Date('2024-01-31');

      const summary = await financialService.generateFinancialSummary(
        testTenantId,
        ReportPeriod.MONTHLY,
        startDate,
        endDate
      );

      expect(summary.period).toBe(ReportPeriod.MONTHLY);
      expect(summary.totalRevenue).toBe(1299.99);
      expect(summary.totalExpenses).toBe(900.00);
      expect(summary.netProfit).toBe(399.99);
      expect(summary.profitMargin).toBeCloseTo(30.77, 2);

      // Verify revenue breakdown
      expect(summary.revenueBySource[RevenueSource.ORDER_SALE]).toBe(1200.00);
      expect(summary.revenueBySource[RevenueSource.SUBSCRIPTION]).toBe(99.99);

      // Verify expense breakdown
      expect(summary.expensesByCategory[ExpenseCategory.INGREDIENTS]).toBe(400.00);
      expect(summary.expensesByCategory[ExpenseCategory.RENT]).toBe(500.00);
    });

    it('should handle zero revenue scenario', async () => {
      // Create only expenses
      await financialService.createExpenseRecord({
        tenantId: testTenantId,
        category: ExpenseCategory.EQUIPMENT,
        amount: 1000.00,
        currency: 'USD',
        date: new Date('2024-02-15'),
        description: 'New equipment'
      });

      const startDate = new Date('2024-02-01');
      const endDate = new Date('2024-02-28');

      const summary = await financialService.generateFinancialSummary(
        testTenantId,
        ReportPeriod.MONTHLY,
        startDate,
        endDate
      );

      expect(summary.totalRevenue).toBe(0);
      expect(summary.totalExpenses).toBe(1000.00);
      expect(summary.netProfit).toBe(-1000.00);
      expect(summary.profitMargin).toBe(0);
    });
  });

  describe('generateDailyFinancialSummaries', () => {
    beforeEach(async () => {
      // Create data for multiple days
      await financialService.createRevenueRecord({
        tenantId: testTenantId,
        source: RevenueSource.ORDER_SALE,
        amount: 200.00,
        currency: 'USD',
        date: new Date('2024-01-15'),
        description: 'Day 1 order 1'
      });

      await financialService.createRevenueRecord({
        tenantId: testTenantId,
        source: RevenueSource.ORDER_SALE,
        amount: 300.00,
        currency: 'USD',
        date: new Date('2024-01-15'),
        description: 'Day 1 order 2'
      });

      await financialService.createExpenseRecord({
        tenantId: testTenantId,
        category: ExpenseCategory.INGREDIENTS,
        amount: 100.00,
        currency: 'USD',
        date: new Date('2024-01-15'),
        description: 'Day 1 ingredients'
      });

      await financialService.createRevenueRecord({
        tenantId: testTenantId,
        source: RevenueSource.ORDER_SALE,
        amount: 400.00,
        currency: 'USD',
        date: new Date('2024-01-16'),
        description: 'Day 2 order'
      });
    });

    it('should generate accurate daily summaries', async () => {
      const startDate = new Date('2024-01-15');
      const endDate = new Date('2024-01-16');

      const dailySummaries = await financialService.generateDailyFinancialSummaries(
        testTenantId,
        startDate,
        endDate
      );

      expect(dailySummaries).toHaveLength(2);

      // Check day 1 (2024-01-15)
      const day1 = dailySummaries.find(d => d.date.toDateString() === new Date('2024-01-15').toDateString());
      expect(day1).toBeDefined();
      expect(day1!.revenue).toBe(500.00);
      expect(day1!.expenses).toBe(100.00);
      expect(day1!.netProfit).toBe(400.00);
      expect(day1!.orderCount).toBe(2);
      expect(day1!.averageOrderValue).toBe(250.00);

      // Check day 2 (2024-01-16)
      const day2 = dailySummaries.find(d => d.date.toDateString() === new Date('2024-01-16').toDateString());
      expect(day2).toBeDefined();
      expect(day2!.revenue).toBe(400.00);
      expect(day2!.expenses).toBe(0);
      expect(day2!.netProfit).toBe(400.00);
      expect(day2!.orderCount).toBe(1);
      expect(day2!.averageOrderValue).toBe(400.00);
    });
  });

  describe('generateFinancialReport', () => {
    beforeEach(async () => {
      // Create test data for report
      await financialService.createRevenueRecord({
        tenantId: testTenantId,
        source: RevenueSource.ORDER_SALE,
        amount: 2000.00,
        currency: 'USD',
        date: new Date('2024-01-15'),
        description: 'Report test revenue'
      });

      await financialService.createExpenseRecord({
        tenantId: testTenantId,
        category: ExpenseCategory.INGREDIENTS,
        amount: 600.00,
        currency: 'USD',
        date: new Date('2024-01-15'),
        description: 'Report test expense'
      });
    });

    it('should generate comprehensive financial report', async () => {
      const request: GenerateReportRequest = {
        tenantId: testTenantId,
        reportType: 'profit_loss',
        period: ReportPeriod.MONTHLY,
        startDate: new Date('2024-01-01'),
        endDate: new Date('2024-01-31')
      };

      const report = await financialService.generateFinancialReport(request);

      expect(report.id).toBeDefined();
      expect(report.tenantId).toBe(testTenantId);
      expect(report.reportType).toBe('profit_loss');
      expect(report.period).toBe(ReportPeriod.MONTHLY);
      expect(report.summary).toBeDefined();
      expect(report.dailySummaries).toBeDefined();
      expect(report.generatedAt).toBeDefined();

      // Verify summary data
      expect(report.summary.totalRevenue).toBe(2000.00);
      expect(report.summary.totalExpenses).toBe(600.00);
      expect(report.summary.netProfit).toBe(1400.00);

      // Verify daily summaries
      expect(report.dailySummaries.length).toBeGreaterThan(0);
    });

    it('should generate revenue summary report', async () => {
      const request: GenerateReportRequest = {
        tenantId: testTenantId,
        reportType: 'revenue_summary',
        period: ReportPeriod.WEEKLY,
        startDate: new Date('2024-01-08'),
        endDate: new Date('2024-01-21')
      };

      const report = await financialService.generateFinancialReport(request);

      expect(report.reportType).toBe('revenue_summary');
      expect(report.period).toBe(ReportPeriod.WEEKLY);
      expect(report.summary.totalRevenue).toBe(2000.00);
    });
  });

  describe('generateFinancialMetrics', () => {
    beforeEach(async () => {
      // Create current period data
      await financialService.createRevenueRecord({
        tenantId: testTenantId,
        source: RevenueSource.ORDER_SALE,
        amount: 1500.00,
        currency: 'USD',
        date: new Date('2024-01-15'),
        description: 'Current metrics revenue'
      });

      await financialService.createExpenseRecord({
        tenantId: testTenantId,
        category: ExpenseCategory.INGREDIENTS,
        amount: 450.00,
        currency: 'USD',
        date: new Date('2024-01-15'),
        description: 'Current metrics expense'
      });

      // Create previous period data for growth calculation
      await financialService.createRevenueRecord({
        tenantId: testTenantId,
        source: RevenueSource.ORDER_SALE,
        amount: 1200.00,
        currency: 'USD',
        date: new Date('2023-12-15'),
        description: 'Previous metrics revenue'
      });

      await financialService.createExpenseRecord({
        tenantId: testTenantId,
        category: ExpenseCategory.INGREDIENTS,
        amount: 400.00,
        currency: 'USD',
        date: new Date('2023-12-15'),
        description: 'Previous metrics expense'
      });
    });

    it('should generate comprehensive financial metrics', async () => {
      const startDate = new Date('2024-01-01');
      const endDate = new Date('2024-01-31');

      const metrics = await financialService.generateFinancialMetrics(
        testTenantId,
        ReportPeriod.MONTHLY,
        startDate,
        endDate
      );

      expect(metrics.tenantId).toBe(testTenantId);
      expect(metrics.period).toBe(ReportPeriod.MONTHLY);
      expect(metrics.totalRevenue).toBe(1500.00);
      expect(metrics.totalExpenses).toBe(450.00);
      expect(metrics.netProfit).toBe(1050.00);
      expect(metrics.profitMargin).toBe(70.00);
      expect(metrics.totalOrders).toBe(1);
      expect(metrics.averageOrderValue).toBe(1500.00);
      expect(metrics.revenueGrowth).toBe(25.00); // (1500 - 1200) / 1200 * 100
      expect(metrics.expenseGrowth).toBe(12.5); // (450 - 400) / 400 * 100

      expect(metrics.topExpenseCategories).toHaveLength(1);
      expect(metrics.topExpenseCategories[0].category).toBe(ExpenseCategory.INGREDIENTS);
      expect(metrics.topExpenseCategories[0].amount).toBe(450.00);
      expect(metrics.topExpenseCategories[0].percentage).toBe(100.00);

      expect(metrics.topRevenueSource).toHaveLength(1);
      expect(metrics.topRevenueSource[0].source).toBe(RevenueSource.ORDER_SALE);
      expect(metrics.topRevenueSource[0].amount).toBe(1500.00);
      expect(metrics.topRevenueSource[0].percentage).toBe(100.00);
    });
  });

  describe('generateTaxReport', () => {
    beforeEach(async () => {
      // Create tax-relevant data
      await financialService.createRevenueRecord({
        tenantId: testTenantId,
        source: RevenueSource.ORDER_SALE,
        amount: 15000.00,
        currency: 'USD',
        date: new Date('2024-06-15'),
        description: 'Q2 Revenue',
        taxAmount: 1200.00
      });

      await financialService.createExpenseRecord({
        tenantId: testTenantId,
        category: ExpenseCategory.INGREDIENTS,
        amount: 4500.00,
        currency: 'USD',
        date: new Date('2024-06-15'),
        description: 'Q2 Ingredients',
        taxDeductible: true
      });

      await financialService.createExpenseRecord({
        tenantId: testTenantId,
        category: ExpenseCategory.EQUIPMENT,
        amount: 3000.00,
        currency: 'USD',
        date: new Date('2024-06-15'),
        description: 'Q2 Equipment',
        taxDeductible: true
      });
    });

    it('should generate annual tax report', async () => {
      const taxReport = await financialService.generateTaxReport(testTenantId, 2024);

      expect(taxReport.tenantId).toBe(testTenantId);
      expect(taxReport.taxYear).toBe(2024);
      expect(taxReport.quarter).toBeUndefined();
      expect(taxReport.totalRevenue).toBe(15000.00);
      expect(taxReport.totalExpenses).toBe(7500.00);
      expect(taxReport.taxableIncome).toBe(7500.00);
      expect(taxReport.salesTaxCollected).toBe(1200.00);
      expect(taxReport.salesTaxOwed).toBe(1200.00);
      expect(taxReport.deductibleExpenses).toBe(7500.00);
      expect(taxReport.generatedAt).toBeDefined();

      expect(taxReport.revenueBySource[RevenueSource.ORDER_SALE]).toBe(15000.00);
      expect(taxReport.expensesByCategory[ExpenseCategory.INGREDIENTS]).toBe(4500.00);
      expect(taxReport.expensesByCategory[ExpenseCategory.EQUIPMENT]).toBe(3000.00);
    });

    it('should generate quarterly tax report', async () => {
      const taxReport = await financialService.generateTaxReport(testTenantId, 2024, 2);

      expect(taxReport.quarter).toBe(2);
      expect(taxReport.totalRevenue).toBe(15000.00);
      expect(taxReport.totalExpenses).toBe(7500.00);
      expect(taxReport.taxableIncome).toBe(7500.00);
    });
  });

  describe('getFinancialDashboard', () => {
    beforeEach(async () => {
      // Create dashboard test data
      await financialService.createRevenueRecord({
        tenantId: testTenantId,
        source: RevenueSource.ORDER_SALE,
        amount: 800.00,
        currency: 'USD',
        date: new Date(),
        description: 'Dashboard revenue'
      });

      await financialService.createExpenseRecord({
        tenantId: testTenantId,
        category: ExpenseCategory.INGREDIENTS,
        amount: 200.00,
        currency: 'USD',
        date: new Date(),
        description: 'Dashboard expense'
      });
    });

    it('should return comprehensive dashboard data', async () => {
      const dashboardData = await financialService.getFinancialDashboard(testTenantId, ReportPeriod.MONTHLY);

      expect(dashboardData.summary).toBeDefined();
      expect(dashboardData.metrics).toBeDefined();
      expect(dashboardData.recentTransactions).toBeDefined();
      expect(dashboardData.dailySummaries).toBeDefined();

      expect(dashboardData.summary.totalRevenue).toBe(800.00);
      expect(dashboardData.summary.totalExpenses).toBe(200.00);
      expect(dashboardData.summary.netProfit).toBe(600.00);

      expect(dashboardData.recentTransactions.length).toBeGreaterThan(0);
      expect(dashboardData.dailySummaries.length).toBeGreaterThan(0);
    });

    it('should handle different periods', async () => {
      const weeklyDashboard = await financialService.getFinancialDashboard(testTenantId, ReportPeriod.WEEKLY);
      const dailyDashboard = await financialService.getFinancialDashboard(testTenantId, ReportPeriod.DAILY);

      expect(weeklyDashboard.summary.period).toBe(ReportPeriod.WEEKLY);
      expect(dailyDashboard.summary.period).toBe(ReportPeriod.DAILY);
    });
  });

  describe('processRecurringExpenses', () => {
    it('should process recurring expenses', async () => {
      // This test would require setting up recurring expenses with due dates
      // For now, we'll test that the method executes without error
      const processedCount = await financialService.processRecurringExpenses();
      expect(typeof processedCount).toBe('number');
      expect(processedCount).toBeGreaterThanOrEqual(0);
    });
  });

  describe('validateFinancialDataIntegrity', () => {
    beforeEach(async () => {
      await financialService.createRevenueRecord({
        tenantId: testTenantId,
        source: RevenueSource.ORDER_SALE,
        amount: 500.00,
        currency: 'USD',
        date: new Date('2024-01-15'),
        description: 'Integrity test revenue'
      });

      await financialService.createExpenseRecord({
        tenantId: testTenantId,
        category: ExpenseCategory.INGREDIENTS,
        amount: 150.00,
        currency: 'USD',
        date: new Date('2024-01-15'),
        description: 'Integrity test expense'
      });
    });

    it('should validate financial data integrity', async () => {
      const startDate = new Date('2024-01-01');
      const endDate = new Date('2024-01-31');

      const validationResult = await financialService.validateFinancialDataIntegrity(
        testTenantId,
        startDate,
        endDate
      );

      expect(validationResult.isValid).toBeDefined();
      expect(validationResult.issues).toBeDefined();
      expect(validationResult.summary).toBeDefined();

      expect(validationResult.summary.totalTransactions).toBe(2);
      expect(validationResult.summary.totalRevenue).toBe(500.00);
      expect(validationResult.summary.totalExpenses).toBe(150.00);
      expect(validationResult.summary.orphanedTransactions).toBe(0);

      expect(Array.isArray(validationResult.issues)).toBe(true);
    });
  });
});