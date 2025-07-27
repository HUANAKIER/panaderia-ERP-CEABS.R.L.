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
  RevenueSource,
  ExpenseCategory,
  TransactionType,
  ReportPeriod,
  PaginatedResponse
} from '@bakery-crm-erp/shared';
import { BaseModel } from './base.model';
import { createLogger } from '../utils/logger';

const logger = createLogger('FinancialModel');

/**
 * Financial model for financial management functionality
 */
export class FinancialModel extends BaseModel<FinancialTransaction> {
  constructor(pool: Pool) {
    super('financial_transactions', pool);
  }
  
  /**
   * Create a revenue record
   * @param data Revenue record creation data
   * @returns Created revenue record
   */
  async createRevenueRecord(data: CreateRevenueRecordRequest): Promise<RevenueRecord> {
    try {
      return await this.transaction(async (client) => {
        const netAmount = data.amount - (data.taxAmount || 0);
        
        const result = await client.query(
          `INSERT INTO revenue_records (
            tenant_id, source, amount, currency, date,
            order_id, payment_id, subscription_id, customer_id,
            description, tax_amount, net_amount, metadata
          ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
          RETURNING *`,
          [
            data.tenantId,
            data.source,
            data.amount,
            data.currency,
            data.date,
            data.orderId || null,
            data.paymentId || null,
            data.subscriptionId || null,
            data.customerId || null,
            data.description,
            data.taxAmount || null,
            netAmount,
            data.metadata ? JSON.stringify(data.metadata) : null
          ]
        );
        
        return this.mapRowToRevenueRecord(result.rows[0]);
      }, data.tenantId);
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
      return await this.transaction(async (client) => {
        let nextRecurrenceDate = null;
        
        if (data.isRecurring && data.recurringFrequency) {
          const baseDate = new Date(data.date);
          switch (data.recurringFrequency) {
            case 'daily':
              nextRecurrenceDate = new Date(baseDate.getTime() + 24 * 60 * 60 * 1000);
              break;
            case 'weekly':
              nextRecurrenceDate = new Date(baseDate.getTime() + 7 * 24 * 60 * 60 * 1000);
              break;
            case 'monthly':
              nextRecurrenceDate = new Date(baseDate);
              nextRecurrenceDate.setMonth(nextRecurrenceDate.getMonth() + 1);
              break;
            case 'yearly':
              nextRecurrenceDate = new Date(baseDate);
              nextRecurrenceDate.setFullYear(nextRecurrenceDate.getFullYear() + 1);
              break;
          }
        }
        
        const result = await client.query(
          `INSERT INTO expense_records (
            tenant_id, category, amount, currency, date, description,
            vendor_name, receipt_url, tax_amount, tax_deductible,
            metadata, is_recurring, recurring_frequency, next_recurrence_date
          ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
          RETURNING *`,
          [
            data.tenantId,
            data.category,
            data.amount,
            data.currency,
            data.date,
            data.description,
            data.vendorName || null,
            data.receiptUrl || null,
            data.taxAmount || null,
            data.taxDeductible !== false,
            data.metadata ? JSON.stringify(data.metadata) : null,
            data.isRecurring || false,
            data.recurringFrequency || null,
            nextRecurrenceDate
          ]
        );
        
        return this.mapRowToExpenseRecord(result.rows[0]);
      }, data.tenantId);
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
      return await this.transaction(async (client) => {
        // Build update query
        const updateFields: string[] = [];
        const updateValues: any[] = [];
        let paramIndex = 1;
        
        if (data.category !== undefined) {
          updateFields.push(`category = $${paramIndex}`);
          updateValues.push(data.category);
          paramIndex++;
        }
        
        if (data.amount !== undefined) {
          updateFields.push(`amount = $${paramIndex}`);
          updateValues.push(data.amount);
          paramIndex++;
        }
        
        if (data.date !== undefined) {
          updateFields.push(`date = $${paramIndex}`);
          updateValues.push(data.date);
          paramIndex++;
        }
        
        if (data.description !== undefined) {
          updateFields.push(`description = $${paramIndex}`);
          updateValues.push(data.description);
          paramIndex++;
        }
        
        if (data.vendorName !== undefined) {
          updateFields.push(`vendor_name = $${paramIndex}`);
          updateValues.push(data.vendorName);
          paramIndex++;
        }
        
        if (data.receiptUrl !== undefined) {
          updateFields.push(`receipt_url = $${paramIndex}`);
          updateValues.push(data.receiptUrl);
          paramIndex++;
        }
        
        if (data.taxAmount !== undefined) {
          updateFields.push(`tax_amount = $${paramIndex}`);
          updateValues.push(data.taxAmount);
          paramIndex++;
        }
        
        if (data.taxDeductible !== undefined) {
          updateFields.push(`tax_deductible = $${paramIndex}`);
          updateValues.push(data.taxDeductible);
          paramIndex++;
        }
        
        if (data.metadata !== undefined) {
          updateFields.push(`metadata = $${paramIndex}`);
          updateValues.push(JSON.stringify(data.metadata));
          paramIndex++;
        }
        
        if (data.isRecurring !== undefined) {
          updateFields.push(`is_recurring = $${paramIndex}`);
          updateValues.push(data.isRecurring);
          paramIndex++;
        }
        
        if (data.recurringFrequency !== undefined) {
          updateFields.push(`recurring_frequency = $${paramIndex}`);
          updateValues.push(data.recurringFrequency);
          paramIndex++;
        }
        
        if (updateFields.length === 0) {
          // No updates to make, return current record
          const current = await this.getExpenseRecord(id, tenantId);
          if (!current) {
            throw new Error(`Expense record with ID ${id} not found`);
          }
          return current;
        }
        
        // Add ID to values
        updateValues.push(id);
        
        const result = await client.query(
          `UPDATE expense_records 
           SET ${updateFields.join(', ')} 
           WHERE id = $${paramIndex}
           RETURNING *`,
          updateValues
        );
        
        if (result.rows.length === 0) {
          throw new Error(`Expense record with ID ${id} not found`);
        }
        
        return this.mapRowToExpenseRecord(result.rows[0]);
      }, tenantId);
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
      const client = await this.pool.connect();
      
      try {
        // Set tenant context
        await client.query('SET LOCAL app.current_tenant_id TO $1', [tenantId]);
        
        const result = await client.query(
          'SELECT * FROM revenue_records WHERE id = $1',
          [id]
        );
        
        if (result.rows.length === 0) {
          return null;
        }
        
        return this.mapRowToRevenueRecord(result.rows[0]);
      } finally {
        client.release();
      }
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
      const client = await this.pool.connect();
      
      try {
        // Set tenant context
        await client.query('SET LOCAL app.current_tenant_id TO $1', [tenantId]);
        
        const result = await client.query(
          'SELECT * FROM expense_records WHERE id = $1',
          [id]
        );
        
        if (result.rows.length === 0) {
          return null;
        }
        
        return this.mapRowToExpenseRecord(result.rows[0]);
      } finally {
        client.release();
      }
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
      const client = await this.pool.connect();
      
      try {
        // Set tenant context
        await client.query('SET LOCAL app.current_tenant_id TO $1', [tenantId]);
        
        const result = await client.query(
          'DELETE FROM expense_records WHERE id = $1 RETURNING id',
          [id]
        );
        
        return result.rows.length > 0;
      } finally {
        client.release();
      }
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
      const client = await this.pool.connect();
      
      try {
        // Set tenant context
        await client.query('SET LOCAL app.current_tenant_id TO $1', [params.tenantId]);
        
        // Build query
        let whereConditions: string[] = ['tenant_id = $1'];
        const queryParams: any[] = [params.tenantId];
        let paramIndex = 2;
        
        if (params.type) {
          whereConditions.push(`type = $${paramIndex}`);
          queryParams.push(params.type);
          paramIndex++;
        }
        
        if (params.category) {
          whereConditions.push(`category = $${paramIndex}`);
          queryParams.push(params.category);
          paramIndex++;
        }
        
        if (params.dateRange) {
          whereConditions.push(`date BETWEEN $${paramIndex} AND $${paramIndex + 1}`);
          queryParams.push(params.dateRange.start, params.dateRange.end);
          paramIndex += 2;
        }
        
        if (params.minAmount !== undefined) {
          whereConditions.push(`amount >= $${paramIndex}`);
          queryParams.push(params.minAmount);
          paramIndex++;
        }
        
        if (params.maxAmount !== undefined) {
          whereConditions.push(`amount <= $${paramIndex}`);
          queryParams.push(params.maxAmount);
          paramIndex++;
        }
        
        if (params.orderId) {
          whereConditions.push(`order_id = $${paramIndex}`);
          queryParams.push(params.orderId);
          paramIndex++;
        }
        
        if (params.paymentId) {
          whereConditions.push(`payment_id = $${paramIndex}`);
          queryParams.push(params.paymentId);
          paramIndex++;
        }
        
        if (params.query) {
          whereConditions.push(`description ILIKE $${paramIndex}`);
          queryParams.push(`%${params.query}%`);
          paramIndex++;
        }
        
        // Count total results
        const countQuery = `
          SELECT COUNT(*) 
          FROM financial_transactions 
          WHERE ${whereConditions.join(' AND ')}
        `;
        
        const countResult = await client.query(countQuery, queryParams);
        const total = parseInt(countResult.rows[0].count, 10);
        
        // Get paginated results
        const page = params.pagination?.page || 1;
        const limit = params.pagination?.limit || 20;
        const offset = (page - 1) * limit;
        const sortBy = params.sortBy || 'date';
        const sortDirection = params.sortDirection === 'asc' ? 'ASC' : 'DESC';
        
        const dataQuery = `
          SELECT * 
          FROM financial_transactions 
          WHERE ${whereConditions.join(' AND ')}
          ORDER BY ${sortBy} ${sortDirection}
          LIMIT ${limit} OFFSET ${offset}
        `;
        
        const dataResult = await client.query(dataQuery, queryParams);
        
        const transactions = dataResult.rows.map(row => this.mapRowToEntity(row));
        
        return {
          data: transactions,
          total,
          page,
          limit,
          totalPages: Math.ceil(total / limit)
        };
      } finally {
        client.release();
      }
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
      const client = await this.pool.connect();
      
      try {
        // Set tenant context
        await client.query('SET LOCAL app.current_tenant_id TO $1', [tenantId]);
        
        // Get revenue summary
        const revenueResult = await client.query(
          `SELECT 
            COALESCE(SUM(amount), 0) as total_revenue,
            COALESCE(SUM(tax_amount), 0) as total_tax,
            category as source,
            COALESCE(SUM(amount), 0) as amount
          FROM financial_transactions 
          WHERE tenant_id = $1 
          AND type = 'revenue' 
          AND date BETWEEN $2 AND $3
          GROUP BY category`,
          [tenantId, startDate, endDate]
        );
        
        // Get expense summary
        const expenseResult = await client.query(
          `SELECT 
            COALESCE(SUM(amount), 0) as total_expenses,
            COALESCE(SUM(tax_amount), 0) as total_tax,
            category,
            COALESCE(SUM(amount), 0) as amount
          FROM financial_transactions 
          WHERE tenant_id = $1 
          AND type = 'expense' 
          AND date BETWEEN $2 AND $3
          GROUP BY category`,
          [tenantId, startDate, endDate]
        );
        
        // Calculate totals
        const totalRevenue = revenueResult.rows.reduce((sum, row) => sum + parseFloat(row.amount), 0);
        const totalExpenses = expenseResult.rows.reduce((sum, row) => sum + parseFloat(row.amount), 0);
        const netProfit = totalRevenue - totalExpenses;
        const profitMargin = totalRevenue > 0 ? (netProfit / totalRevenue) * 100 : 0;
        
        // Build revenue by source
        const revenueBySource: Record<RevenueSource, number> = {
          [RevenueSource.ORDER_SALE]: 0,
          [RevenueSource.SUBSCRIPTION]: 0,
          [RevenueSource.OTHER]: 0
        };
        
        revenueResult.rows.forEach(row => {
          const source = row.source as RevenueSource;
          if (source in revenueBySource) {
            revenueBySource[source] = parseFloat(row.amount);
          }
        });
        
        // Build expenses by category
        const expensesByCategory: Record<ExpenseCategory, number> = {
          [ExpenseCategory.INGREDIENTS]: 0,
          [ExpenseCategory.EQUIPMENT]: 0,
          [ExpenseCategory.UTILITIES]: 0,
          [ExpenseCategory.RENT]: 0,
          [ExpenseCategory.LABOR]: 0,
          [ExpenseCategory.MARKETING]: 0,
          [ExpenseCategory.INSURANCE]: 0,
          [ExpenseCategory.TAXES]: 0,
          [ExpenseCategory.PROFESSIONAL_SERVICES]: 0,
          [ExpenseCategory.SUPPLIES]: 0,
          [ExpenseCategory.MAINTENANCE]: 0,
          [ExpenseCategory.OTHER]: 0
        };
        
        expenseResult.rows.forEach(row => {
          const category = row.category as ExpenseCategory;
          if (category in expensesByCategory) {
            expensesByCategory[category] = parseFloat(row.amount);
          }
        });
        
        // Calculate tax liability (simplified)
        const taxLiability = expensesByCategory[ExpenseCategory.TAXES];
        
        return {
          period,
          startDate,
          endDate,
          totalRevenue,
          totalExpenses,
          netProfit,
          profitMargin,
          revenueBySource,
          expensesByCategory,
          taxLiability,
          currency: 'USD' // Default currency
        };
      } finally {
        client.release();
      }
    } catch (error) {
      logger.error('Error generating financial summary', { error, tenantId, period, startDate, endDate });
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
      const client = await this.pool.connect();
      
      try {
        // Set tenant context
        await client.query('SET LOCAL app.current_tenant_id TO $1', [tenantId]);
        
        const result = await client.query(
          `SELECT 
            date,
            COALESCE(SUM(CASE WHEN type = 'revenue' THEN amount ELSE 0 END), 0) as revenue,
            COALESCE(SUM(CASE WHEN type = 'expense' THEN amount ELSE 0 END), 0) as expenses,
            COALESCE(SUM(CASE WHEN type = 'revenue' THEN amount ELSE -amount END), 0) as net_profit,
            COUNT(CASE WHEN type = 'revenue' AND order_id IS NOT NULL THEN 1 END) as order_count
          FROM financial_transactions 
          WHERE tenant_id = $1 
          AND date BETWEEN $2 AND $3
          GROUP BY date
          ORDER BY date`,
          [tenantId, startDate, endDate]
        );
        
        return result.rows.map(row => ({
          date: row.date,
          revenue: parseFloat(row.revenue),
          expenses: parseFloat(row.expenses),
          netProfit: parseFloat(row.net_profit),
          orderCount: parseInt(row.order_count, 10),
          averageOrderValue: parseInt(row.order_count, 10) > 0 
            ? parseFloat(row.revenue) / parseInt(row.order_count, 10) 
            : 0,
          currency: 'USD'
        }));
      } finally {
        client.release();
      }
    } catch (error) {
      logger.error('Error generating daily financial summaries', { error, tenantId, startDate, endDate });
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
      const client = await this.pool.connect();
      
      try {
        // Set tenant context
        await client.query('SET LOCAL app.current_tenant_id TO $1', [tenantId]);
        
        // Get current period metrics
        const currentResult = await client.query(
          `SELECT 
            COALESCE(SUM(CASE WHEN type = 'revenue' THEN amount ELSE 0 END), 0) as total_revenue,
            COALESCE(SUM(CASE WHEN type = 'expense' THEN amount ELSE 0 END), 0) as total_expenses,
            COUNT(CASE WHEN type = 'revenue' AND order_id IS NOT NULL THEN 1 END) as total_orders
          FROM financial_transactions 
          WHERE tenant_id = $1 
          AND date BETWEEN $2 AND $3`,
          [tenantId, startDate, endDate]
        );
        
        const current = currentResult.rows[0];
        const totalRevenue = parseFloat(current.total_revenue);
        const totalExpenses = parseFloat(current.total_expenses);
        const netProfit = totalRevenue - totalExpenses;
        const profitMargin = totalRevenue > 0 ? (netProfit / totalRevenue) * 100 : 0;
        const totalOrders = parseInt(current.total_orders, 10);
        const averageOrderValue = totalOrders > 0 ? totalRevenue / totalOrders : 0;
        
        // Calculate previous period for growth comparison
        const periodDiff = endDate.getTime() - startDate.getTime();
        const prevStartDate = new Date(startDate.getTime() - periodDiff);
        const prevEndDate = new Date(startDate.getTime() - 1);
        
        const prevResult = await client.query(
          `SELECT 
            COALESCE(SUM(CASE WHEN type = 'revenue' THEN amount ELSE 0 END), 0) as prev_revenue,
            COALESCE(SUM(CASE WHEN type = 'expense' THEN amount ELSE 0 END), 0) as prev_expenses
          FROM financial_transactions 
          WHERE tenant_id = $1 
          AND date BETWEEN $2 AND $3`,
          [tenantId, prevStartDate, prevEndDate]
        );
        
        const prev = prevResult.rows[0];
        const prevRevenue = parseFloat(prev.prev_revenue);
        const prevExpenses = parseFloat(prev.prev_expenses);
        const prevProfit = prevRevenue - prevExpenses;
        
        // Calculate growth rates
        const revenueGrowth = prevRevenue > 0 ? ((totalRevenue - prevRevenue) / prevRevenue) * 100 : 0;
        const expenseGrowth = prevExpenses > 0 ? ((totalExpenses - prevExpenses) / prevExpenses) * 100 : 0;
        const profitGrowth = prevProfit > 0 ? ((netProfit - prevProfit) / prevProfit) * 100 : 0;
        
        // Get top expense categories
        const expenseCategoriesResult = await client.query(
          `SELECT 
            category,
            SUM(amount) as amount
          FROM financial_transactions 
          WHERE tenant_id = $1 
          AND type = 'expense'
          AND date BETWEEN $2 AND $3
          GROUP BY category
          ORDER BY amount DESC
          LIMIT 5`,
          [tenantId, startDate, endDate]
        );
        
        const topExpenseCategories = expenseCategoriesResult.rows.map(row => ({
          category: row.category as ExpenseCategory,
          amount: parseFloat(row.amount),
          percentage: totalExpenses > 0 ? (parseFloat(row.amount) / totalExpenses) * 100 : 0
        }));
        
        // Get top revenue sources
        const revenueSourcesResult = await client.query(
          `SELECT 
            category as source,
            SUM(amount) as amount
          FROM financial_transactions 
          WHERE tenant_id = $1 
          AND type = 'revenue'
          AND date BETWEEN $2 AND $3
          GROUP BY category
          ORDER BY amount DESC
          LIMIT 5`,
          [tenantId, startDate, endDate]
        );
        
        const topRevenueSource = revenueSourcesResult.rows.map(row => ({
          source: row.source as RevenueSource,
          amount: parseFloat(row.amount),
          percentage: totalRevenue > 0 ? (parseFloat(row.amount) / totalRevenue) * 100 : 0
        }));
        
        return {
          tenantId,
          period,
          startDate,
          endDate,
          totalRevenue,
          totalExpenses,
          netProfit,
          profitMargin,
          averageOrderValue,
          totalOrders,
          revenueGrowth,
          expenseGrowth,
          profitGrowth,
          topExpenseCategories,
          topRevenueSource,
          currency: 'USD'
        };
      } finally {
        client.release();
      }
    } catch (error) {
      logger.error('Error generating financial metrics', { error, tenantId, period, startDate, endDate });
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
      const client = await this.pool.connect();
      
      try {
        // Set tenant context
        await client.query('SET LOCAL app.current_tenant_id TO $1', [tenantId]);
        
        // Calculate date range
        let startDate: Date;
        let endDate: Date;
        
        if (quarter) {
          const quarterStartMonth = (quarter - 1) * 3;
          startDate = new Date(taxYear, quarterStartMonth, 1);
          endDate = new Date(taxYear, quarterStartMonth + 3, 0);
        } else {
          startDate = new Date(taxYear, 0, 1);
          endDate = new Date(taxYear, 11, 31);
        }
        
        // Get revenue data
        const revenueResult = await client.query(
          `SELECT 
            category as source,
            COALESCE(SUM(amount), 0) as amount,
            COALESCE(SUM(tax_amount), 0) as tax_amount
          FROM financial_transactions 
          WHERE tenant_id = $1 
          AND type = 'revenue'
          AND date BETWEEN $2 AND $3
          GROUP BY category`,
          [tenantId, startDate, endDate]
        );
        
        // Get expense data
        const expenseResult = await client.query(
          `SELECT 
            category,
            COALESCE(SUM(amount), 0) as amount,
            COALESCE(SUM(tax_amount), 0) as tax_amount
          FROM financial_transactions ft
          JOIN expense_records er ON ft.expense_record_id = er.id
          WHERE ft.tenant_id = $1 
          AND ft.type = 'expense'
          AND ft.date BETWEEN $2 AND $3
          AND er.tax_deductible = TRUE
          GROUP BY category`,
          [tenantId, startDate, endDate]
        );
        
        // Calculate totals
        const totalRevenue = revenueResult.rows.reduce((sum, row) => sum + parseFloat(row.amount), 0);
        const totalExpenses = expenseResult.rows.reduce((sum, row) => sum + parseFloat(row.amount), 0);
        const salesTaxCollected = revenueResult.rows.reduce((sum, row) => sum + parseFloat(row.tax_amount || 0), 0);
        const deductibleExpenses = totalExpenses;
        const taxableIncome = Math.max(0, totalRevenue - deductibleExpenses);
        
        // Build revenue by source
        const revenueBySource: Record<RevenueSource, number> = {
          [RevenueSource.ORDER_SALE]: 0,
          [RevenueSource.SUBSCRIPTION]: 0,
          [RevenueSource.OTHER]: 0
        };
        
        revenueResult.rows.forEach(row => {
          const source = row.source as RevenueSource;
          if (source in revenueBySource) {
            revenueBySource[source] = parseFloat(row.amount);
          }
        });
        
        // Build expenses by category
        const expensesByCategory: Record<ExpenseCategory, number> = {
          [ExpenseCategory.INGREDIENTS]: 0,
          [ExpenseCategory.EQUIPMENT]: 0,
          [ExpenseCategory.UTILITIES]: 0,
          [ExpenseCategory.RENT]: 0,
          [ExpenseCategory.LABOR]: 0,
          [ExpenseCategory.MARKETING]: 0,
          [ExpenseCategory.INSURANCE]: 0,
          [ExpenseCategory.TAXES]: 0,
          [ExpenseCategory.PROFESSIONAL_SERVICES]: 0,
          [ExpenseCategory.SUPPLIES]: 0,
          [ExpenseCategory.MAINTENANCE]: 0,
          [ExpenseCategory.OTHER]: 0
        };
        
        expenseResult.rows.forEach(row => {
          const category = row.category as ExpenseCategory;
          if (category in expensesByCategory) {
            expensesByCategory[category] = parseFloat(row.amount);
          }
        });
        
        return {
          id: `tax-report-${tenantId}-${taxYear}${quarter ? `-q${quarter}` : ''}`,
          tenantId,
          taxYear,
          quarter,
          totalRevenue,
          totalExpenses: deductibleExpenses,
          taxableIncome,
          salesTaxCollected,
          salesTaxOwed: salesTaxCollected, // Simplified - actual calculation would be more complex
          deductibleExpenses,
          expensesByCategory,
          revenueBySource,
          generatedAt: new Date(),
          currency: 'USD'
        };
      } finally {
        client.release();
      }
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
      const client = await this.pool.connect();
      
      try {
        const result = await client.query('SELECT process_recurring_expenses()');
        return parseInt(result.rows[0].process_recurring_expenses, 10);
      } finally {
        client.release();
      }
    } catch (error) {
      logger.error('Error processing recurring expenses', { error });
      throw error;
    }
  }
  
  /**
   * Map a database row to a FinancialTransaction entity
   * @param row Database row
   * @returns FinancialTransaction entity
   */
  protected mapRowToEntity(row: any): FinancialTransaction {
    return {
      id: row.id,
      tenantId: row.tenant_id,
      type: row.type,
      amount: parseFloat(row.amount),
      currency: row.currency,
      description: row.description,
      category: row.category,
      date: row.date,
      orderId: row.order_id,
      paymentId: row.payment_id,
      subscriptionId: row.subscription_id,
      receiptUrl: row.receipt_url,
      taxAmount: row.tax_amount ? parseFloat(row.tax_amount) : undefined,
      taxCategory: row.tax_category,
      metadata: row.metadata,
      isRecurring: row.is_recurring,
      recurringFrequency: row.recurring_frequency,
      nextRecurrenceDate: row.next_recurrence_date,
      createdAt: row.created_at,
      updatedAt: row.updated_at
    };
  }
  
  /**
   * Map a database row to a RevenueRecord entity
   * @param row Database row
   * @returns RevenueRecord entity
   */
  private mapRowToRevenueRecord(row: any): RevenueRecord {
    return {
      id: row.id,
      tenantId: row.tenant_id,
      source: row.source,
      amount: parseFloat(row.amount),
      currency: row.currency,
      date: row.date,
      orderId: row.order_id,
      paymentId: row.payment_id,
      subscriptionId: row.subscription_id,
      customerId: row.customer_id,
      description: row.description,
      taxAmount: row.tax_amount ? parseFloat(row.tax_amount) : undefined,
      netAmount: parseFloat(row.net_amount),
      metadata: row.metadata,
      createdAt: row.created_at,
      updatedAt: row.updated_at
    };
  }
  
  /**
   * Map a database row to an ExpenseRecord entity
   * @param row Database row
   * @returns ExpenseRecord entity
   */
  private mapRowToExpenseRecord(row: any): ExpenseRecord {
    return {
      id: row.id,
      tenantId: row.tenant_id,
      category: row.category,
      amount: parseFloat(row.amount),
      currency: row.currency,
      date: row.date,
      description: row.description,
      vendorName: row.vendor_name,
      receiptUrl: row.receipt_url,
      taxAmount: row.tax_amount ? parseFloat(row.tax_amount) : undefined,
      taxDeductible: row.tax_deductible,
      metadata: row.metadata,
      isRecurring: row.is_recurring,
      recurringFrequency: row.recurring_frequency,
      nextRecurrenceDate: row.next_recurrence_date,
      createdAt: row.created_at,
      updatedAt: row.updated_at
    };
  }
}