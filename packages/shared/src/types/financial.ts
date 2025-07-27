/**
 * Financial management types
 */
import { BaseEntity, TenantScoped, PaginationParams } from './common';

/**
 * Revenue source enum
 */
export enum RevenueSource {
  ORDER_SALE = 'order_sale',
  SUBSCRIPTION = 'subscription',
  OTHER = 'other'
}

/**
 * Expense category enum
 */
export enum ExpenseCategory {
  INGREDIENTS = 'ingredients',
  EQUIPMENT = 'equipment',
  UTILITIES = 'utilities',
  RENT = 'rent',
  LABOR = 'labor',
  MARKETING = 'marketing',
  INSURANCE = 'insurance',
  TAXES = 'taxes',
  PROFESSIONAL_SERVICES = 'professional_services',
  SUPPLIES = 'supplies',
  MAINTENANCE = 'maintenance',
  OTHER = 'other'
}

/**
 * Transaction type enum
 */
export enum TransactionType {
  REVENUE = 'revenue',
  EXPENSE = 'expense'
}

/**
 * Report period enum
 */
export enum ReportPeriod {
  DAILY = 'daily',
  WEEKLY = 'weekly',
  MONTHLY = 'monthly',
  QUARTERLY = 'quarterly',
  YEARLY = 'yearly'
}

/**
 * Tax category enum
 */
export enum TaxCategory {
  SALES_TAX = 'sales_tax',
  INCOME_TAX = 'income_tax',
  PAYROLL_TAX = 'payroll_tax',
  PROPERTY_TAX = 'property_tax',
  OTHER = 'other'
}

/**
 * Financial transaction entity
 */
export interface FinancialTransaction extends BaseEntity, TenantScoped {
  type: TransactionType;
  amount: number;
  currency: string;
  description: string;
  category: ExpenseCategory | RevenueSource;
  date: Date;
  orderId?: string;
  paymentId?: string;
  subscriptionId?: string;
  receiptUrl?: string;
  taxAmount?: number;
  taxCategory?: TaxCategory;
  metadata?: Record<string, any>;
  isRecurring: boolean;
  recurringFrequency?: 'daily' | 'weekly' | 'monthly' | 'yearly';
  nextRecurrenceDate?: Date;
}

/**
 * Revenue record entity
 */
export interface RevenueRecord extends BaseEntity, TenantScoped {
  source: RevenueSource;
  amount: number;
  currency: string;
  date: Date;
  orderId?: string;
  paymentId?: string;
  subscriptionId?: string;
  customerId?: string;
  description: string;
  taxAmount?: number;
  netAmount: number;
  metadata?: Record<string, any>;
}

/**
 * Expense record entity
 */
export interface ExpenseRecord extends BaseEntity, TenantScoped {
  category: ExpenseCategory;
  amount: number;
  currency: string;
  date: Date;
  description: string;
  vendorName?: string;
  receiptUrl?: string;
  taxAmount?: number;
  taxDeductible: boolean;
  metadata?: Record<string, any>;
  isRecurring: boolean;
  recurringFrequency?: 'daily' | 'weekly' | 'monthly' | 'yearly';
  nextRecurrenceDate?: Date;
}

/**
 * Financial summary
 */
export interface FinancialSummary {
  period: ReportPeriod;
  startDate: Date;
  endDate: Date;
  totalRevenue: number;
  totalExpenses: number;
  netProfit: number;
  profitMargin: number;
  revenueBySource: Record<RevenueSource, number>;
  expensesByCategory: Record<ExpenseCategory, number>;
  taxLiability: number;
  currency: string;
}

/**
 * Daily financial summary
 */
export interface DailyFinancialSummary {
  date: Date;
  revenue: number;
  expenses: number;
  netProfit: number;
  orderCount: number;
  averageOrderValue: number;
  currency: string;
}

/**
 * Financial report
 */
export interface FinancialReport {
  id: string;
  tenantId: string;
  reportType: 'profit_loss' | 'revenue_summary' | 'expense_summary' | 'tax_report';
  period: ReportPeriod;
  startDate: Date;
  endDate: Date;
  summary: FinancialSummary;
  dailySummaries: DailyFinancialSummary[];
  generatedAt: Date;
  generatedBy?: string;
}

/**
 * Tax report
 */
export interface TaxReport {
  id: string;
  tenantId: string;
  taxYear: number;
  quarter?: number;
  totalRevenue: number;
  totalExpenses: number;
  taxableIncome: number;
  salesTaxCollected: number;
  salesTaxOwed: number;
  deductibleExpenses: number;
  expensesByCategory: Record<ExpenseCategory, number>;
  revenueBySource: Record<RevenueSource, number>;
  generatedAt: Date;
  currency: string;
}

/**
 * Create revenue record request
 */
export interface CreateRevenueRecordRequest {
  tenantId: string;
  source: RevenueSource;
  amount: number;
  currency: string;
  date: Date;
  orderId?: string;
  paymentId?: string;
  subscriptionId?: string;
  customerId?: string;
  description: string;
  taxAmount?: number;
  metadata?: Record<string, any>;
}

/**
 * Create expense record request
 */
export interface CreateExpenseRecordRequest {
  tenantId: string;
  category: ExpenseCategory;
  amount: number;
  currency: string;
  date: Date;
  description: string;
  vendorName?: string;
  receiptUrl?: string;
  taxAmount?: number;
  taxDeductible?: boolean;
  metadata?: Record<string, any>;
  isRecurring?: boolean;
  recurringFrequency?: 'daily' | 'weekly' | 'monthly' | 'yearly';
}

/**
 * Update expense record request
 */
export interface UpdateExpenseRecordRequest {
  category?: ExpenseCategory;
  amount?: number;
  date?: Date;
  description?: string;
  vendorName?: string;
  receiptUrl?: string;
  taxAmount?: number;
  taxDeductible?: boolean;
  metadata?: Record<string, any>;
  isRecurring?: boolean;
  recurringFrequency?: 'daily' | 'weekly' | 'monthly' | 'yearly';
}

/**
 * Financial search parameters
 */
export interface FinancialSearchParams {
  tenantId: string;
  type?: TransactionType;
  category?: ExpenseCategory | RevenueSource;
  dateRange?: {
    start: Date;
    end: Date;
  };
  minAmount?: number;
  maxAmount?: number;
  orderId?: string;
  paymentId?: string;
  customerId?: string;
  query?: string;
  pagination?: PaginationParams;
  sortBy?: string;
  sortDirection?: 'asc' | 'desc';
}

/**
 * Generate report request
 */
export interface GenerateReportRequest {
  tenantId: string;
  reportType: 'profit_loss' | 'revenue_summary' | 'expense_summary' | 'tax_report';
  period: ReportPeriod;
  startDate: Date;
  endDate: Date;
  includeComparisons?: boolean;
  groupBy?: 'day' | 'week' | 'month';
}

/**
 * Financial metrics
 */
export interface FinancialMetrics {
  tenantId: string;
  period: ReportPeriod;
  startDate: Date;
  endDate: Date;
  totalRevenue: number;
  totalExpenses: number;
  netProfit: number;
  profitMargin: number;
  averageOrderValue: number;
  totalOrders: number;
  revenueGrowth: number;
  expenseGrowth: number;
  profitGrowth: number;
  topExpenseCategories: Array<{
    category: ExpenseCategory;
    amount: number;
    percentage: number;
  }>;
  topRevenueSource: Array<{
    source: RevenueSource;
    amount: number;
    percentage: number;
  }>;
  currency: string;
}

/**
 * Cash flow projection
 */
export interface CashFlowProjection {
  tenantId: string;
  projectionDate: Date;
  projectedRevenue: number;
  projectedExpenses: number;
  projectedNetCashFlow: number;
  confidence: number;
  factors: string[];
  currency: string;
}