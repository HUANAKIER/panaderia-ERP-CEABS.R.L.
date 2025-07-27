import { apiService } from './api';
import {
  Order,
  CreateOrderRequest,
  UpdateOrderRequest,
  OrderSearchParams,
  OrderStatusUpdateRequest,
  OrderInventoryCheckResult,
  OrderInventoryCheck,
  OrderStatusHistory
} from '@shared/types/order';
import { PaginatedResponse } from '@shared/types/common';

export class OrderService {
  private readonly basePath = '/orders';

  async getOrders(params?: OrderSearchParams): Promise<PaginatedResponse<Order>> {
    const queryParams = new URLSearchParams();
    
    if (params?.query) queryParams.append('query', params.query);
    if (params?.customerId) queryParams.append('customerId', params.customerId);
    if (params?.status) queryParams.append('status', params.status);
    if (params?.dateRange) {
      queryParams.append('startDate', params.dateRange.start.toISOString());
      queryParams.append('endDate', params.dateRange.end.toISOString());
    }
    if (params?.minAmount) queryParams.append('minAmount', params.minAmount.toString());
    if (params?.maxAmount) queryParams.append('maxAmount', params.maxAmount.toString());
    if (params?.isCustomOrder !== undefined) queryParams.append('isCustomOrder', params.isCustomOrder.toString());
    if (params?.paymentStatus) queryParams.append('paymentStatus', params.paymentStatus);
    if (params?.pagination?.page) queryParams.append('page', params.pagination.page.toString());
    if (params?.pagination?.limit) queryParams.append('limit', params.pagination.limit.toString());
    if (params?.sortBy) queryParams.append('sortBy', params.sortBy);
    if (params?.sortDirection) queryParams.append('sortDirection', params.sortDirection);

    const url = queryParams.toString() ? `${this.basePath}?${queryParams}` : this.basePath;
    return apiService.get<PaginatedResponse<Order>>(url);
  }

  async getOrder(id: string): Promise<Order> {
    return apiService.get<Order>(`${this.basePath}/${id}`);
  }

  async createOrder(orderData: CreateOrderRequest): Promise<Order> {
    return apiService.post<Order>(this.basePath, orderData);
  }

  async updateOrder(id: string, updates: UpdateOrderRequest): Promise<Order> {
    return apiService.put<Order>(`${this.basePath}/${id}`, updates);
  }

  async updateOrderStatus(id: string, statusUpdate: OrderStatusUpdateRequest): Promise<Order> {
    return apiService.patch<Order>(`${this.basePath}/${id}/status`, statusUpdate);
  }

  async deleteOrder(id: string): Promise<void> {
    return apiService.delete<void>(`${this.basePath}/${id}`);
  }

  async checkInventoryAvailability(check: OrderInventoryCheck): Promise<OrderInventoryCheckResult> {
    return apiService.post<OrderInventoryCheckResult>(`${this.basePath}/check-inventory`, check);
  }

  async getOrderStatusHistory(orderId: string): Promise<OrderStatusHistory[]> {
    return apiService.get<OrderStatusHistory[]>(`${this.basePath}/${orderId}/status-history`);
  }

  async duplicateOrder(orderId: string): Promise<Order> {
    return apiService.post<Order>(`${this.basePath}/${orderId}/duplicate`);
  }

  async getOrdersByCustomer(customerId: string): Promise<Order[]> {
    return apiService.get<Order[]>(`${this.basePath}/customer/${customerId}`);
  }

  async getOrdersForProduction(date?: Date): Promise<Order[]> {
    const queryParams = date ? `?date=${date.toISOString()}` : '';
    return apiService.get<Order[]>(`${this.basePath}/production${queryParams}`);
  }
}

export const orderService = new OrderService();