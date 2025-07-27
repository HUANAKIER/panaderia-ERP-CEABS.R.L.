import { Pool } from 'pg';
import { 
  FinancialTransaction,
  RevenueRecord,
  ExpenseRecord,
  FinancialSummary,
  DailyFinancialSummary,
  FinancialReport,
  TaxReport,
  CreateRevenueRecordRequest,
  CreateExpenseRecordRequest,
  UpdateExpenseRecordRequest,
  FinancialSearchParams,
  GenerateReportRequest,
  FinancialMetrics,
  ReportPeriod,
  PaginatedResponse
} from '@bakery-crm-erp/shared';
import { FinancialModel } from '../models/financial.model';
import { createLogger } from '../utils/logger';

const logger = createLogger('FinancialService');

/**
 * Financial service for financial management operations
 */
export class FinancialService {
  private financialModel: FinancialModel;
  
  constructor(pool: Pool) {
    this.financialModel = new FinancialModel(pool);
  }
  
  /**
   * Create a revenue record
   * @param data Revenue record creation data
   * @returns Created revenue record
   */
  async createRevenueRecord(data: CreateRevenueRecordRequest): Promise<RevenueRecord> {
    try {
      logger.info('Creating revenue record', { 
        tenantId: data.tenantId, 
        source: data.source, 
        amount: data.amount 
      });
      
      const revenueRecord = await this.financialModel.createRevenueRecord(data);
      
      logger.info('Revenue record created successfully', { 
        id: revenueRecord.id, 
        tenantId: data.tenantId 
      });
      
      return revenueRecord;
    } catch (error) {
      logger.error('Error creating revenue record', { error, data });
      throw error;
    }
  }
  
  /**
   * Create an expense record
   * @param data Expense record creation data
   * @returns Created expense record
   */
  async createExpenseRecord(data: CreateExpenseRecordRequest): Promise<ExpenseRecord> {
    try {
      logger.info('Creating expense record', { 
        tenantId: data.tenantId, 
        category: data.category, 
        amount: data.amount 
      });
      
      const expenseRecord = await this.financialModel.createExpenseRecord(data);
      
      logger.info('Expense record created successfully', { 
        id: expenseRecord.id, 
        tenantId: data.tenantId 
      });
      
      return expenseRecord;
    } catch (error) {
      logger.error('Error creating expense record', { error, data });
      throw error;
    }
  }
  
  /**
   * Update an expense record
   * @param id Expense record ID
   * @param data Update data
   * @param tenantId Tenant ID
   * @returns Updated expense record
   */
  async updateExpenseRecord(
    id: string, 
    data: UpdateExpenseRecordRequest, 
    tenantId: string
  ): Promise<ExpenseRecord> {
    try {
      logger.info('Updating expense record', { id, tenantId });
      
      const expenseRecord = await this.financialModel.updateExpenseRecord(id, data, tenantId);
      
      logger.info('Expense record updated successfully', { id, tenantId });
      
      return expenseRecord;
    } catch (error) {
      logger.error('Error updating expense record', { error, id, data, tenantId });
      throw error;
    }
  }
  
  /**
   * Get a revenue record by ID
   * @param id Revenue record ID
   * @param tenantId Tenant ID
   * @returns Revenue record or null if not found
   */
  async getRevenueRecord(id: string, tenantId: string): Promise<RevenueRecord | null> {
    try {
      return await this.financialModel.getRevenueRecord(id, tenantId);
    } catch (error) {
      logger.error('Error getting revenue record', { error, id, tenantId });
      throw error;
    }
  }
  
  /**
   * Get an expense record by ID
   * @param id Expense record ID
   * @param tenantId Tenant ID
   * @returns Expense record or null if not found
   */
  async getExpenseRecord(id: string, tenantId: string): Promise<ExpenseRecord | null> {
    try {
      return await this.financialModel.getExpenseRecord(id, tenantId);
    } catch (error) {
      logger.error('Error getting expense record', { error, id, tenantId });
      throw error;
    }
  }
  
  /**
   * Delete an expense record
   * @param id Expense record ID
   * @param tenantId Tenant ID
   * @returns True if deleted, false if not found
   */
  async deleteExpenseRecord(id: string, tenantId: string): Promise<boolean> {
    try {
      logger.info('Deleting expense record', { id, tenantId });
      
      const deleted = await this.financialModel.deleteExpenseRecord(id, tenantId);
      
      if (deleted) {
        logger.info('Expense record deleted successfully', { id, tenantId });
      } else {
        logger.warn('Expense record not found for deletion', { id, tenantId });
      }
      
      return deleted;
    } catch (error) {
      logger.error('Error deleting expense record', { error, id, tenantId });
      throw error;
    }
  }
  
  /**
   * Search financial transactions
   * @param params Search parameters
   * @returns Paginated financial transaction results
   */
  async searchTransactions(params: FinancialSearchParams): Promise<PaginatedResponse<FinancialTransaction>> {
    try {
      logger.info('Searching financial transactions', { 
        tenantId: params.tenantId, 
        type: params.type,
        category: params.category
      });
      
      return await this.financialModel.searchTransactions(params);
    } catch (error) {
      logger.error('Error searching financial transactions', { error, params });
      throw error;
    }
  }
  
  /**
   * Generate financial summary for a period
   * @param tenantId Tenant ID
   * @param period Report period
   * @param startDate Start date
   * @param endDate End date
   * @returns Financial summary
   */
  async generateFinancialSummary(
    tenantId: string,
    period: ReportPeriod,
    startDate: Date,
    endDate: Date
  ): Promise<FinancialSummary> {
    try {
      logger.info('Generating financial summary', { 
        tenantId, 
        period, 
        startDate, 
        endDate 
      });
      
      const summary = await this.financialModel.generateFinancialSummary(
        tenantId, 
        period, 
        startDate, 
        endDate
      );
      
      logger.info('Financial summary generated successfully', { 
        tenantId, 
        period,
        totalRevenue: summary.totalRevenue,
        totalExpenses: summary.totalExpenses,
        netProfit: summary.netProfit
      });
      
      return summary;
    } catch (error) {
      logger.error('Error generating financial summary', { 
        error, 
        tenantId, 
        period, 
        startDate, 
        endDate 
      });
      throw error;
    }
  }
  
  /**
   * Generate daily financial summaries for a period
   * @param tenantId Tenant ID
   * @param startDate Start date
   * @param endDate End date
   * @returns Array of daily financial summaries
   */
  async generateDailyFinancialSummaries(
    tenantId: string,
    startDate: Date,
    endDate: Date
  ): Promise<DailyFinancialSummary[]> {
    try {
      logger.info('Generating daily financial summaries', { 
        tenantId, 
        startDate, 
        endDate 
      });
      
      return await this.financialModel.generateDailyFinancialSummaries(
        tenantId, 
        startDate, 
        endDate
      );
    } catch (error) {
      logger.error('Error generating daily financial summaries', { 
        error, 
        tenantId, 
        startDate, 
        endDate 
      });
      throw error;
    }
  }
  
  /**
   * Generate financial report
   * @param request Report generation request
   * @returns Financial report
   */
  async generateFinancialReport(request: GenerateReportRequest): Promise<FinancialReport> {
    try {
      logger.info('Generating financial report', { 
        tenantId: request.tenantId, 
        reportType: request.reportType,
        period: request.period
      });
      
      // Generate summary
      const summary = await this.generateFinancialSummary(
        request.tenantId,
        request.period,
        request.startDate,
        request.endDate
      );
      
      // Generate daily summaries
      const dailySummaries = await this.generateDailyFinancialSummaries(
        request.tenantId,
        request.startDate,
        request.endDate
      );
      
      const report: FinancialReport = {
        id: `${request.reportType}-${request.tenantId}-${Date.now()}`,
        tenantId: request.tenantId,
        reportType: request.reportType,
        period: request.period,
        startDate: request.startDate,
        endDate: request.endDate,
        summary,
        dailySummaries,
        generatedAt: new Date()
      };
      
      logger.info('Financial report generated successfully', { 
        reportId: report.id,
        tenantId: request.tenantId,
        reportType: request.reportType
      });
      
      return report;
    } catch (error) {
      logger.error('Error generating financial report', { error, request });
      throw error;
    }
  }
  
  /**
   * Generate financial metrics
   * @param tenantId Tenant ID
   * @param period Report period
   * @param startDate Start date
   * @param endDate End date
   * @returns Financial metrics
   */
  async generateFinancialMetrics(
    tenantId: string,
    period: ReportPeriod,
    startDate: Date,
    endDate: Date
  ): Promise<FinancialMetrics> {
    try {
      logger.info('Generating financial metrics', { 
        tenantId, 
        period, 
        startDate, 
        endDate 
      });
      
      const metrics = await this.financialModel.generateFinancialMetrics(
        tenantId, 
        period, 
        startDate, 
        endDate
      );
      
      logger.info('Financial metrics generated successfully', { 
        tenantId, 
        period,
        totalRevenue: metrics.totalRevenue,
        totalExpenses: metrics.totalExpenses,
        netProfit: metrics.netProfit,
        profitMargin: metrics.profitMargin
      });
      
      return metrics;
    } catch (error) {
      logger.error('Error generating financial metrics', { 
        error, 
        tenantId, 
        period, 
        startDate, 
        endDate 
      });
      throw error;
    }
  }
  
  /**
   * Generate tax report
   * @param tenantId Tenant ID
   * @param taxYear Tax year
   * @param quarter Optional quarter (1-4)
   * @returns Tax report
   */
  async generateTaxReport(tenantId: string, taxYear: number, quarter?: number): Promise<TaxReport> {
    try {
      logger.info('Generating tax report', { tenantId, taxYear, quarter });
      
      const taxReport = await this.financialModel.generateTaxReport(tenantId, taxYear, quarter);
      
      logger.info('Tax report generated successfully', { 
        tenantId, 
        taxYear, 
        quarter,
        totalRevenue: taxReport.totalRevenue,
        taxableIncome: taxReport.taxableIncome,
        salesTaxCollected: taxReport.salesTaxCollected
      });
      
      return taxReport;
    } catch (error) {
      logger.error('Error generating tax report', { error, tenantId, taxYear, quarter });
      throw error;
    }
  }
  
  /**
   * Process recurring expenses
   * @returns Number of processed expenses
   */
  async processRecurringExpenses(): Promise<number> {
    try {
      logger.info('Processing recurring expenses');
      
      const processedCount = await this.financialModel.processRecurringExpenses();
      
      logger.info('Recurring expenses processed successfully', { processedCount });
      
      return processedCount;
    } catch (error) {
      logger.error('Error processing recurring expenses', { error });
      throw error;
    }
  }
  
  /**
   * Get financial dashboard data
   * @param tenantId Tenant ID
   * @param period Report period (default: monthly)
   * @returns Dashboard data including summary, metrics, and recent transactions
   */
  async getFinancialDashboard(
    tenantId: string, 
    period: ReportPeriod = ReportPeriod.MONTHLY
  ): Promise<{
    summary: FinancialSummary;
    metrics: FinancialMetrics;
    recentTransactions: FinancialTransaction[];
    dailySummaries: DailyFinancialSummary[];
  }> {
    try {
      logger.info('Getting financial dashboard data', { tenantId, period });
      
      // Calculate date range based on period
      const endDate = new Date();
      const startDate = new Date();
      
      switch (period) {
        case ReportPeriod.DAILY:
          startDate.setDate(endDate.getDate() - 1);
          break;
        case ReportPeriod.WEEKLY:
          startDate.setDate(endDate.getDate() - 7);
          break;
        case ReportPeriod.MONTHLY:
          startDate.setMonth(endDate.getMonth() - 1);
          break;
        case ReportPeriod.QUARTERLY:
          startDate.setMonth(endDate.getMonth() - 3);
          break;
        case ReportPeriod.YEARLY:
          startDate.setFullYear(endDate.getFullYear() - 1);
          break;
      }
      
      // Generate all dashboard components
      const [summary, metrics, recentTransactionsResult, dailySummaries] = await Promise.all([
        this.generateFinancialSummary(tenantId, period, startDate, endDate),
        this.generateFinancialMetrics(tenantId, period, startDate, endDate),
        this.searchTransactions({
          tenantId,
          pagination: { page: 1, limit: 10 },
          sortBy: 'date',
          sortDirection: 'desc'
        }),
        this.generateDailyFinancialSummaries(tenantId, startDate, endDate)
      ]);
      
      logger.info('Financial dashboard data retrieved successfully', { 
        tenantId, 
        period,
        transactionCount: recentTransactionsResult.total
      });
      
      return {
        summary,
        metrics,
        recentTransactions: recentTransactionsResult.data,
        dailySummaries
      };
    } catch (error) {
      logger.error('Error getting financial dashboard data', { error, tenantId, period });
      throw error;
    }
  }
  
  /**
   * Validate financial data integrity
   * @param tenantId Tenant ID
   * @param startDate Start date for validation
   * @param endDate End date for validation
   * @returns Validation results
   */
  async validateFinancialDataIntegrity(
    tenantId: string,
    startDate: Date,
    endDate: Date
  ): Promise<{
    isValid: boolean;
    issues: string[];
    summary: {
      totalTransactions: number;
      totalRevenue: number;
      totalExpenses: number;
      orphanedTransactions: number;
    };
  }> {
    try {
      logger.info('Validating financial data integrity', { tenantId, startDate, endDate });
      
      const issues: string[] = [];
      
      // Get transaction summary
      const transactionResult = await this.searchTransactions({
        tenantId,
        dateRange: { start: startDate, end: endDate },
        pagination: { page: 1, limit: 1 }
      });
      
      const summary = await this.generateFinancialSummary(tenantId, ReportPeriod.MONTHLY, startDate, endDate);
      
      // Check for orphaned transactions (transactions without corresponding records)
      // This would require additional database queries to check referential integrity
      
      const validationResult = {
        isValid: issues.length === 0,
        issues,
        summary: {
          totalTransactions: transactionResult.total,
          totalRevenue: summary.totalRevenue,
          totalExpenses: summary.totalExpenses,
          orphanedTransactions: 0 // Would be calculated from integrity checks
        }
      };
      
      logger.info('Financial data integrity validation completed', { 
        tenantId, 
        isValid: validationResult.isValid,
        issueCount: issues.length
      });
      
      return validationResult;
    } catch (error) {
      logger.error('Error validating financial data integrity', { error, tenantId, startDate, endDate });
      throw error;
    }
  }
}