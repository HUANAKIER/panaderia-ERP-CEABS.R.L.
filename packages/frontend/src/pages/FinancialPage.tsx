import React, { useState, useEffect } from 'react';
import { FinancialSummary, FinancialMetrics, DailyFinancialSummary, ReportPeriod, ExpenseRecord, RevenueRecord } from '@shared/types/financial';
import { financialService } from '../services/financial.service';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { LoadingSpinner } from '../components/ui/LoadingSpinner';

const FinancialPage: React.FC = () => {
  const [summary, setSummary] = useState<FinancialSummary | null>(null);
  const [metrics, setMetrics] = useState<FinancialMetrics | null>(null);
  const [dailySummaries, setDailySummaries] = useState<DailyFinancialSummary[]>([]);
  const [recentExpenses, setRecentExpenses] = useState<ExpenseRecord[]>([]);
  const [recentRevenue, setRecentRevenue] = useState<RevenueRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedPeriod, setSelectedPeriod] = useState<ReportPeriod>(ReportPeriod.MONTHLY);

  useEffect(() => {
    loadFinancialData();
  }, [selectedPeriod]);

  const loadFinancialData = async () => {
    try {
      setLoading(true);
      
      // Load dashboard data
      const dashboardData = await financialService.getDashboardData(selectedPeriod);
      setSummary(dashboardData.summary);
      setMetrics(dashboardData.metrics);
      setDailySummaries(dashboardData.dailySummaries);

      // Load recent transactions
      const endDate = new Date();
      const startDate = new Date();
      startDate.setDate(endDate.getDate() - 30);

      const [expensesResponse, revenueResponse] = await Promise.all([
        financialService.getExpenses({
          tenantId: 'current',
          dateRange: { start: startDate, end: endDate },
          pagination: { page: 1, limit: 10 }
        }),
        financialService.getRevenue({
          tenantId: 'current',
          dateRange: { start: startDate, end: endDate },
          pagination: { page: 1, limit: 10 }
        })
      ]);

      setRecentExpenses(expensesResponse.data);
      setRecentRevenue(revenueResponse.data);
    } catch (error) {
      console.error('Error loading financial data:', error);
    } finally {
      setLoading(false);
    }
  };

  const formatCurrency = (amount: number): string => {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD'
    }).format(amount);
  };

  const formatPercentage = (value: number): string => {
    return `${(value * 100).toFixed(1)}%`;
  };

  const formatDate = (date: Date | string): string => {
    return new Date(date).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric'
    });
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <LoadingSpinner />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Financial Dashboard</h1>
          <p className="text-gray-600">Track your business financial performance</p>
        </div>
        <div className="flex items-center gap-4">
          <select
            value={selectedPeriod}
            onChange={(e) => setSelectedPeriod(e.target.value as ReportPeriod)}
            className="px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            <option value={ReportPeriod.WEEKLY}>Weekly</option>
            <option value={ReportPeriod.MONTHLY}>Monthly</option>
            <option value={ReportPeriod.QUARTERLY}>Quarterly</option>
            <option value={ReportPeriod.YEARLY}>Yearly</option>
          </select>
          <Button>Generate Report</Button>
        </div>
      </div>

      {/* Key Metrics */}
      {summary && (
        <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
          <Card>
            <div className="text-center">
              <p className="text-sm font-medium text-gray-600">Total Revenue</p>
              <p className="text-2xl font-bold text-green-600">{formatCurrency(summary.totalRevenue)}</p>
              <p className="text-xs text-gray-500 mt-1">{selectedPeriod} period</p>
            </div>
          </Card>
          
          <Card>
            <div className="text-center">
              <p className="text-sm font-medium text-gray-600">Total Expenses</p>
              <p className="text-2xl font-bold text-red-600">{formatCurrency(summary.totalExpenses)}</p>
              <p className="text-xs text-gray-500 mt-1">{selectedPeriod} period</p>
            </div>
          </Card>
          
          <Card>
            <div className="text-center">
              <p className="text-sm font-medium text-gray-600">Net Profit</p>
              <p className={`text-2xl font-bold ${summary.netProfit >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                {formatCurrency(summary.netProfit)}
              </p>
              <p className="text-xs text-gray-500 mt-1">{selectedPeriod} period</p>
            </div>
          </Card>
          
          <Card>
            <div className="text-center">
              <p className="text-sm font-medium text-gray-600">Profit Margin</p>
              <p className={`text-2xl font-bold ${summary.profitMargin >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                {formatPercentage(summary.profitMargin)}
              </p>
              <p className="text-xs text-gray-500 mt-1">{selectedPeriod} period</p>
            </div>
          </Card>
        </div>
      )}

      {/* Charts and Analytics */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Daily Performance Chart */}
        <Card>
          <div className="p-6">
            <h3 className="text-lg font-semibold text-gray-900 mb-4">Daily Performance</h3>
            <div className="space-y-3">
              {dailySummaries.slice(-7).map((day, index) => (
                <div key={index} className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <span className="text-sm font-medium text-gray-600 w-16">
                      {formatDate(day.date)}
                    </span>
                    <div className="flex-1">
                      <div className="flex items-center gap-2 text-sm">
                        <span className="text-green-600">+{formatCurrency(day.revenue)}</span>
                        <span className="text-red-600">-{formatCurrency(day.expenses)}</span>
                      </div>
                    </div>
                  </div>
                  <div className="text-right">
                    <p className={`text-sm font-medium ${day.netProfit >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                      {formatCurrency(day.netProfit)}
                    </p>
                    <p className="text-xs text-gray-500">{day.orderCount} orders</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </Card>

        {/* Revenue Breakdown */}
        {summary && (
          <Card>
            <div className="p-6">
              <h3 className="text-lg font-semibold text-gray-900 mb-4">Revenue by Source</h3>
              <div className="space-y-3">
                {Object.entries(summary.revenueBySource).map(([source, amount]) => (
                  <div key={source} className="flex items-center justify-between">
                    <span className="text-sm font-medium text-gray-600 capitalize">
                      {source.replace('_', ' ')}
                    </span>
                    <div className="text-right">
                      <p className="text-sm font-medium">{formatCurrency(amount)}</p>
                      <p className="text-xs text-gray-500">
                        {formatPercentage(amount / summary.totalRevenue)}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </Card>
        )}
      </div>

      {/* Recent Transactions */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Recent Revenue */}
        <Card>
          <div className="p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-semibold text-gray-900">Recent Revenue</h3>
              <Button variant="outline" size="sm">View All</Button>
            </div>
            <div className="space-y-3">
              {recentRevenue.length === 0 ? (
                <p className="text-gray-500 text-center py-4">No recent revenue records</p>
              ) : (
                recentRevenue.map((revenue) => (
                  <div key={revenue.id} className="flex items-center justify-between">
                    <div>
                      <p className="text-sm font-medium text-gray-900">{revenue.description}</p>
                      <p className="text-xs text-gray-500">
                        {formatDate(revenue.date)} • {revenue.source.replace('_', ' ')}
                      </p>
                    </div>
                    <p className="text-sm font-medium text-green-600">
                      +{formatCurrency(revenue.amount)}
                    </p>
                  </div>
                ))
              )}
            </div>
          </div>
        </Card>

        {/* Recent Expenses */}
        <Card>
          <div className="p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-semibold text-gray-900">Recent Expenses</h3>
              <Button variant="outline" size="sm">View All</Button>
            </div>
            <div className="space-y-3">
              {recentExpenses.length === 0 ? (
                <p className="text-gray-500 text-center py-4">No recent expense records</p>
              ) : (
                recentExpenses.map((expense) => (
                  <div key={expense.id} className="flex items-center justify-between">
                    <div>
                      <p className="text-sm font-medium text-gray-900">{expense.description}</p>
                      <p className="text-xs text-gray-500">
                        {formatDate(expense.date)} • {expense.category.replace('_', ' ')}
                      </p>
                    </div>
                    <p className="text-sm font-medium text-red-600">
                      -{formatCurrency(expense.amount)}
                    </p>
                  </div>
                ))
              )}
            </div>
          </div>
        </Card>
      </div>

      {/* Additional Metrics */}
      {metrics && (
        <Card>
          <div className="p-6">
            <h3 className="text-lg font-semibold text-gray-900 mb-4">Business Metrics</h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <div className="text-center">
                <p className="text-sm font-medium text-gray-600">Average Order Value</p>
                <p className="text-xl font-bold text-gray-900">{formatCurrency(metrics.averageOrderValue)}</p>
              </div>
              <div className="text-center">
                <p className="text-sm font-medium text-gray-600">Total Orders</p>
                <p className="text-xl font-bold text-gray-900">{metrics.totalOrders}</p>
              </div>
              <div className="text-center">
                <p className="text-sm font-medium text-gray-600">Revenue Growth</p>
                <p className={`text-xl font-bold ${metrics.revenueGrowth >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                  {formatPercentage(metrics.revenueGrowth)}
                </p>
              </div>
            </div>
          </div>
        </Card>
      )}
    </div>
  );
};

export default FinancialPage;