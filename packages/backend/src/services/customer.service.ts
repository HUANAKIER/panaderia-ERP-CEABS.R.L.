import { 
  Customer, 
  CreateCustomerRequest, 
  UpdateCustomerRequest, 
  CustomerSearchParams,
  CommunicationLog,
  AddCommunicationLogRequest,
  PaginatedResponse
} from '@bakery-crm-erp/shared';
import { CustomerModel } from '../models/customer.model';
import { createLogger } from '../utils/logger';
import database from '../utils/database';

const logger = createLogger('CustomerService');
const customerModel = new CustomerModel(database.pool);

/**
 * Service for customer management operations
 */
export class CustomerService {
  /**
   * Create a new customer
   * @param data Customer creation data
   * @returns Created customer
   */
  async createCustomer(data: CreateCustomerRequest): Promise<Customer> {
    try {
      logger.info('Creating new customer', { 
        email: data.personalInfo.email, 
        tenantId: data.tenantId 
      });
      
      // Check if customer with same email already exists
      const existingCustomer = await customerModel.findByEmail(
        data.personalInfo.email, 
        data.tenantId
      );
      
      if (existingCustomer) {
        logger.warn('Customer with this email already exists', { 
          email: data.personalInfo.email, 
          tenantId: data.tenantId 
        });
        throw new Error(`Customer with email ${data.personalInfo.email} already exists`);
      }
      
      return await customerModel.createCustomer(data);
    } catch (error) {
      logger.error('Failed to create customer', { 
        error, 
        email: data.personalInfo.email, 
        tenantId: data.tenantId 
      });
      throw error;
    }
  }
  
  /**
   * Update an existing customer
   * @param id Customer ID
   * @param data Updated customer data
   * @param tenantId Tenant ID
   * @returns Updated customer
   */
  async updateCustomer(
    id: string, 
    data: UpdateCustomerRequest, 
    tenantId: string
  ): Promise<Customer> {
    try {
      logger.info('Updating customer', { id, tenantId });
      
      return await customerModel.updateCustomer(id, data, tenantId);
    } catch (error) {
      logger.error('Failed to update customer', { error, id, tenantId });
      throw error;
    }
  }
  
  /**
   * Get a customer by ID
   * @param id Customer ID
   * @param tenantId Tenant ID
   * @returns Customer or null if not found
   */
  async getCustomer(id: string, tenantId: string): Promise<Customer | null> {
    try {
      logger.info('Getting customer by ID', { id, tenantId });
      
      return await customerModel.findById(id, tenantId);
    } catch (error) {
      logger.error('Failed to get customer', { error, id, tenantId });
      throw error;
    }
  }
  
  /**
   * Get a customer with their communication logs
   * @param id Customer ID
   * @param tenantId Tenant ID
   * @returns Customer with communication logs or null if not found
   */
  async getCustomerWithCommunicationLogs(
    id: string, 
    tenantId: string
  ): Promise<Customer | null> {
    try {
      logger.info('Getting customer with communication logs', { id, tenantId });
      
      return await customerModel.getCustomerWithCommunicationLogs(id, tenantId);
    } catch (error) {
      logger.error('Failed to get customer with communication logs', { 
        error, 
        id, 
        tenantId 
      });
      throw error;
    }
  }
  
  /**
   * Delete a customer
   * @param id Customer ID
   * @param tenantId Tenant ID
   * @returns True if deleted, false if not found
   */
  async deleteCustomer(id: string, tenantId: string): Promise<boolean> {
    try {
      logger.info('Deleting customer', { id, tenantId });
      
      return await customerModel.delete(id, tenantId);
    } catch (error) {
      logger.error('Failed to delete customer', { error, id, tenantId });
      throw error;
    }
  }
  
  /**
   * Search for customers with advanced filtering and pagination
   * @param params Search parameters
   * @param tenantId Tenant ID
   * @returns Paginated customer results
   */
  async searchCustomers(
    params: CustomerSearchParams,
    tenantId: string
  ): Promise<PaginatedResponse<Customer>> {
    try {
      logger.info('Searching customers', { params, tenantId });
      
      return await customerModel.searchCustomers(params, tenantId);
    } catch (error) {
      logger.error('Failed to search customers', { error, params, tenantId });
      throw error;
    }
  }
  
  /**
   * Add a communication log entry for a customer
   * @param data Communication log data
   * @param tenantId Tenant ID
   * @returns Created communication log
   */
  async addCommunicationLog(
    data: AddCommunicationLogRequest,
    tenantId: string
  ): Promise<CommunicationLog> {
    try {
      logger.info('Adding communication log', { 
        customerId: data.customerId, 
        type: data.type, 
        tenantId 
      });
      
      return await customerModel.addCommunicationLog(data, tenantId);
    } catch (error) {
      logger.error('Failed to add communication log', { 
        error, 
        customerId: data.customerId, 
        tenantId 
      });
      throw error;
    }
  }
  
  /**
   * Get communication logs for a customer
   * @param customerId Customer ID
   * @param options Pagination options
   * @param tenantId Tenant ID
   * @returns Array of communication logs
   */
  async getCommunicationLogs(
    customerId: string,
    options: { limit?: number; offset?: number } = {},
    tenantId: string
  ): Promise<CommunicationLog[]> {
    try {
      logger.info('Getting communication logs', { customerId, options, tenantId });
      
      return await customerModel.getCommunicationLogs(customerId, options, tenantId);
    } catch (error) {
      logger.error('Failed to get communication logs', { 
        error, 
        customerId, 
        tenantId 
      });
      throw error;
    }
  }
}

// Export singleton instance
export default new CustomerService();