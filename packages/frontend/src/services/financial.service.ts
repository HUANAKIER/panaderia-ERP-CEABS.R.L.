import { apiService } from './api';
import {
  FinancialTransaction,
  RevenueRecord,
  ExpenseRecord,
  FinancialSummary,
  FinancialReport,
  TaxReport,
  CreateRevenueRecordRequest,
  CreateExpenseRecordRequest,
  UpdateExpenseRecordRequest,
  FinancialSearchParams,
  GenerateReportRequest,
  FinancialMetrics,
  CashFlowProjection,
  DailyFinancialSummary,
  ReportPeriod
} from '@shared/types/financial';
import { PaginatedResponse } from '@shared/types/common';

export class FinancialService {
  private readonly basePath = '/financial';

  // Transaction management
  async getTransactions(params?: FinancialSearchParams): Promise<PaginatedResponse<FinancialTransaction>> {
    const queryParams = new URLSearchParams();
    
    if (params?.type) queryParams.append('type', params.type);
    if (params?.category) queryParams.append('category', params.category);
    if (params?.dateRange) {
      queryParams.append('startDate', params.dateRange.start.toISOString());
      queryParams.append('endDate', params.dateRange.end.toISOString());
    }
    if (params?.minAmount) queryParams.append('minAmount', params.minAmount.toString());
    if (params?.maxAmount) queryParams.append('maxAmount', params.maxAmount.toString());
    if (params?.orderId) queryParams.append('orderId', params.orderId);
    if (params?.paymentId) queryParams.append('paymentId', params.paymentId);
    if (params?.customerId) queryParams.append('customerId', params.customerId);
    if (params?.query) queryParams.append('query', params.query);
    if (params?.pagination?.page) queryParams.append('page', params.pagination.page.toString());
    if (params?.pagination?.limit) queryParams.append('limit', params.pagination.limit.toString());
    if (params?.sortBy) queryParams.append('sortBy', params.sortBy);
    if (params?.sortDirection) queryParams.append('sortDirection', params.sortDirection);

    const url = queryParams.toString() ? `${this.basePath}/transactions?${queryParams}` : `${this.basePath}/transactions`;
    return apiService.get<PaginatedResponse<FinancialTransaction>>(url);
  }

  async getTransaction(id: string): Promise<FinancialTransaction> {
    return apiService.get<FinancialTransaction>(`${this.basePath}/transactions/${id}`);
  }

  // Revenue management
  async getRevenue(params?: FinancialSearchParams): Promise<PaginatedResponse<RevenueRecord>> {
    const queryParams = new URLSearchParams();
    
    if (params?.dateRange) {
      queryParams.append('startDate', params.dateRange.start.toISOString());
      queryParams.append('endDate', params.dateRange.end.toISOString());
    }
    if (params?.category) queryParams.append('source', params.category);
    if (params?.orderId) queryParams.append('orderId', params.orderId);
    if (params?.customerId) queryParams.append('customerId', params.customerId);
    if (params?.pagination?.page) queryParams.append('page', params.pagination.page.toString());
    if (params?.pagination?.limit) queryParams.append('limit', params.pagination.limit.toString());

    const url = queryParams.toString() ? `${this.basePath}/revenue?${queryParams}` : `${this.basePath}/revenue`;
    return apiService.get<PaginatedResponse<RevenueRecord>>(url);
  }

  async createRevenueRecord(revenueData: CreateRevenueRecordRequest): Promise<RevenueRecord> {
    return apiService.post<RevenueRecord>(`${this.basePath}/revenue`, revenueData);
  }

  // Expense management
  async getExpenses(params?: FinancialSearchParams): Promise<PaginatedResponse<ExpenseRecord>> {
    const queryParams = new URLSearchParams();
    
    if (params?.dateRange) {
      queryParams.append('startDate', params.dateRange.start.toISOString());
      queryParams.append('endDate', params.dateRange.end.toISOString());
    }
    if (params?.category) queryParams.append('category', params.category);
    if (params?.query) queryParams.append('query', params.query);
    if (params?.pagination?.page) queryParams.append('page', params.pagination.page.toString());
    if (params?.pagination?.limit) queryParams.append('limit', params.pagination.limit.toString());

    const url = queryParams.toString() ? `${this.basePath}/expenses?${queryParams}` : `${this.basePath}/expenses`;
    return apiService.get<PaginatedResponse<ExpenseRecord>>(url);
  }

  async getExpense(id: string): Promise<ExpenseRecord> {
    return apiService.get<ExpenseRecord>(`${this.basePath}/expenses/${id}`);
  }

  async createExpense(expenseData: CreateExpenseRecordRequest): Promise<ExpenseRecord> {
    return apiService.post<ExpenseRecord>(`${this.basePath}/expenses`, expenseData);
  }

  async updateExpense(id: string, updates: UpdateExpenseRecordRequest): Promise<ExpenseRecord> {
    return apiService.put<ExpenseRecord>(`${this.basePath}/expenses/${id}`, updates);
  }

  async deleteExpense(id: string): Promise<void> {
    return apiService.delete<void>(`${this.basePath}/expenses/${id}`);
  }

  // Financial summaries and reports
  async getFinancialSummary(period: ReportPeriod, startDate: Date, endDate: Date): Promise<FinancialSummary> {
    const queryParams = new URLSearchParams({
      period,
      startDate: startDate.toISOString(),
      endDate: endDate.toISOString()
    });
    
    return apiService.get<FinancialSummary>(`${this.basePath}/summary?${queryParams}`);
  }

  async getDailySummaries(startDate: Date, endDate: Date): Promise<DailyFinancialSummary[]> {
    const queryParams = new URLSearchParams({
      startDate: startDate.toISOString(),
      endDate: endDate.toISOString()
    });
    
    return apiService.get<DailyFinancialSummary[]>(`${this.basePath}/daily-summaries?${queryParams}`);
  }

  async getFinancialMetrics(period: ReportPeriod, startDate: Date, endDate: Date): Promise<FinancialMetrics> {
    const queryParams = new URLSearchParams({
      period,
      startDate: startDate.toISOString(),
      endDate: endDate.toISOString()
    });
    
    return apiService.get<FinancialMetrics>(`${this.basePath}/metrics?${queryParams}`);
  }

  async generateReport(request: GenerateReportRequest): Promise<FinancialReport> {
    return apiService.post<FinancialReport>(`${this.basePath}/reports`, request);
  }

  async getReports(): Promise<FinancialReport[]> {
    return apiService.get<FinancialReport[]>(`${this.basePath}/reports`);
  }

  async getReport(id: string): Promise<FinancialReport> {
    return apiService.get<FinancialReport>(`${this.basePath}/reports/${id}`);
  }

  async deleteReport(id: string): Promise<void> {
    return apiService.delete<void>(`${this.basePath}/reports/${id}`);
  }

  // Tax reports
  async getTaxReport(year: number, quarter?: number): Promise<TaxReport> {
    const queryParams = new URLSearchParams({ year: year.toString() });
    if (quarter) queryParams.append('quarter', quarter.toString());
    
    return apiService.get<TaxReport>(`${this.basePath}/tax-report?${queryParams}`);
  }

  async generateTaxReport(year: number, quarter?: number): Promise<TaxReport> {
    return apiService.post<TaxReport>(`${this.basePath}/tax-report`, { year, quarter });
  }

  // Cash flow projections
  async getCashFlowProjection(days: number = 30): Promise<CashFlowProjection[]> {
    const queryParams = new URLSearchParams({ days: days.toString() });
    return apiService.get<CashFlowProjection[]>(`${this.basePath}/cash-flow-projection?${queryParams}`);
  }

  // Dashboard data
  async getDashboardData(period: ReportPeriod = ReportPeriod.MONTHLY): Promise<{
    summary: FinancialSummary;
    metrics: FinancialMetrics;
    dailySummaries: DailyFinancialSummary[];
    cashFlowProjection: CashFlowProjection[];
  }> {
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

    const [summary, metrics, dailySummaries, cashFlowProjection] = await Promise.all([
      this.getFinancialSummary(period, startDate, endDate),
      this.getFinancialMetrics(period, startDate, endDate),
      this.getDailySummaries(startDate, endDate),
      this.getCashFlowProjection(30)
    ]);

    return {
      summary,
      metrics,
      dailySummaries,
      cashFlowProjection
    };
  }
}

export const financialService = new FinancialService();