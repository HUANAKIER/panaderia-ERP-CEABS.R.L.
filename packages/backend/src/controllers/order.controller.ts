import { Request, Response } from 'express';
import { 
  CreateOrderRequest, 
  UpdateOrderRequest,
  OrderStatusUpdateRequest,
  UpdateOrderItemsRequest,
  OrderSearchParams,
  OrderInventoryCheck
} from '@bakery-crm-erp/shared';
import orderService from '../services/order.service';
import { createLogger } from '../utils/logger';

const logger = createLogger('OrderController');

/**
 * Controller for order management endpoints
 */
export class OrderController {
  /**
   * Create a new order
   * @route POST /api/orders
   */
  async createOrder(req: Request, res: Response): Promise<void> {
    try {
      const tenantId = req.user?.tenantId;
      
      if (!tenantId) {
        res.status(401).json({ message: 'Unauthorized' });
        return;
      }
      
      const data: CreateOrderRequest = {
        ...req.body,
        tenantId
      };
      
      const order = await orderService.createOrder(data);
      res.status(201).json(order);
    } catch (error: any) {
      logger.error('Error creating order', { error });
      res.status(400).json({ message: error.message });
    }
  }
  
  /**
   * Update an existing order
   * @route PUT /api/orders/:id
   */
  async updateOrder(req: Request, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const tenantId = req.user?.tenantId;
      
      if (!tenantId) {
        res.status(401).json({ message: 'Unauthorized' });
        return;
      }
      
      const data: UpdateOrderRequest = req.body;
      
      const order = await orderService.updateOrder(id, data, tenantId);
      res.json(order);
    } catch (error: any) {
      logger.error('Error updating order', { error, id: req.params.id });
      res.status(400).json({ message: error.message });
    }
  }
  
  /**
   * Update order status
   * @route PUT /api/orders/:id/status
   */
  async updateOrderStatus(req: Request, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const tenantId = req.user?.tenantId;
      const userId = req.user?.userId;
      
      if (!tenantId) {
        res.status(401).json({ message: 'Unauthorized' });
        return;
      }
      
      const data: OrderStatusUpdateRequest = req.body;
      
      const order = await orderService.updateOrderStatus(id, data, tenantId, userId);
      res.json(order);
    } catch (error: any) {
      logger.error('Error updating order status', { error, id: req.params.id });
      res.status(400).json({ message: error.message });
    }
  }
  
  /**
   * Update order items
   * @route PUT /api/orders/:id/items
   */
  async updateOrderItems(req: Request, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const tenantId = req.user?.tenantId;
      
      if (!tenantId) {
        res.status(401).json({ message: 'Unauthorized' });
        return;
      }
      
      const data: UpdateOrderItemsRequest = req.body;
      
      const order = await orderService.updateOrderItems(id, data, tenantId);
      res.json(order);
    } catch (error: any) {
      logger.error('Error updating order items', { error, id: req.params.id });
      res.status(400).json({ message: error.message });
    }
  }
  
  /**
   * Get an order by ID
   * @route GET /api/orders/:id
   */
  async getOrder(req: Request, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const tenantId = req.user?.tenantId;
      
      if (!tenantId) {
        res.status(401).json({ message: 'Unauthorized' });
        return;
      }
      
      const order = await orderService.getOrder(id, tenantId);
      
      if (!order) {
        res.status(404).json({ message: 'Order not found' });
        return;
      }
      
      res.json(order);
    } catch (error: any) {
      logger.error('Error getting order', { error, id: req.params.id });
      res.status(400).json({ message: error.message });
    }
  }
  
  /**
   * Delete an order
   * @route DELETE /api/orders/:id
   */
  async deleteOrder(req: Request, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const tenantId = req.user?.tenantId;
      
      if (!tenantId) {
        res.status(401).json({ message: 'Unauthorized' });
        return;
      }
      
      const deleted = await orderService.deleteOrder(id, tenantId);
      
      if (!deleted) {
        res.status(404).json({ message: 'Order not found' });
        return;
      }
      
      res.status(204).end();
    } catch (error: any) {
      logger.error('Error deleting order', { error, id: req.params.id });
      res.status(400).json({ message: error.message });
    }
  }
  
  /**
   * Get order status history
   * @route GET /api/orders/:id/history
   */
  async getOrderStatusHistory(req: Request, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const tenantId = req.user?.tenantId;
      
      if (!tenantId) {
        res.status(401).json({ message: 'Unauthorized' });
        return;
      }
      
      const history = await orderService.getOrderStatusHistory(id, tenantId);
      res.json(history);
    } catch (error: any) {
      logger.error('Error getting order status history', { error, id: req.params.id });
      res.status(400).json({ message: error.message });
    }
  }
  
  /**
   * Search for orders
   * @route GET /api/orders
   */
  async searchOrders(req: Request, res: Response): Promise<void> {
    try {
      const tenantId = req.user?.tenantId;
      
      if (!tenantId) {
        res.status(401).json({ message: 'Unauthorized' });
        return;
      }
      
      // Parse query parameters
      const params: OrderSearchParams = {
        query: req.query.query as string,
        customerId: req.query.customerId as string,
        status: req.query.status as any,
        minAmount: req.query.minAmount ? parseFloat(req.query.minAmount as string) : undefined,
        maxAmount: req.query.maxAmount ? parseFloat(req.query.maxAmount as string) : undefined,
        isCustomOrder: req.query.isCustomOrder === 'true' ? true : 
                      req.query.isCustomOrder === 'false' ? false : undefined,
        paymentStatus: req.query.paymentStatus as any,
        sortBy: req.query.sortBy as string,
        sortDirection: req.query.sortDirection as 'asc' | 'desc'
      };
      
      // Parse date range if provided
      if (req.query.startDate && req.query.endDate) {
        params.dateRange = {
          start: new Date(req.query.startDate as string),
          end: new Date(req.query.endDate as string)
        };
      }
      
      // Parse pagination
      if (req.query.page || req.query.limit) {
        params.pagination = {
          page: req.query.page ? parseInt(req.query.page as string, 10) : 1,
          limit: req.query.limit ? parseInt(req.query.limit as string, 10) : 20
        };
      }
      
      const results = await orderService.searchOrders(params, tenantId);
      res.json(results);
    } catch (error: any) {
      logger.error('Error searching orders', { error });
      res.status(400).json({ message: error.message });
    }
  }
  
  /**
   * Check inventory availability for an order
   * @route POST /api/orders/check-inventory
   */
  async checkInventoryAvailability(req: Request, res: Response): Promise<void> {
    try {
      const tenantId = req.user?.tenantId;
      
      if (!tenantId) {
        res.status(401).json({ message: 'Unauthorized' });
        return;
      }
      
      const data: OrderInventoryCheck = req.body;
      
      const result = await orderService.checkInventoryAvailability(data, tenantId);
      res.json(result);
    } catch (error: any) {
      logger.error('Error checking inventory availability', { error });
      res.status(400).json({ message: error.message });
    }
  }
}

// Export singleton instance
export default new OrderController();