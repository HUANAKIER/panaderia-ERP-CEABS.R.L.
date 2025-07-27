import {
  InventoryItem,
  CreateInventoryItemRequest,
  UpdateInventoryItemRequest,
  UpdateStockRequest,
  InventorySearchParams,
  LowStockAlert,
  ShoppingList,
  InventoryCheckRequest,
  InventoryAvailabilityResult,
  StockMovement
} from '@shared/types/inventory';
import { PaginatedResponse } from '@shared/types/common';
import { apiService } from './api';

export class InventoryService {
  async getInventoryItems(params?: InventorySearchParams): Promise<PaginatedResponse<InventoryItem>> {
    const queryParams = new URLSearchParams();
    
    if (params?.query) queryParams.append('query', params.query);
    if (params?.name) queryParams.append('name', params.name);
    if (params?.category) queryParams.append('category', params.category);
    if (params?.tags) params.tags.forEach(tag => queryParams.append('tags', tag));
    if (params?.lowStock !== undefined) queryParams.append('lowStock', params.lowStock.toString());
    if (params?.supplier) queryParams.append('supplier', params.supplier);
    if (params?.pagination?.page) queryParams.append('page', params.pagination.page.toString());
    if (params?.pagination?.limit) queryParams.append('limit', params.pagination.limit.toString());
    if (params?.sortBy) queryParams.append('sortBy', params.sortBy);
    if (params?.sortDirection) queryParams.append('sortDirection', params.sortDirection);

    const queryString = queryParams.toString();
    const url = queryString ? `/inventory?${queryString}` : '/inventory';
    
    return apiService.get<PaginatedResponse<InventoryItem>>(url);
  }

  async getInventoryItem(id: string): Promise<InventoryItem> {
    return apiService.get<InventoryItem>(`/inventory/${id}`);
  }

  async createInventoryItem(data: CreateInventoryItemRequest): Promise<InventoryItem> {
    return apiService.post<InventoryItem>('/inventory', data);
  }

  async updateInventoryItem(id: string, data: UpdateInventoryItemRequest): Promise<InventoryItem> {
    return apiService.put<InventoryItem>(`/inventory/${id}`, data);
  }

  async updateStock(id: string, data: UpdateStockRequest): Promise<InventoryItem> {
    return apiService.patch<InventoryItem>(`/inventory/${id}/stock`, data);
  }

  async deleteInventoryItem(id: string): Promise<void> {
    return apiService.delete<void>(`/inventory/${id}`);
  }

  async getLowStockAlerts(): Promise<LowStockAlert[]> {
    return apiService.get<LowStockAlert[]>('/inventory/alerts/low-stock');
  }

  async getShoppingList(): Promise<ShoppingList> {
    return apiService.get<ShoppingList>('/inventory/shopping-list');
  }

  async checkAvailability(data: InventoryCheckRequest): Promise<InventoryAvailabilityResult> {
    return apiService.post<InventoryAvailabilityResult>('/inventory/check-availability', data);
  }

  async getStockMovements(itemId: string): Promise<StockMovement[]> {
    return apiService.get<StockMovement[]>(`/inventory/${itemId}/movements`);
  }

  async getCategories(): Promise<string[]> {
    return apiService.get<string[]>('/inventory/categories');
  }
}

export const inventoryService = new InventoryService();