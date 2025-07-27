import { Request, Response } from 'express';
import { Pool } from 'pg';
import { 
  CreateRevenueRecordRequest,
  CreateExpenseRecordRequest,
  UpdateExpenseRecordRequest,
  FinancialSearchParams,
  GenerateReportRequest,
  ReportPeriod,
  TransactionType,
  ExpenseCategory,
  RevenueSource
} from '@bakery-crm-erp/shared';
import { FinancialService } from '../services/financial.service';
import { createLogger } from '../utils/logger';

const logger = createLogger('FinancialController');

/**
 * Financial controller for handling financial management API endpoints
 */
export class FinancialController {
  private financialService: FinancialService;
  
  constructor(pool: Pool) {
    this.financialService = new FinancialService(pool);
  }
  
  /**
   * Create a revenue record
   */
  createRevenueRecord = async (req: Request, res: Response): Promise<void> => {
    try {
      const tenantId = req.user?.tenantId;
      if (!tenantId) {
        res.status(401).json({ error: 'Tenant ID not found' });
        return;
      }
      
      const data: CreateRevenueRecordRequest = {
        ...req.body,
        tenantId,
        date: new Date(req.body.date)
      };
      
      const revenueRecord = await this.financialService.createRevenueRecord(data);
      
      res.status(201).json(revenueRecord);
    } catch (error) {
      logger.error('Error creating revenue record', { error, body: req.body });
      res.status(500).json({ error: 'Failed to create revenue record' });
    }
  };
  
  /**
   * Create an expense record
   */
  createExpenseRecord = async (req: Request, res: Response): Promise<void> => {
    try {
      const tenantId = req.user?.tenantId;
      if (!tenantId) {
        res.status(401).json({ error: 'Tenant ID not found' });
        return;
      }
      
      const data: CreateExpenseRecordRequest = {
        ...req.body,
        tenantId,
        date: new Date(req.body.date)
      };
      
      const expenseRecord = await this.financialService.createExpenseRecord(data);
      
      res.status(201).json(expenseRecord);
    } catch (error) {
      logger.error('Error creating expense record', { error, body: req.body });
      res.status(500).json({ error: 'Failed to create expense record' });
    }
  };
  
  /**
   * Update an expense record
   */
  updateExpenseRecord = async (req: Request, res: Response): Promise<void> => {
    try {
      const tenantId = req.user?.tenantId;
      if (!tenantId) {
        res.status(401).json({ error: 'Tenant ID not found' });
        return;
      }
      
      const { id } = req.params;
      const data: UpdateExpenseRecordRequest = {
        ...req.body,
        date: req.body.date ? new Date(req.body.date) : undefined
      };
      
      const expenseRecord = await this.financialService.updateExpenseRecord(id, data, tenantId);
      
      res.json(expenseRecord);
    } catch (error) {
      logger.error('Error updating expense record', { error, id: req.params.id, body: req.body });
      
      if (error instanceof Error && error.message.includes('not found')) {
        res.status(404).json({ error: 'Expense record not found' });
      } else {
        res.status(500).json({ error: 'Failed to update expense record' });
      }
    }
  };
  
  /**
   * Get a revenue record by ID
   */
  getRevenueRecord = async (req: Request, res: Response): Promise<void> => {
    try {
      const tenantId = req.user?.tenantId;
      if (!tenantId) {
        res.status(401).json({ error: 'Tenant ID not found' });
        return;
      }
      
      const { id } = req.params;
      const revenueRecord = await this.financialService.getRevenueRecord(id, tenantId);
      
      if (!revenueRecord) {
        res.status(404).json({ error: 'Revenue record not found' });
        return;
      }
      
      res.json(revenueRecord);
    } catch (error) {
      logger.error('Error getting revenue record', { error, id: req.params.id });
      res.status(500).json({ error: 'Failed to get revenue record' });
    }
  };
  
  /**
   * Get an expense record by ID
   */
  getExpenseRecord = async (req: Request, res: Response): Promise<void> => {
    try {
      const tenantId = req.user?.tenantId;
      if (!tenantId) {
        res.status(401).json({ error: 'Tenant ID not found' });
        return;
      }
      
      const { id } = req.params;
      const expenseRecord = await this.financialService.getExpenseRecord(id, tenantId);
      
      if (!expenseRecord) {
        res.status(404).json({ error: 'Expense record not found' });
        return;
      }
      
      res.json(expenseRecord);
    } catch (error) {
      logger.error('Error getting expense record', { error, id: req.params.id });
      res.status(500).json({ error: 'Failed to get expense record' });
    }
  };
  
  /**
   * Delete an expense record
   */
  deleteExpenseRecord = async (req: Request, res: Response): Promise<void> => {
    try {
      const tenantId = req.user?.tenantId;
      if (!tenantId) {
        res.status(401).json({ error: 'Tenant ID not found' });
        return;
      }
      
      const { id } = req.params;
      const deleted = await this.financialService.deleteExpenseRecord(id, tenantId);
      
      if (!deleted) {
        res.status(404).json({ error: 'Expense record not found' });
        return;
      }
      
      res.status(204).send();
    } catch (error) {
      logger.error('Error deleting expense record', { error, id: req.params.id });
      res.status(500).json({ error: 'Failed to delete expense record' });
    }
  };
  
  /**
   * Search financial transactions
   */
  searchTransactions = async (req: Request, res: Response): Promise<void> => {
    try {
      const tenantId = req.user?.tenantId;
      if (!tenantId) {
        res.status(401).json({ error: 'Tenant ID not found' });
        return;
      }
      
      const params: FinancialSearchParams = {
        tenantId,
        type: req.query.type as TransactionType,
        category: req.query.category as ExpenseCategory | RevenueSource,
        dateRange: req.query.startDate && req.query.endDate ? {
          start: new Date(req.query.startDate as string),
          end: new Date(req.query.endDate as string)
        } : undefined,
        minAmount: req.query.minAmount ? parseFloat(req.query.minAmount as string) : undefined,
        maxAmount: req.query.maxAmount ? parseFloat(req.query.maxAmount as string) : undefined,
        orderId: req.query.orderId as string,
        paymentId: req.query.paymentId as string,
        customerId: req.query.customerId as string,
        query: req.query.query as string,
        pagination: {
          page: req.query.page ? parseInt(req.query.page as string, 10) : 1,
          limit: req.query.limit ? parseInt(req.query.limit as string, 10) : 20
        },
        sortBy: req.query.sortBy as string || 'date',
        sortDirection: req.query.sortDirection as 'asc' | 'desc' || 'desc'
      };
      
      const result = await this.financialService.searchTransactions(params);
      
      res.json(result);
    } catch (error) {
      logger.error('Error searching financial transactions', { error, query: req.query });
      res.status(500).json({ error: 'Failed to search financial transactions' });
    }
  };
  
  /**
   * Generate financial summary
   */
  generateFinancialSummary = async (req: Request, res: Response): Promise<void> => {
    try {
      const tenantId = req.user?.tenantId;
      if (!tenantId) {
        res.status(401).json({ error: 'Tenant ID not found' });
        return;
      }
      
      const period = req.query.period as ReportPeriod || ReportPeriod.MONTHLY;
      const startDate = new Date(req.query.startDate as string);
      const endDate = new Date(req.query.endDate as string);
      
      if (isNaN(startDate.getTime()) || isNaN(endDate.getTime())) {
        res.status(400).json({ error: 'Invalid date range' });
        return;
      }
      
      const summary = await this.financialService.generateFinancialSummary(
        tenantId,
        period,
        startDate,
        endDate
      );
      
      res.json(summary);
    } catch (error) {
      logger.error('Error generating financial summary', { error, query: req.query });
      res.status(500).json({ error: 'Failed to generate financial summary' });
    }
  };
  
  /**
   * Generate financial report
   */
  generateFinancialReport = async (req: Request, res: Response): Promise<void> => {
    try {
      const tenantId = req.user?.tenantId;
      if (!tenantId) {
        res.status(401).json({ error: 'Tenant ID not found' });
        return;
      }
      
      const request: GenerateReportRequest = {
        tenantId,
        reportType: req.body.reportType || 'profit_loss',
        period: req.body.period || ReportPeriod.MONTHLY,
        startDate: new Date(req.body.startDate),
        endDate: new Date(req.body.endDate),
        includeComparisons: req.body.includeComparisons,
        groupBy: req.body.groupBy
      };
      
      if (isNaN(request.startDate.getTime()) || isNaN(request.endDate.getTime())) {
        res.status(400).json({ error: 'Invalid date range' });
        return;
      }
      
      const report = await this.financialService.generateFinancialReport(request);
      
      res.json(report);
    } catch (error) {
      logger.error('Error generating financial report', { error, body: req.body });
      res.status(500).json({ error: 'Failed to generate financial report' });
    }
  };
  
  /**
   * Generate financial metrics
   */
  generateFinancialMetrics = async (req: Request, res: Response): Promise<void> => {
    try {
      const tenantId = req.user?.tenantId;
      if (!tenantId) {
        res.status(401).json({ error: 'Tenant ID not found' });
        return;
      }
      
      const period = req.query.period as ReportPeriod || ReportPeriod.MONTHLY;
      const startDate = new Date(req.query.startDate as string);
      const endDate = new Date(req.query.endDate as string);
      
      if (isNaN(startDate.getTime()) || isNaN(endDate.getTime())) {
        res.status(400).json({ error: 'Invalid date range' });
        return;
      }
      
      const metrics = await this.financialService.generateFinancialMetrics(
        tenantId,
        period,
        startDate,
        endDate
      );
      
      res.json(metrics);
    } catch (error) {
      logger.error('Error generating financial metrics', { error, query: req.query });
      res.status(500).json({ error: 'Failed to generate financial metrics' });
    }
  };
  
  /**
   * Generate tax report
   */
  generateTaxReport = async (req: Request, res: Response): Promise<void> => {
    try {
      const tenantId = req.user?.tenantId;
      if (!tenantId) {
        res.status(401).json({ error: 'Tenant ID not found' });
        return;
      }
      
      const taxYear = parseInt(req.query.taxYear as string, 10);
      const quarter = req.query.quarter ? parseInt(req.query.quarter as string, 10) : undefined;
      
      if (isNaN(taxYear) || taxYear < 2000 || taxYear > new Date().getFullYear() + 1) {
        res.status(400).json({ error: 'Invalid tax year' });
        return;
      }
      
      if (quarter !== undefined && (quarter < 1 || quarter > 4)) {
        res.status(400).json({ error: 'Invalid quarter (must be 1-4)' });
        return;
      }
      
      const taxReport = await this.financialService.generateTaxReport(tenantId, taxYear, quarter);
      
      res.json(taxReport);
    } catch (error) {
      logger.error('Error generating tax report', { error, query: req.query });
      res.status(500).json({ error: 'Failed to generate tax report' });
    }
  };
  
  /**
   * Get financial dashboard data
   */
  getFinancialDashboard = async (req: Request, res: Response): Promise<void> => {
    try {
      const tenantId = req.user?.tenantId;
      if (!tenantId) {
        res.status(401).json({ error: 'Tenant ID not found' });
        return;
      }
      
      const period = req.query.period as ReportPeriod || ReportPeriod.MONTHLY;
      
      const dashboardData = await this.financialService.getFinancialDashboard(tenantId, period);
      
      res.json(dashboardData);
    } catch (error) {
      logger.error('Error getting financial dashboard data', { error, query: req.query });
      res.status(500).json({ error: 'Failed to get financial dashboard data' });
    }
  };
  
  /**
   * Process recurring expenses
   */
  processRecurringExpenses = async (req: Request, res: Response): Promise<void> => {
    try {
      const processedCount = await this.financialService.processRecurringExpenses();
      
      res.json({ processedCount });
    } catch (error) {
      logger.error('Error processing recurring expenses', { error });
      res.status(500).json({ error: 'Failed to process recurring expenses' });
    }
  };
  
  /**
   * Validate financial data integrity
   */
  validateFinancialDataIntegrity = async (req: Request, res: Response): Promise<void> => {
    try {
      const tenantId = req.user?.tenantId;
      if (!tenantId) {
        res.status(401).json({ error: 'Tenant ID not found' });
        return;
      }
      
      const startDate = new Date(req.query.startDate as string);
      const endDate = new Date(req.query.endDate as string);
      
      if (isNaN(startDate.getTime()) || isNaN(endDate.getTime())) {
        res.status(400).json({ error: 'Invalid date range' });
        return;
      }
      
      const validationResult = await this.financialService.validateFinancialDataIntegrity(
        tenantId,
        startDate,
        endDate
      );
      
      res.json(validationResult);
    } catch (error) {
      logger.error('Error validating financial data integrity', { error, query: req.query });
      res.status(500).json({ error: 'Failed to validate financial data integrity' });
    }
  };
}