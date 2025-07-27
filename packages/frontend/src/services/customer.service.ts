import { 
  Customer, 
  CreateCustomerRequest, 
  UpdateCustomerRequest, 
  CustomerSearchParams,
  AddCommunicationLogRequest,
  CommunicationLog
} from '@shared/types/customer';
import { PaginatedResponse } from '@shared/types/common';
import { apiService } from './api';

export class CustomerService {
  async getCustomers(params?: CustomerSearchParams): Promise<PaginatedResponse<Customer>> {
    const queryParams = new URLSearchParams();
    
    if (params?.query) queryParams.append('query', params.query);
    if (params?.name) queryParams.append('name', params.name);
    if (params?.email) queryParams.append('email', params.email);
    if (params?.phone) queryParams.append('phone', params.phone);
    if (params?.hasAllergies !== undefined) queryParams.append('hasAllergies', params.hasAllergies.toString());
    if (params?.preferredContactMethod) queryParams.append('preferredContactMethod', params.preferredContactMethod);
    if (params?.pagination?.page) queryParams.append('page', params.pagination.page.toString());
    if (params?.pagination?.limit) queryParams.append('limit', params.pagination.limit.toString());
    if (params?.sortBy) queryParams.append('sortBy', params.sortBy);
    if (params?.sortDirection) queryParams.append('sortDirection', params.sortDirection);

    const queryString = queryParams.toString();
    const url = queryString ? `/customers?${queryString}` : '/customers';
    
    return apiService.get<PaginatedResponse<Customer>>(url);
  }

  async getCustomer(id: string): Promise<Customer> {
    return apiService.get<Customer>(`/customers/${id}`);
  }

  async createCustomer(data: CreateCustomerRequest): Promise<Customer> {
    return apiService.post<Customer>('/customers', data);
  }

  async updateCustomer(id: string, data: UpdateCustomerRequest): Promise<Customer> {
    return apiService.put<Customer>(`/customers/${id}`, data);
  }

  async deleteCustomer(id: string): Promise<void> {
    return apiService.delete<void>(`/customers/${id}`);
  }

  async addCommunicationLog(data: AddCommunicationLogRequest): Promise<CommunicationLog> {
    return apiService.post<CommunicationLog>('/customers/communication-logs', data);
  }

  async getCommunicationLogs(customerId: string): Promise<CommunicationLog[]> {
    return apiService.get<CommunicationLog[]>(`/customers/${customerId}/communication-logs`);
  }
}

export const customerService = new CustomerService();