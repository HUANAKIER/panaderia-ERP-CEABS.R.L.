import { 
  Order, 
  CreateOrderRequest, 
  UpdateOrderRequest,
  OrderStatus,
  OrderSearchParams,
  PaginatedResponse,
  OrderStatusHistory,
  OrderStatusUpdateRequest,
  UpdateOrderItemsRequest,
  OrderInventoryCheck,
  OrderInventoryCheckResult
} from '@bakery-crm-erp/shared';
import { OrderModel } from '../models/order.model';
import { CustomerModel } from '../models/customer.model';
import { NotificationService } from './notification.service';
import { EmailService } from './email.service';
import { createLogger } from '../utils/logger';
import database from '../utils/database';
import { SubscriptionService } from './subscription.service';
import inventoryService from './inventory.service';

const logger = createLogger('OrderService');
const orderModel = new OrderModel(database.pool);

/**
 * Service for order management operations
 */
export class OrderService {
  private notificationService: NotificationService;
  private customerModel: CustomerModel;

  constructor() {
    const emailService = EmailService.createFromEnv();
    this.notificationService = new NotificationService(database.pool, emailService);
    this.customerModel = new CustomerModel(database.pool);
  }
  /**
   * Create a new order
   * @param data Order creation data
   * @returns Created order
   */
  async createOrder(data: CreateOrderRequest): Promise<Order> {
    try {
      logger.info('Creating new order', { 
        customerId: data.customerId, 
        tenantId: data.tenantId,
        itemCount: data.items.length
      });
      
      // Check if tenant has access to order management feature
      const hasAccess = await subscriptionService.validateFeatureAccess(
        data.tenantId,
        'orders'
      );
      
      if (!hasAccess) {
        throw new Error('Subscription does not include order management feature');
      }
      
      // Check order quota
      const quotaCheck = await subscriptionService.checkQuota(
        data.tenantId,
        'orders'
      );
      
      if (!quotaCheck.allowed) {
        throw new Error(`Order limit reached: ${quotaCheck.currentUsage}/${quotaCheck.limit}`);
      }
      
      // Check inventory availability for recipe-based items
      const recipeItems = data.items
        .filter(item => item.recipeId && !item.isCustom)
        .map(item => ({
          recipeId: item.recipeId!,
          quantity: item.quantity
        }));
      
      if (recipeItems.length > 0) {
        const inventoryCheck: OrderInventoryCheck = {
          orderId: 'new-order', // Placeholder for new order
          items: recipeItems
        };
        
        const availabilityResult = await this.checkInventoryAvailability(
          inventoryCheck,
          data.tenantId
        );
        
        if (!availabilityResult.available) {
          throw new Error('Insufficient inventory for order');
        }
      }
      
      const createdOrder = await orderModel.createOrder(data);
      
      // Send order confirmation notification
      await this.sendOrderConfirmationNotification(createdOrder, data.tenantId);
      
      return createdOrder;
    } catch (error) {
      logger.error('Failed to create order', { 
        error, 
        customerId: data.customerId, 
        tenantId: data.tenantId 
      });
      throw error;
    }
  }
  
  /**
   * Update an existing order
   * @param id Order ID
   * @param data Updated order data
   * @param tenantId Tenant ID
   * @returns Updated order
   */
  async updateOrder(
    id: string, 
    data: UpdateOrderRequest, 
    tenantId: string
  ): Promise<Order> {
    try {
      logger.info('Updating order', { id, tenantId });
      
      // Check if tenant has access to order management feature
      const hasAccess = await subscriptionService.validateFeatureAccess(
        tenantId,
        'orders'
      );
      
      if (!hasAccess) {
        throw new Error('Subscription does not include order management feature');
      }
      
      return await orderModel.updateOrder(id, data, tenantId);
    } catch (error) {
      logger.error('Failed to update order', { error, id, tenantId });
      throw error;
    }
  }
  
  /**
   * Update order status
   * @param id Order ID
   * @param data Status update data
   * @param tenantId Tenant ID
   * @param userId User ID (optional)
   * @returns Updated order
   */
  async updateOrderStatus(
    id: string, 
    data: OrderStatusUpdateRequest, 
    tenantId: string,
    userId?: string
  ): Promise<Order> {
    try {
      logger.info('Updating order status', { 
        id, 
        tenantId, 
        status: data.status 
      });
      
      // Check if tenant has access to order management feature
      const hasAccess = await subscriptionService.validateFeatureAccess(
        tenantId,
        'orders'
      );
      
      if (!hasAccess) {
        throw new Error('Subscription does not include order management feature');
      }
      
      // Get current order
      const currentOrder = await this.getOrder(id, tenantId);
      
      if (!currentOrder) {
        throw new Error(`Order with ID ${id} not found`);
      }
      
      // Validate status transition
      this.validateStatusTransition(currentOrder.status, data.status);
      
      const updatedOrder = await orderModel.updateOrderStatus(id, data, tenantId, userId);
      
      // Send status update notification
      await this.sendOrderStatusUpdateNotification(updatedOrder, tenantId);
      
      return updatedOrder;
    } catch (error) {
      logger.error('Failed to update order status', { 
        error, 
        id, 
        tenantId, 
        status: data.status 
      });
      throw error;
    }
  }
  
  /**
   * Update order items
   * @param id Order ID
   * @param data Updated items data
   * @param tenantId Tenant ID
   * @returns Updated order
   */
  async updateOrderItems(
    id: string, 
    data: UpdateOrderItemsRequest, 
    tenantId: string
  ): Promise<Order> {
    try {
      logger.info('Updating order items', { 
        id, 
        tenantId, 
        itemCount: data.items.length 
      });
      
      // Check if tenant has access to order management feature
      const hasAccess = await subscriptionService.validateFeatureAccess(
        tenantId,
        'orders'
      );
      
      if (!hasAccess) {
        throw new Error('Subscription does not include order management feature');
      }
      
      // Get current order
      const currentOrder = await this.getOrder(id, tenantId);
      
      if (!currentOrder) {
        throw new Error(`Order with ID ${id} not found`);
      }
      
      // Only allow updating items if order is in PENDING status
      if (currentOrder.status !== OrderStatus.PENDING) {
        throw new Error(`Cannot update items for order in ${currentOrder.status} status`);
      }
      
      // Check inventory availability for recipe-based items
      const recipeItems = data.items
        .filter(item => item.recipeId && !item.isCustom)
        .map(item => ({
          recipeId: item.recipeId!,
          quantity: item.quantity
        }));
      
      if (recipeItems.length > 0) {
        const inventoryCheck: OrderInventoryCheck = {
          orderId: id,
          items: recipeItems
        };
        
        const availabilityResult = await this.checkInventoryAvailability(
          inventoryCheck,
          tenantId
        );
        
        if (!availabilityResult.available) {
          throw new Error('Insufficient inventory for order');
        }
      }
      
      return await orderModel.updateOrderItems(id, data, tenantId);
    } catch (error) {
      logger.error('Failed to update order items', { 
        error, 
        id, 
        tenantId 
      });
      throw error;
    }
  }
  
  /**
   * Get an order by ID
   * @param id Order ID
   * @param tenantId Tenant ID
   * @returns Order or null if not found
   */
  async getOrder(id: string, tenantId: string): Promise<Order | null> {
    try {
      logger.info('Getting order by ID', { id, tenantId });
      
      // Check if tenant has access to order management feature
      const hasAccess = await subscriptionService.validateFeatureAccess(
        tenantId,
        'orders'
      );
      
      if (!hasAccess) {
        throw new Error('Subscription does not include order management feature');
      }
      
      return await orderModel.getOrderWithItems(id, tenantId);
    } catch (error) {
      logger.error('Failed to get order', { error, id, tenantId });
      throw error;
    }
  }
  
  /**
   * Delete an order
   * @param id Order ID
   * @param tenantId Tenant ID
   * @returns True if deleted, false if not found
   */
  async deleteOrder(id: string, tenantId: string): Promise<boolean> {
    try {
      logger.info('Deleting order', { id, tenantId });
      
      // Check if tenant has access to order management feature
      const hasAccess = await subscriptionService.validateFeatureAccess(
        tenantId,
        'orders'
      );
      
      if (!hasAccess) {
        throw new Error('Subscription does not include order management feature');
      }
      
      // Get current order
      const currentOrder = await this.getOrder(id, tenantId);
      
      if (!currentOrder) {
        return false;
      }
      
      // Only allow deleting orders in PENDING status
      if (currentOrder.status !== OrderStatus.PENDING) {
        throw new Error(`Cannot delete order in ${currentOrder.status} status`);
      }
      
      return await orderModel.delete(id, tenantId);
    } catch (error) {
      logger.error('Failed to delete order', { error, id, tenantId });
      throw error;
    }
  }
  
  /**
   * Get order status history
   * @param orderId Order ID
   * @param tenantId Tenant ID
   * @returns Array of status history entries
   */
  async getOrderStatusHistory(
    orderId: string, 
    tenantId: string
  ): Promise<OrderStatusHistory[]> {
    try {
      logger.info('Getting order status history', { orderId, tenantId });
      
      // Check if tenant has access to order management feature
      const hasAccess = await subscriptionService.validateFeatureAccess(
        tenantId,
        'orders'
      );
      
      if (!hasAccess) {
        throw new Error('Subscription does not include order management feature');
      }
      
      return await orderModel.getOrderStatusHistory(orderId, tenantId);
    } catch (error) {
      logger.error('Failed to get order status history', { 
        error, 
        orderId, 
        tenantId 
      });
      throw error;
    }
  }
  
  /**
   * Search for orders with advanced filtering and pagination
   * @param params Search parameters
   * @param tenantId Tenant ID
   * @returns Paginated order results
   */
  async searchOrders(
    params: OrderSearchParams,
    tenantId: string
  ): Promise<PaginatedResponse<Order>> {
    try {
      logger.info('Searching orders', { params, tenantId });
      
      // Check if tenant has access to order management feature
      const hasAccess = await subscriptionService.validateFeatureAccess(
        tenantId,
        'orders'
      );
      
      if (!hasAccess) {
        throw new Error('Subscription does not include order management feature');
      }
      
      return await orderModel.searchOrders(params, tenantId);
    } catch (error) {
      logger.error('Failed to search orders', { error, params, tenantId });
      throw error;
    }
  }
  
  /**
   * Check inventory availability for an order
   * @param data Order inventory check data
   * @param tenantId Tenant ID
   * @returns Inventory check result
   */
  async checkInventoryAvailability(
    data: OrderInventoryCheck,
    tenantId: string
  ): Promise<OrderInventoryCheckResult> {
    try {
      logger.info('Checking inventory availability for order', { 
        orderId: data.orderId, 
        tenantId,
        itemCount: data.items.length
      });
      
      // Check if tenant has access to order management feature
      const hasAccess = await subscriptionService.validateFeatureAccess(
        tenantId,
        'orders'
      );
      
      if (!hasAccess) {
        throw new Error('Subscription does not include order management feature');
      }
      
      return await orderModel.checkInventoryAvailability(data, tenantId);
    } catch (error) {
      logger.error('Failed to check inventory availability for order', { 
        error, 
        orderId: data.orderId, 
        tenantId 
      });
      throw error;
    }
  }
  
  /**
   * Validate order status transition
   * @param currentStatus Current order status
   * @param newStatus New order status
   * @throws Error if transition is invalid
   */
  private validateStatusTransition(currentStatus: OrderStatus, newStatus: OrderStatus): void {
    // Define valid transitions
    const validTransitions: Record<OrderStatus, OrderStatus[]> = {
      [OrderStatus.PENDING]: [
        OrderStatus.CONFIRMED, 
        OrderStatus.CANCELLED
      ],
      [OrderStatus.CONFIRMED]: [
        OrderStatus.IN_PRODUCTION, 
        OrderStatus.CANCELLED
      ],
      [OrderStatus.IN_PRODUCTION]: [
        OrderStatus.READY, 
        OrderStatus.CANCELLED
      ],
      [OrderStatus.READY]: [
        OrderStatus.DELIVERED, 
        OrderStatus.CANCELLED
      ],
      [OrderStatus.DELIVERED]: [],
      [OrderStatus.CANCELLED]: []
    };
    
    // Check if transition is valid
    if (currentStatus === newStatus) {
      return; // No change, always valid
    }
    
    if (!validTransitions[currentStatus].includes(newStatus)) {
      throw new Error(
        `Invalid status transition from ${currentStatus} to ${newStatus}`
      );
    }
  }

  /**
   * Send order confirmation notification
   * @param order The created order
   * @param tenantId Tenant ID
   */
  private async sendOrderConfirmationNotification(
    order: Order,
    tenantId: string
  ): Promise<void> {
    try {
      // Get customer information
      const customer = await this.customerModel.findById(order.customerId, tenantId);
      
      if (!customer || !customer.email) {
        logger.warn('Cannot send order confirmation - customer email not found', {
          orderId: order.id,
          customerId: order.customerId,
          tenantId
        });
        return;
      }

      // Format order items for email
      const orderItems = order.items.map(item => ({
        name: item.name,
        quantity: item.quantity,
        price: `$${item.unitPrice.toFixed(2)}`
      }));

      // Format delivery date
      const deliveryDate = order.deliveryDate 
        ? new Date(order.deliveryDate).toLocaleDateString()
        : 'TBD';

      await this.notificationService.sendOrderConfirmation(
        customer.email,
        {
          customerName: `${customer.firstName} ${customer.lastName}`,
          orderNumber: order.orderNumber,
          orderItems,
          orderTotal: `$${order.totalAmount.toFixed(2)}`,
          deliveryDate,
          deliveryAddress: order.deliveryAddress || 'Pickup',
          businessName: 'Sweet Bakery' // This should come from tenant settings
        },
        tenantId
      );

      logger.info('Order confirmation notification sent', {
        orderId: order.id,
        customerEmail: customer.email,
        tenantId
      });
    } catch (error) {
      logger.error('Failed to send order confirmation notification', {
        error,
        orderId: order.id,
        tenantId
      });
      // Don't throw error here to avoid breaking the order creation
    }
  }

  /**
   * Send order status update notification
   * @param order The updated order
   * @param tenantId Tenant ID
   */
  private async sendOrderStatusUpdateNotification(
    order: Order,
    tenantId: string
  ): Promise<void> {
    try {
      // Get customer information
      const customer = await this.customerModel.findById(order.customerId, tenantId);
      
      if (!customer || !customer.email) {
        logger.warn('Cannot send order status update - customer email not found', {
          orderId: order.id,
          customerId: order.customerId,
          tenantId
        });
        return;
      }

      // Generate status message based on order status
      const statusMessages: Record<OrderStatus, string> = {
        [OrderStatus.PENDING]: 'Your order is pending confirmation.',
        [OrderStatus.CONFIRMED]: 'Your order has been confirmed and will be prepared soon.',
        [OrderStatus.IN_PRODUCTION]: 'Your order is currently being prepared.',
        [OrderStatus.READY]: 'Your order is ready for pickup/delivery!',
        [OrderStatus.DELIVERED]: 'Your order has been delivered. Thank you for your business!',
        [OrderStatus.CANCELLED]: 'Your order has been cancelled. Please contact us if you have any questions.'
      };

      await this.notificationService.sendOrderStatusUpdate(
        customer.email,
        {
          customerName: `${customer.firstName} ${customer.lastName}`,
          orderNumber: order.orderNumber,
          orderStatus: order.status.replace('_', ' ').toUpperCase(),
          statusMessage: statusMessages[order.status],
          businessName: 'Sweet Bakery' // This should come from tenant settings
        },
        tenantId
      );

      logger.info('Order status update notification sent', {
        orderId: order.id,
        status: order.status,
        customerEmail: customer.email,
        tenantId
      });
    } catch (error) {
      logger.error('Failed to send order status update notification', {
        error,
        orderId: order.id,
        tenantId
      });
      // Don't throw error here to avoid breaking the order status update
    }
  }

  /**
   * Get orders by date range
   * @param startDate Start date
   * @param endDate End date
   * @param tenantId Tenant ID
   * @returns Array of orders within the date range
   */
  async getOrdersByDateRange(
    startDate: Date,
    endDate: Date,
    tenantId: string
  ): Promise<Order[]> {
    try {
      logger.info('Getting orders by date range', { 
        startDate: startDate.toISOString(),
        endDate: endDate.toISOString(),
        tenantId 
      });
      
      // Check if tenant has access to order management feature
      const hasAccess = await subscriptionService.validateFeatureAccess(
        tenantId,
        'orders'
      );
      
      if (!hasAccess) {
        throw new Error('Subscription does not include order management feature');
      }
      
      return await orderModel.getOrdersByDateRange(startDate, endDate, tenantId);
    } catch (error) {
      logger.error('Failed to get orders by date range', { 
        error, 
        startDate: startDate.toISOString(),
        endDate: endDate.toISOString(),
        tenantId 
      });
      throw error;
    }
  }
}

// Export singleton instance
export default new OrderService();