import { Request, Response } from 'express';
import { 
  Customer, 
  CreateCustomerRequest, 
  UpdateCustomerRequest, 
  CustomerSearchParams,
  AddCommunicationLogRequest
} from '@bakery-crm-erp/shared';
import customerService from '../services/customer.service';
import { createLogger } from '../utils/logger';

const logger = createLogger('CustomerController');

/**
 * Controller for customer management endpoints
 */
export class CustomerController {
  /**
   * Create a new customer
   * @route POST /api/customers
   */
  async createCustomer(req: Request, res: Response): Promise<void> {
    try {
      const tenantId = req.user?.tenantId;
      
      if (!tenantId) {
        res.status(401).json({ 
          error: 'Unauthorized: Missing tenant context' 
        });
        return;
      }
      
      const data: CreateCustomerRequest = {
        ...req.body,
        tenantId
      };
      
      const customer = await customerService.createCustomer(data);
      
      res.status(201).json(customer);
    } catch (error) {
      logger.error('Error creating customer', { error });
      
      if (error instanceof Error && error.message.includes('already exists')) {
        res.status(409).json({ 
          error: error.message 
        });
        return;
      }
      
      res.status(500).json({ 
        error: 'Failed to create customer' 
      });
    }
  }
  
  /**
   * Update an existing customer
   * @route PUT /api/customers/:id
   */
  async updateCustomer(req: Request, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const tenantId = req.user?.tenantId;
      
      if (!tenantId) {
        res.status(401).json({ 
          error: 'Unauthorized: Missing tenant context' 
        });
        return;
      }
      
      const data: UpdateCustomerRequest = req.body;
      
      const customer = await customerService.updateCustomer(id, data, tenantId);
      
      res.status(200).json(customer);
    } catch (error) {
      logger.error('Error updating customer', { error, id: req.params.id });
      
      if (error instanceof Error && error.message.includes('not found')) {
        res.status(404).json({ 
          error: error.message 
        });
        return;
      }
      
      res.status(500).json({ 
        error: 'Failed to update customer' 
      });
    }
  }
  
  /**
   * Get a customer by ID
   * @route GET /api/customers/:id
   */
  async getCustomer(req: Request, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const tenantId = req.user?.tenantId;
      
      if (!tenantId) {
        res.status(401).json({ 
          error: 'Unauthorized: Missing tenant context' 
        });
        return;
      }
      
      // Check if we should include communication logs
      const includeLogs = req.query.includeLogs === 'true';
      
      let customer: Customer | null;
      
      if (includeLogs) {
        customer = await customerService.getCustomerWithCommunicationLogs(id, tenantId);
      } else {
        customer = await customerService.getCustomer(id, tenantId);
      }
      
      if (!customer) {
        res.status(404).json({ 
          error: `Customer with ID ${id} not found` 
        });
        return;
      }
      
      res.status(200).json(customer);
    } catch (error) {
      logger.error('Error getting customer', { error, id: req.params.id });
      
      res.status(500).json({ 
        error: 'Failed to get customer' 
      });
    }
  }
  
  /**
   * Delete a customer
   * @route DELETE /api/customers/:id
   */
  async deleteCustomer(req: Request, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const tenantId = req.user?.tenantId;
      
      if (!tenantId) {
        res.status(401).json({ 
          error: 'Unauthorized: Missing tenant context' 
        });
        return;
      }
      
      const deleted = await customerService.deleteCustomer(id, tenantId);
      
      if (!deleted) {
        res.status(404).json({ 
          error: `Customer with ID ${id} not found` 
        });
        return;
      }
      
      res.status(204).end();
    } catch (error) {
      logger.error('Error deleting customer', { error, id: req.params.id });
      
      res.status(500).json({ 
        error: 'Failed to delete customer' 
      });
    }
  }
  
  /**
   * Search for customers
   * @route GET /api/customers
   */
  async searchCustomers(req: Request, res: Response): Promise<void> {
    try {
      const tenantId = req.user?.tenantId;
      
      if (!tenantId) {
        res.status(401).json({ 
          error: 'Unauthorized: Missing tenant context' 
        });
        return;
      }
      
      // Parse search parameters from query
      const params: CustomerSearchParams = {
        query: req.query.query as string || '',
        name: req.query.name as string,
        email: req.query.email as string,
        phone: req.query.phone as string,
        hasAllergies: req.query.hasAllergies === 'true',
        preferredContactMethod: req.query.preferredContactMethod as string,
        pagination: {
          page: parseInt(req.query.page as string || '1', 10),
          limit: parseInt(req.query.limit as string || '20', 10)
        },
        sortBy: req.query.sortBy as string || 'created_at',
        sortDirection: (req.query.sortDirection as 'asc' | 'desc') || 'desc'
      };
      
      const result = await customerService.searchCustomers(params, tenantId);
      
      res.status(200).json(result);
    } catch (error) {
      logger.error('Error searching customers', { error });
      
      res.status(500).json({ 
        error: 'Failed to search customers' 
      });
    }
  }
  
  /**
   * Add a communication log for a customer
   * @route POST /api/customers/:id/communication-logs
   */
  async addCommunicationLog(req: Request, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const tenantId = req.user?.tenantId;
      const userId = req.user?.userId;
      
      if (!tenantId) {
        res.status(401).json({ 
          error: 'Unauthorized: Missing tenant context' 
        });
        return;
      }
      
      const data: AddCommunicationLogRequest = {
        ...req.body,
        customerId: id,
        userId
      };
      
      const log = await customerService.addCommunicationLog(data, tenantId);
      
      res.status(201).json(log);
    } catch (error) {
      logger.error('Error adding communication log', { 
        error, 
        customerId: req.params.id 
      });
      
      if (error instanceof Error && error.message.includes('not found')) {
        res.status(404).json({ 
          error: error.message 
        });
        return;
      }
      
      res.status(500).json({ 
        error: 'Failed to add communication log' 
      });
    }
  }
  
  /**
   * Get communication logs for a customer
   * @route GET /api/customers/:id/communication-logs
   */
  async getCommunicationLogs(req: Request, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const tenantId = req.user?.tenantId;
      
      if (!tenantId) {
        res.status(401).json({ 
          error: 'Unauthorized: Missing tenant context' 
        });
        return;
      }
      
      const limit = parseInt(req.query.limit as string || '100', 10);
      const offset = parseInt(req.query.offset as string || '0', 10);
      
      const logs = await customerService.getCommunicationLogs(
        id, 
        { limit, offset }, 
        tenantId
      );
      
      res.status(200).json(logs);
    } catch (error) {
      logger.error('Error getting communication logs', { 
        error, 
        customerId: req.params.id 
      });
      
      if (error instanceof Error && error.message.includes('not found')) {
        res.status(404).json({ 
          error: error.message 
        });
        return;
      }
      
      res.status(500).json({ 
        error: 'Failed to get communication logs' 
      });
    }
  }
}

// Export singleton instance
export default new CustomerController();