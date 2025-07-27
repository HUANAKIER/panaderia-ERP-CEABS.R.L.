import React, { useState, useEffect } from 'react';
import { ProductionSchedule, ProductionStatus, ProductionPriority, ProductionDashboard } from '@shared/types/production';
import { productionService } from '../services/production.service';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { LoadingSpinner } from '../components/ui/LoadingSpinner';

const ProductionPage: React.FC = () => {
  const [schedules, setSchedules] = useState<ProductionSchedule[]>([]);
  const [dashboard, setDashboard] = useState<ProductionDashboard | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedDate, setSelectedDate] = useState(new Date());
  const [viewMode, setViewMode] = useState<'today' | 'week' | 'upcoming'>('today');

  useEffect(() => {
    loadProductionData();
  }, [selectedDate, viewMode]);

  const loadProductionData = async () => {
    try {
      setLoading(true);
      
      // Load dashboard data
      const dashboardData = await productionService.getDashboard(selectedDate);
      setDashboard(dashboardData);

      // Load schedules based on view mode
      let schedulesData: ProductionSchedule[] = [];
      
      switch (viewMode) {
        case 'today':
          schedulesData = await productionService.getSchedulesForDate(selectedDate);
          break;
        case 'week':
          const weekStart = new Date(selectedDate);
          weekStart.setDate(selectedDate.getDate() - selectedDate.getDay());
          const weekEnd = new Date(weekStart);
          weekEnd.setDate(weekStart.getDate() + 6);
          
          const weekResponse = await productionService.getSchedules({
            dateRange: { start: weekStart, end: weekEnd },
            sortBy: 'scheduledStartTime',
            sortDirection: 'asc'
          });
          schedulesData = weekResponse.data;
          break;
        case 'upcoming':
          schedulesData = await productionService.getUpcomingSchedules(7);
          break;
      }
      
      setSchedules(schedulesData);
    } catch (error) {
      console.error('Error loading production data:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleStatusUpdate = async (scheduleId: string, newStatus: ProductionStatus) => {
    try {
      await productionService.updateSchedule(scheduleId, { status: newStatus });
      await loadProductionData();
    } catch (error) {
      console.error('Error updating production status:', error);
    }
  };

  const getStatusColor = (status: ProductionStatus): string => {
    switch (status) {
      case ProductionStatus.PLANNED:
        return 'bg-blue-100 text-blue-800';
      case ProductionStatus.IN_PROGRESS:
        return 'bg-yellow-100 text-yellow-800';
      case ProductionStatus.COMPLETED:
        return 'bg-green-100 text-green-800';
      case ProductionStatus.DELAYED:
        return 'bg-red-100 text-red-800';
      case ProductionStatus.CANCELLED:
        return 'bg-gray-100 text-gray-800';
      default:
        return 'bg-gray-100 text-gray-800';
    }
  };

  const getPriorityColor = (priority: ProductionPriority): string => {
    switch (priority) {
      case ProductionPriority.LOW:
        return 'bg-gray-100 text-gray-800';
      case ProductionPriority.NORMAL:
        return 'bg-blue-100 text-blue-800';
      case ProductionPriority.HIGH:
        return 'bg-orange-100 text-orange-800';
      case ProductionPriority.URGENT:
        return 'bg-red-100 text-red-800';
      default:
        return 'bg-gray-100 text-gray-800';
    }
  };

  const formatTime = (date: Date | string): string => {
    return new Date(date).toLocaleTimeString('en-US', {
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  const formatDate = (date: Date | string): string => {
    return new Date(date).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric'
    });
  };

  const formatDuration = (minutes: number): string => {
    const hours = Math.floor(minutes / 60);
    const mins = minutes % 60;
    return hours > 0 ? `${hours}h ${mins}m` : `${mins}m`;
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
          <h1 className="text-2xl font-bold text-gray-900">Production Planning</h1>
          <p className="text-gray-600">Manage production schedules and capacity</p>
        </div>
        <div className="flex items-center gap-4">
          <input
            type="date"
            value={selectedDate.toISOString().split('T')[0]}
            onChange={(e) => setSelectedDate(new Date(e.target.value))}
            className="px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
          <Button>Schedule Production</Button>
        </div>
      </div>

      {/* Dashboard Summary */}
      {dashboard && (
        <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
          <Card>
            <div className="text-center">
              <p className="text-sm font-medium text-gray-600">Total Scheduled</p>
              <p className="text-2xl font-bold text-blue-600">{dashboard.totalScheduledItems}</p>
              <p className="text-xs text-gray-500 mt-1">items today</p>
            </div>
          </Card>
          
          <Card>
            <div className="text-center">
              <p className="text-sm font-medium text-gray-600">Completed</p>
              <p className="text-2xl font-bold text-green-600">{dashboard.completedItems}</p>
              <p className="text-xs text-gray-500 mt-1">
                {dashboard.totalScheduledItems > 0 
                  ? `${Math.round((dashboard.completedItems / dashboard.totalScheduledItems) * 100)}% complete`
                  : '0% complete'
                }
              </p>
            </div>
          </Card>
          
          <Card>
            <div className="text-center">
              <p className="text-sm font-medium text-gray-600">In Progress</p>
              <p className="text-2xl font-bold text-yellow-600">{dashboard.inProgressItems}</p>
              <p className="text-xs text-gray-500 mt-1">items active</p>
            </div>
          </Card>
          
          <Card>
            <div className="text-center">
              <p className="text-sm font-medium text-gray-600">Capacity Used</p>
              <p className="text-2xl font-bold text-purple-600">{Math.round(dashboard.capacityUtilization * 100)}%</p>
              <p className="text-xs text-gray-500 mt-1">of total capacity</p>
            </div>
          </Card>
        </div>
      )}

      {/* View Mode Selector */}
      <Card>
        <div className="flex items-center gap-4">
          <div className="flex bg-gray-100 rounded-lg p-1">
            <button
              onClick={() => setViewMode('today')}
              className={`px-4 py-2 rounded-md text-sm font-medium transition-colors ${
                viewMode === 'today' 
                  ? 'bg-white text-blue-600 shadow-sm' 
                  : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              Today
            </button>
            <button
              onClick={() => setViewMode('week')}
              className={`px-4 py-2 rounded-md text-sm font-medium transition-colors ${
                viewMode === 'week' 
                  ? 'bg-white text-blue-600 shadow-sm' 
                  : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              This Week
            </button>
            <button
              onClick={() => setViewMode('upcoming')}
              className={`px-4 py-2 rounded-md text-sm font-medium transition-colors ${
                viewMode === 'upcoming' 
                  ? 'bg-white text-blue-600 shadow-sm' 
                  : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              Upcoming
            </button>
          </div>
          
          {dashboard && dashboard.activeConflicts > 0 && (
            <div className="flex items-center gap-2 text-red-600">
              <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 20 20">
                <path fillRule="evenodd" d="M8.257 3.099c.765-1.36 2.722-1.36 3.486 0l5.58 9.92c.75 1.334-.213 2.98-1.742 2.98H4.42c-1.53 0-2.493-1.646-1.743-2.98l5.58-9.92zM11 13a1 1 0 11-2 0 1 1 0 012 0zm-1-8a1 1 0 00-1 1v3a1 1 0 002 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
              </svg>
              <span className="text-sm font-medium">{dashboard.activeConflicts} conflicts</span>
            </div>
          )}
        </div>
      </Card>

      {/* Production Schedule */}
      <div className="space-y-4">
        {schedules.length === 0 ? (
          <Card>
            <div className="text-center py-12">
              <p className="text-gray-500">No production scheduled for this period</p>
              <Button className="mt-4">
                Schedule Production
              </Button>
            </div>
          </Card>
        ) : (
          schedules.map((schedule) => (
            <Card key={schedule.id} className="hover:shadow-md transition-shadow">
              <div className="flex items-center justify-between">
                <div className="flex-1">
                  <div className="flex items-center gap-3 mb-2">
                    <h3 className="font-semibold text-gray-900">
                      {schedule.recipeName}
                    </h3>
                    <span className={`px-2 py-1 rounded-full text-xs font-medium ${getStatusColor(schedule.status)}`}>
                      {schedule.status.replace('_', ' ').toUpperCase()}
                    </span>
                    <span className={`px-2 py-1 rounded-full text-xs font-medium ${getPriorityColor(schedule.priority)}`}>
                      {schedule.priority.toUpperCase()}
                    </span>
                    {schedule.conflicts.length > 0 && (
                      <span className="px-2 py-1 rounded-full text-xs font-medium bg-red-100 text-red-800">
                        {schedule.conflicts.length} conflicts
                      </span>
                    )}
                  </div>
                  
                  <div className="grid grid-cols-1 md:grid-cols-4 gap-4 text-sm text-gray-600">
                    <div>
                      <span className="font-medium">Quantity:</span> {schedule.quantity}
                    </div>
                    <div>
                      <span className="font-medium">Start:</span> {formatTime(schedule.scheduledStartTime)}
                    </div>
                    <div>
                      <span className="font-medium">Duration:</span> {formatDuration(schedule.estimatedDuration)}
                    </div>
                    <div>
                      <span className="font-medium">Delivery:</span> {formatDate(schedule.deliveryDate)}
                    </div>
                  </div>
                  
                  {schedule.customerName && (
                    <div className="mt-2 text-sm text-gray-600">
                      <span className="font-medium">Customer:</span> {schedule.customerName}
                    </div>
                  )}
                  
                  {schedule.assignedUserName && (
                    <div className="mt-1 text-sm text-gray-600">
                      <span className="font-medium">Assigned to:</span> {schedule.assignedUserName}
                    </div>
                  )}
                </div>
                
                <div className="flex items-center gap-2">
                  {schedule.status === ProductionStatus.PLANNED && (
                    <Button
                      size="sm"
                      onClick={() => handleStatusUpdate(schedule.id, ProductionStatus.IN_PROGRESS)}
                    >
                      Start
                    </Button>
                  )}
                  {schedule.status === ProductionStatus.IN_PROGRESS && (
                    <Button
                      size="sm"
                      onClick={() => handleStatusUpdate(schedule.id, ProductionStatus.COMPLETED)}
                    >
                      Complete
                    </Button>
                  )}
                  
                  <Button
                    variant="outline"
                    size="sm"
                  >
                    Edit
                  </Button>
                </div>
              </div>
              
              {schedule.conflicts.length > 0 && (
                <div className="mt-4 p-3 bg-red-50 rounded-md">
                  <h4 className="text-sm font-medium text-red-800 mb-2">Conflicts:</h4>
                  <div className="space-y-1">
                    {schedule.conflicts.map((conflict, index) => (
                      <div key={index} className="text-sm text-red-700">
                        <span className="font-medium">{conflict.type.replace('_', ' ')}:</span> {conflict.description}
                        {conflict.suggestedResolution && (
                          <div className="text-xs text-red-600 mt-1">
                            Suggestion: {conflict.suggestedResolution}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </Card>
          ))
        )}
      </div>

      {/* Upcoming Deadlines */}
      {dashboard && dashboard.upcomingDeadlines.length > 0 && (
        <Card>
          <div className="p-6">
            <h3 className="text-lg font-semibold text-gray-900 mb-4">Upcoming Deadlines</h3>
            <div className="space-y-3">
              {dashboard.upcomingDeadlines.map((deadline, index) => (
                <div key={index} className="flex items-center justify-between">
                  <div>
                    <p className="text-sm font-medium text-gray-900">{deadline.recipeName}</p>
                    <p className="text-xs text-gray-500">{deadline.customerName}</p>
                  </div>
                  <div className="text-right">
                    <p className={`text-sm font-medium ${deadline.isAtRisk ? 'text-red-600' : 'text-gray-900'}`}>
                      {formatDate(deadline.deliveryDate)}
                    </p>
                    <span className={`text-xs px-2 py-1 rounded-full ${getStatusColor(deadline.status)}`}>
                      {deadline.status.replace('_', ' ')}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </Card>
      )}
    </div>
  );
};

export default ProductionPage;