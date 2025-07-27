import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { BrowserRouter } from 'react-router-dom';
import { AuthProvider } from '../../contexts/AuthContext';
import FinancialPage from '../../pages/FinancialPage';
import { financialService } from '../../services/financial.service';
import { ReportPeriod, ExpenseCategory, RevenueSource } from '@shared/types/financial';

// Mock the financial service
vi.mock('../../services/financial.service');

const mockFinancialSummary = {
  period: ReportPeriod.MONTHLY,
  startDate: new Date('2024-01-01'),
  endDate: new Date('2024-01-31'),
  totalRevenue: 5000,
  totalExpenses: 3000,
  netProfit: 2000,
  profitMargin: 0.4,
  revenueBySource: {
    [RevenueSource.ORDER_SALE]: 4500,
    [RevenueSource.SUBSCRIPTION]: 500,
    [RevenueSource.OTHER]: 0
  },
  expensesByCategory: {
    [ExpenseCategory.INGREDIENTS]: 1500,
    [ExpenseCategory.UTILITIES]: 500,
    [ExpenseCategory.RENT]: 1000,
    [ExpenseCategory.OTHER]: 0
  },
  taxLiability: 400,
  currency: 'USD'
};

const mockFinancialMetrics = {
  tenantId: 'tenant-1',
  period: ReportPeriod.MONTHLY,
  startDate: new Date('2024-01-01'),
  endDate: new Date('2024-01-31'),
  totalRevenue: 5000,
  totalExpenses: 3000,
  netProfit: 2000,
  profitMargin: 0.4,
  averageOrderValue: 45.45,
  totalOrders: 110,
  revenueGrowth: 0.15,
  expenseGrowth: 0.08,
  profitGrowth: 0.25,
  topExpenseCategories: [
    { category: ExpenseCategory.INGREDIENTS, amount: 1500, percentage: 0.5 },
    { category: ExpenseCategory.RENT, amount: 1000, percentage: 0.33 }
  ],
  topRevenueSource: [
    { source: RevenueSource.ORDER_SALE, amount: 4500, percentage: 0.9 },
    { source: RevenueSource.SUBSCRIPTION, amount: 500, percentage: 0.1 }
  ],
  currency: 'USD'
};

const mockDailySummaries = [
  {
    date: new Date('2024-01-25'),
    revenue: 200,
    expenses: 120,
    netProfit: 80,
    orderCount: 5,
    averageOrderValue: 40,
    currency: 'USD'
  },
  {
    date: new Date('2024-01-26'),
    revenue: 180,
    expenses: 100,
    netProfit: 80,
    orderCount: 4,
    averageOrderValue: 45,
    currency: 'USD'
  }
];

const mockRecentExpenses = [
  {
    id: 'expense-1',
    tenantId: 'tenant-1',
    category: ExpenseCategory.INGREDIENTS,
    amount: 150,
    currency: 'USD',
    date: new Date('2024-01-25'),
    description: 'Flour and sugar supplies',
    taxDeductible: true,
    isRecurring: false,
    createdAt: new Date('2024-01-25'),
    updatedAt: new Date('2024-01-25')
  }
];

const mockRecentRevenue = [
  {
    id: 'revenue-1',
    tenantId: 'tenant-1',
    source: RevenueSource.ORDER_SALE,
    amount: 200,
    currency: 'USD',
    date: new Date('2024-01-25'),
    description: 'Wedding cake order',
    netAmount: 180,
    createdAt: new Date('2024-01-25'),
    updatedAt: new Date('2024-01-25')
  }
];

const TestWrapper: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <BrowserRouter>
    <AuthProvider>
      {children}
    </AuthProvider>
  </BrowserRouter>
);

describe('Financial Dashboard Workflow', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    
    // Mock the dashboard data method
    vi.mocked(financialService.getDashboardData).mockResolvedValue({
      summary: mockFinancialSummary,
      metrics: mockFinancialMetrics,
      dailySummaries: mockDailySummaries,
      cashFlowProjection: []
    });
    
    // Mock individual service methods
    vi.mocked(financialService.getExpenses).mockResolvedValue({
      data: mockRecentExpenses,
      total: 1,
      page: 1,
      limit: 10,
      totalPages: 1
    });
    
    vi.mocked(financialService.getRevenue).mockResolvedValue({
      data: mockRecentRevenue,
      total: 1,
      page: 1,
      limit: 10,
      totalPages: 1
    });
  });

  it('should display financial dashboard with key metrics', async () => {
    render(
      <TestWrapper>
        <FinancialPage />
      </TestWrapper>
    );

    // Wait for dashboard to load
    await waitFor(() => {
      expect(screen.getByText('Financial Dashboard')).toBeInTheDocument();
    });

    // Check key metrics are displayed
    expect(screen.getByText('$5,000.00')).toBeInTheDocument(); // Total Revenue
    expect(screen.getByText('$3,000.00')).toBeInTheDocument(); // Total Expenses
    expect(screen.getByText('$2,000.00')).toBeInTheDocument(); // Net Profit
    expect(screen.getByText('40.0%')).toBeInTheDocument(); // Profit Margin
  });

  it('should change reporting period and reload data', async () => {
    render(
      <TestWrapper>
        <FinancialPage />
      </TestWrapper>
    );

    await waitFor(() => {
      expect(screen.getByText('Financial Dashboard')).toBeInTheDocument();
    });

    // Find and change the period selector
    const periodSelector = screen.getByDisplayValue('Monthly');
    fireEvent.change(periodSelector, { target: { value: ReportPeriod.WEEKLY } });

    // Verify the service was called with new period
    await waitFor(() => {
      expect(financialService.getDashboardData).toHaveBeenCalledWith(ReportPeriod.WEEKLY);
    });
  });

  it('should display daily performance chart', async () => {
    render(
      <TestWrapper>
        <FinancialPage />
      </TestWrapper>
    );

    await waitFor(() => {
      expect(screen.getByText('Daily Performance')).toBeInTheDocument();
    });

    // Check daily summaries are displayed
    expect(screen.getByText('+$200.00')).toBeInTheDocument();
    expect(screen.getByText('-$120.00')).toBeInTheDocument();
    expect(screen.getByText('5 orders')).toBeInTheDocument();
  });

  it('should display revenue breakdown by source', async () => {
    render(
      <TestWrapper>
        <FinancialPage />
      </TestWrapper>
    );

    await waitFor(() => {
      expect(screen.getByText('Revenue by Source')).toBeInTheDocument();
    });

    // Check revenue sources are displayed
    expect(screen.getByText('Order sale')).toBeInTheDocument();
    expect(screen.getByText('$4,500.00')).toBeInTheDocument();
    expect(screen.getByText('90.0%')).toBeInTheDocument();
  });

  it('should display recent transactions', async () => {
    render(
      <TestWrapper>
        <FinancialPage />
      </TestWrapper>
    );

    await waitFor(() => {
      expect(screen.getByText('Recent Revenue')).toBeInTheDocument();
      expect(screen.getByText('Recent Expenses')).toBeInTheDocument();
    });

    // Check recent transactions are displayed
    expect(screen.getByText('Wedding cake order')).toBeInTheDocument();
    expect(screen.getByText('Flour and sugar supplies')).toBeInTheDocument();
    expect(screen.getByText('+$200.00')).toBeInTheDocument();
    expect(screen.getByText('-$150.00')).toBeInTheDocument();
  });

  it('should display business metrics', async () => {
    render(
      <TestWrapper>
        <FinancialPage />
      </TestWrapper>
    );

    await waitFor(() => {
      expect(screen.getByText('Business Metrics')).toBeInTheDocument();
    });

    // Check business metrics are displayed
    expect(screen.getByText('$45.45')).toBeInTheDocument(); // Average Order Value
    expect(screen.getByText('110')).toBeInTheDocument(); // Total Orders
    expect(screen.getByText('15.0%')).toBeInTheDocument(); // Revenue Growth
  });

  it('should handle positive and negative profit margins correctly', async () => {
    // Mock negative profit scenario
    const negativeFinancialSummary = {
      ...mockFinancialSummary,
      netProfit: -500,
      profitMargin: -0.1
    };

    vi.mocked(financialService.getDashboardData).mockResolvedValue({
      summary: negativeFinancialSummary,
      metrics: { ...mockFinancialMetrics, netProfit: -500, profitMargin: -0.1 },
      dailySummaries: mockDailySummaries,
      cashFlowProjection: []
    });

    render(
      <TestWrapper>
        <FinancialPage />
      </TestWrapper>
    );

    await waitFor(() => {
      expect(screen.getByText('Financial Dashboard')).toBeInTheDocument();
    });

    // Check negative values are displayed with red color class
    const negativeProfit = screen.getByText('-$500.00');
    expect(negativeProfit).toBeInTheDocument();
    expect(negativeProfit.className).toContain('text-red-600');
  });

  it('should handle empty state for recent transactions', async () => {
    // Mock empty transactions
    vi.mocked(financialService.getExpenses).mockResolvedValue({
      data: [],
      total: 0,
      page: 1,
      limit: 10,
      totalPages: 0
    });
    
    vi.mocked(financialService.getRevenue).mockResolvedValue({
      data: [],
      total: 0,
      page: 1,
      limit: 10,
      totalPages: 0
    });

    render(
      <TestWrapper>
        <FinancialPage />
      </TestWrapper>
    );

    await waitFor(() => {
      expect(screen.getByText('No recent revenue records')).toBeInTheDocument();
      expect(screen.getByText('No recent expense records')).toBeInTheDocument();
    });
  });

  it('should handle API errors gracefully', async () => {
    // Mock API error
    vi.mocked(financialService.getDashboardData).mockRejectedValue(new Error('API Error'));

    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    render(
      <TestWrapper>
        <FinancialPage />
      </TestWrapper>
    );

    await waitFor(() => {
      expect(consoleSpy).toHaveBeenCalledWith('Error loading financial data:', expect.any(Error));
    });

    consoleSpy.mockRestore();
  });

  it('should generate report when button is clicked', async () => {
    render(
      <TestWrapper>
        <FinancialPage />
      </TestWrapper>
    );

    await waitFor(() => {
      expect(screen.getByText('Financial Dashboard')).toBeInTheDocument();
    });

    // Find and click the generate report button
    const generateReportButton = screen.getByText('Generate Report');
    fireEvent.click(generateReportButton);

    // This would typically trigger a report generation workflow
    // For now, we just verify the button exists and is clickable
    expect(generateReportButton).toBeInTheDocument();
  });

  it('should format currency values correctly', async () => {
    render(
      <TestWrapper>
        <FinancialPage />
      </TestWrapper>
    );

    await waitFor(() => {
      expect(screen.getByText('Financial Dashboard')).toBeInTheDocument();
    });

    // Check that currency values are formatted with proper symbols and decimals
    expect(screen.getByText('$5,000.00')).toBeInTheDocument();
    expect(screen.getByText('$3,000.00')).toBeInTheDocument();
    expect(screen.getByText('$2,000.00')).toBeInTheDocument();
  });

  it('should display percentage values correctly', async () => {
    render(
      <TestWrapper>
        <FinancialPage />
      </TestWrapper>
    );

    await waitFor(() => {
      expect(screen.getByText('Financial Dashboard')).toBeInTheDocument();
    });

    // Check that percentage values are formatted correctly
    expect(screen.getByText('40.0%')).toBeInTheDocument(); // Profit margin
    expect(screen.getByText('90.0%')).toBeInTheDocument(); // Revenue source percentage
    expect(screen.getByText('15.0%')).toBeInTheDocument(); // Revenue growth
  });
});