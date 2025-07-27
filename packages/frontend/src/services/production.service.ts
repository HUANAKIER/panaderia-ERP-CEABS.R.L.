import { apiService } from './api';
import {
  ProductionSchedule,
  CreateProductionScheduleRequest,
  UpdateProductionScheduleRequest,
  ProductionScheduleSearchParams,
  ProductionCapacity,
  ProductionCapacityCheckRequest,
  ProductionCapacityCheckResult,
  AllocateIngredientsRequest,
  AllocateIngredientsResult,
  OptimizeScheduleRequest,
  OptimizeScheduleResult,
  ProductionDashboard,
  ProductionReportRequest,
  ProductionReport
} from '@shared/types/production';
import { PaginatedResponse } from '@shared/types/common';
import { ProductionStatus } from '@bakery-crm-erp/shared';
import { ProductionStatus } from '@bakery-crm-erp/shared';
import { ProductionStatus } from '@bakery-crm-erp/shared';

export class ProductionService {
  private readonly basePath = '/production';

  // Production schedule management
  async getSchedules(params?: ProductionScheduleSearchParams): Promise<PaginatedResponse<ProductionSchedule>> {
    const queryParams = new URLSearchParams();
    
    if (params?.query) queryParams.append('query', params.query);
    if (params?.orderId) queryParams.append('orderId', params.orderId);
    if (params?.recipeId) queryParams.append('recipeId', params.recipeId);
    if (params?.status) queryParams.append('status', params.status);
    if (params?.priority) queryParams.append('priority', params.priority);
    if (params?.assignedUserId) queryParams.append('assignedUserId', params.assignedUserId);
    if (params?.dateRange) {
      queryParams.append('startDate', params.dateRange.start.toISOString());
      queryParams.append('endDate', params.dateRange.end.toISOString());
    }
    if (params?.deliveryDateRange) {
      queryParams.append('deliveryStartDate', params.deliveryDateRange.start.toISOString());
      queryParams.append('deliveryEndDate', params.deliveryDateRange.end.toISOString());
    }
    if (params?.hasConflicts !== undefined) queryParams.append('hasConflicts', params.hasConflicts.toString());
    if (params?.sortBy) queryParams.append('sortBy', params.sortBy);
    if (params?.sortDirection) queryParams.append('sortDirection', params.sortDirection);
    if (params?.pagination?.page) queryParams.append('page', params.pagination.page.toString());
    if (params?.pagination?.limit) queryParams.append('limit', params.pagination.limit.toString());

    const url = queryParams.toString() ? `${this.basePath}/schedules?${queryParams}` : `${this.basePath}/schedules`;
    return apiService.get<PaginatedResponse<ProductionSchedule>>(url);
  }

  async getSchedule(id: string): Promise<ProductionSchedule> {
    return apiService.get<ProductionSchedule>(`${this.basePath}/schedules/${id}`);
  }

  async createSchedule(scheduleData: CreateProductionScheduleRequest): Promise<ProductionSchedule> {
    return apiService.post<ProductionSchedule>(`${this.basePath}/schedules`, scheduleData);
  }

  async updateSchedule(id: string, updates: UpdateProductionScheduleRequest): Promise<ProductionSchedule> {
    return apiService.put<ProductionSchedule>(`${this.basePath}/schedules/${id}`, updates);
  }

  async deleteSchedule(id: string): Promise<void> {
    return apiService.delete<void>(`${this.basePath}/schedules/${id}`);
  }

  // Capacity management
  async getCapacityConfigurations(): Promise<ProductionCapacity[]> {
    return apiService.get<ProductionCapacity[]>(`${this.basePath}/capacity`);
  }

  async getCapacityConfiguration(id: string): Promise<ProductionCapacity> {
    return apiService.get<ProductionCapacity>(`${this.basePath}/capacity/${id}`);
  }

  async createCapacityConfiguration(capacityData: Omit<ProductionCapacity, 'id' | 'createdAt' | 'updatedAt'>): Promise<ProductionCapacity> {
    return apiService.post<ProductionCapacity>(`${this.basePath}/capacity`, capacityData);
  }

  async updateCapacityConfiguration(id: string, updates: Partial<ProductionCapacity>): Promise<ProductionCapacity> {
    return apiService.put<ProductionCapacity>(`${this.basePath}/capacity/${id}`, updates);
  }

  async deleteCapacityConfiguration(id: string): Promise<void> {
    return apiService.delete<void>(`${this.basePath}/capacity/${id}`);
  }

  async checkCapacity(request: ProductionCapacityCheckRequest): Promise<ProductionCapacityCheckResult> {
    return apiService.post<ProductionCapacityCheckResult>(`${this.basePath}/capacity/check`, request);
  }

  // Ingredient allocation
  async allocateIngredients(request: AllocateIngredientsRequest): Promise<AllocateIngredientsResult> {
    return apiService.post<AllocateIngredientsResult>(`${this.basePath}/schedules/${request.productionScheduleId}/allocate-ingredients`, request);
  }

  async deallocateIngredients(scheduleId: string): Promise<void> {
    return apiService.delete<void>(`${this.basePath}/schedules/${scheduleId}/allocate-ingredients`);
  }

  // Schedule optimization
  async optimizeSchedule(request: OptimizeScheduleRequest): Promise<OptimizeScheduleResult> {
    return apiService.post<OptimizeScheduleResult>(`${this.basePath}/optimize`, request);
  }

  // Dashboard and reporting
  async getDashboard(date?: Date): Promise<ProductionDashboard> {
    const queryParams = date ? `?date=${date.toISOString()}` : '';
    return apiService.get<ProductionDashboard>(`${this.basePath}/dashboard${queryParams}`);
  }

  async generateReport(request: ProductionReportRequest): Promise<ProductionReport> {
    return apiService.post<ProductionReport>(`${this.basePath}/reports`, request);
  }

  async getReports(): Promise<ProductionReport[]> {
    return apiService.get<ProductionReport[]>(`${this.basePath}/reports`);
  }

  async getReport(id: string): Promise<ProductionReport> {
    return apiService.get<ProductionReport>(`${this.basePath}/reports/${id}`);
  }

  async deleteReport(id: string): Promise<void> {
    return apiService.delete<void>(`${this.basePath}/reports/${id}`);
  }

  // Utility methods
  async getSchedulesForDate(date: Date): Promise<ProductionSchedule[]> {
    const startDate = new Date(date);
    startDate.setHours(0, 0, 0, 0);
    const endDate = new Date(date);
    endDate.setHours(23, 59, 59, 999);

    const response = await this.getSchedules({
      dateRange: { start: startDate, end: endDate },
      sortBy: 'scheduledStartTime',
      sortDirection: 'asc'
    });

    return response.data;
  }

  async getUpcomingSchedules(days: number = 7): Promise<ProductionSchedule[]> {
    const startDate = new Date();
    const endDate = new Date();
    endDate.setDate(startDate.getDate() + days);

    const response = await this.getSchedules({
      dateRange: { start: startDate, end: endDate },
      sortBy: 'scheduledStartTime',
      sortDirection: 'asc'
    });

    return response.data;
  }

  async getOverdueSchedules(): Promise<ProductionSchedule[]> {
    const now = new Date();
    const response = await this.getSchedules({
      dateRange: { start: new Date(2020, 0, 1), end: now },
      status: ProductionStatus.PLANNED,
      sortBy: 'deliveryDate',
      sortDirection: 'asc'
    });

    return response.data.filter(schedule => 
      new Date(schedule.deliveryDate) < now && 
      schedule.status !== ProductionStatus.COMPLETED && 
      schedule.status !== ProductionStatus.CANCELLED
    );
  }
}

export const productionService = new ProductionService();