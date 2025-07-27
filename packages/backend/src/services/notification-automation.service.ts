import { Pool } from 'pg';
import { createLogger } from '../utils/logger';
import { NotificationService } from './notification.service';
import { InventoryService } from './inventory.service';
import { OrderService } from './order.service';
import { UserModel } from '../models/user.model';
import {
  NotificationType,
  Order,
  OrderStatus,
  InventoryItem,
  User
} from '@bakery-crm-erp/shared';

const logger = createLogger('NotificationAutomationService');

export class NotificationAutomationService {
  private notificationService: NotificationService;
  private inventoryService: InventoryService;
  private orderService: OrderService;
  private userModel: UserModel;

  constructor(
    pool: Pool,
    notificationService: NotificationService,
    inventoryService: InventoryService,
    orderService: OrderService
  ) {
    this.notificationService = notificationService;
    this.inventoryService = inventoryService;
    this.orderService = orderService;
    this.userModel = new UserModel(pool);
  }

  /**
   * Check for low stock items and send alerts
   */
  async checkAndSendLowStockAlerts(tenantId: string): Promise<void> {
    try {
      logger.info('Checking for low stock items', { tenantId });

      // Get low stock items
      const lowStockItems = await this.inventoryService.getLowStockItems(tenantId);

      if (lowStockItems.length === 0) {
        logger.info('No low stock items found', { tenantId });
        return;
      }

      // Get users who should receive low stock alerts (managers and owners)
      const users = await this.userModel.findAll(
        {
          filters: {
            role: ['owner', 'manager']
          }
        },
        tenantId
      );

      // Send alerts to each user
      for (const item of lowStockItems) {
        for (const user of users) {
          try {
            await this.notificationService.sendLowStockAlert(
              user.email,
              {
                inventoryItem: item.name,
                currentStock: item.currentStock,
                minimumThreshold: item.minimumThreshold
              },
              tenantId,
              user.id
            );

            logger.info('Low stock alert sent', {
              tenantId,
              userId: user.id,
              itemName: item.name,
              currentStock: item.currentStock
            });
          } catch (error) {
            logger.error('Failed to send low stock alert', {
              error,
              tenantId,
              userId: user.id,
              itemName: item.name
            });
          }
        }
      }

      logger.info(`Processed ${lowStockItems.length} low stock items for ${users.length} users`, {
        tenantId
      });
    } catch (error) {
      logger.error('Failed to check and send low stock alerts', { error, tenantId });
      throw error;
    }
  }

  /**
   * Send order status update notifications
   */
  async sendOrderStatusUpdate(
    orderId: string,
    newStatus: OrderStatus,
    tenantId: string,
    userId?: string
  ): Promise<void> {
    try {
      const order = await this.orderService.getOrder(orderId, tenantId);
      
      if (!order) {
        throw new Error(`Order with ID ${orderId} not found`);
      }

      const customer = (order as any).customer;
      if (!customer?.email) {
        logger.warn('Order customer has no email address', { orderId, tenantId });
        return;
      }

      // Get status message based on order status
      const statusMessage = this.getStatusMessage(newStatus);

      await this.notificationService.sendOrderStatusUpdate(
        customer.email,
        {
          customerName: customer.name,
          orderNumber: (order as any).orderNumber || orderId,
          orderStatus: newStatus,
          statusMessage,
          businessName: 'Your Bakery' // This should come from tenant settings
        },
        tenantId,
        userId
      );

      logger.info('Order status update notification sent', {
        orderId,
        newStatus,
        customerEmail: customer.email,
        tenantId
      });
    } catch (error) {
      logger.error('Failed to send order status update notification', {
        error,
        orderId,
        newStatus,
        tenantId
      });
      throw error;
    }
  }

  /**
   * Send automated order confirmation
   */
  async sendOrderConfirmationAutomated(
    orderId: string,
    tenantId: string,
    userId?: string
  ): Promise<void> {
    try {
      const order = await this.orderService.getOrder(orderId, tenantId);
      
      if (!order) {
        throw new Error(`Order with ID ${orderId} not found`);
      }

      const customer = (order as any).customer;
      if (!customer?.email) {
        logger.warn('Order customer has no email address', { orderId, tenantId });
        return;
      }

      // Format order items for email
      const orderItems = order.items.map((item: any) => ({
        name: item.productName || item.customProductName || item.name || 'Custom Item',
        quantity: item.quantity,
        price: `${item.unitPrice.toFixed(2)}`
      }));

      await this.notificationService.sendOrderConfirmation(
        customer.email,
        {
          customerName: customer.name,
          orderNumber: (order as any).orderNumber || orderId,
          orderItems,
          orderTotal: `${order.totalAmount.toFixed(2)}`,
          deliveryDate: order.deliveryDate.toLocaleDateString(),
          deliveryAddress: (order as any).deliveryAddress || 'Pickup',
          businessName: 'Your Bakery' // This should come from tenant settings
        },
        tenantId,
        userId
      );

      logger.info('Order confirmation notification sent', {
        orderId,
        customerEmail: customer.email,
        tenantId
      });
    } catch (error) {
      logger.error('Failed to send order confirmation notification', {
        error,
        orderId,
        tenantId
      });
      throw error;
    }
  }

  /**
   * Send delivery reminders for orders due tomorrow
   */
  async sendDeliveryReminders(tenantId: string): Promise<void> {
    try {
      logger.info('Checking for orders due for delivery tomorrow', { tenantId });

      const tomorrow = new Date();
      tomorrow.setDate(tomorrow.getDate() + 1);
      tomorrow.setHours(0, 0, 0, 0);

      const endOfTomorrow = new Date(tomorrow);
      endOfTomorrow.setHours(23, 59, 59, 999);

      // Get orders due for delivery tomorrow
      const orders = await this.orderService.getOrdersByDateRange?.(
        tomorrow,
        endOfTomorrow,
        tenantId
      ) || [];

      const confirmedOrders = orders.filter((order: any) => 
        order.status === OrderStatus.CONFIRMED || 
        order.status === OrderStatus.IN_PRODUCTION ||
        order.status === OrderStatus.READY
      );

      if (confirmedOrders.length === 0) {
        logger.info('No orders due for delivery tomorrow', { tenantId });
        return;
      }

      // Send reminders to customers
      for (const order of confirmedOrders) {
        try {
          const customer = (order as any).customer;
          if (!customer?.email) {
            continue;
          }

          await this.notificationService.sendNotification(
            NotificationType.DELIVERY_REMINDER,
            customer.email,
            {
              customerName: customer.name,
              orderNumber: (order as any).orderNumber || order.id,
              deliveryDate: order.deliveryDate.toLocaleDateString(),
              deliveryAddress: (order as any).deliveryAddress || 'Pickup',
              businessName: 'Your Bakery'
            },
            tenantId
          );

          logger.info('Delivery reminder sent', {
            orderId: order.id,
            customerEmail: customer.email,
            deliveryDate: order.deliveryDate,
            tenantId
          });
        } catch (error) {
          logger.error('Failed to send delivery reminder', {
            error,
            orderId: order.id,
            tenantId
          });
        }
      }

      logger.info(`Sent delivery reminders for ${confirmedOrders.length} orders`, { tenantId });
    } catch (error) {
      logger.error('Failed to send delivery reminders', { error, tenantId });
      throw error;
    }
  }

  /**
   * Send production reminders for orders due for production
   */
  async sendProductionReminders(tenantId: string): Promise<void> {
    try {
      logger.info('Checking for orders due for production', { tenantId });

      // Get users who should receive production reminders (managers and owners)
      const users = await this.userModel.findAll(
        {
          filters: {
            role: ['owner', 'manager']
          }
        },
        tenantId
      );

      if (users.length === 0) {
        logger.warn('No managers or owners found to send production reminders', { tenantId });
        return;
      }

      const tomorrow = new Date();
      tomorrow.setDate(tomorrow.getDate() + 1);
      tomorrow.setHours(0, 0, 0, 0);

      const endOfTomorrow = new Date(tomorrow);
      endOfTomorrow.setHours(23, 59, 59, 999);

      // Get orders that need production for tomorrow's delivery
      const orders = await this.orderService.getOrdersByDateRange?.(
        tomorrow,
        endOfTomorrow,
        tenantId
      ) || [];

      const ordersNeedingProduction = orders.filter((order: any) => 
        order.status === OrderStatus.CONFIRMED
      );

      if (ordersNeedingProduction.length === 0) {
        logger.info('No orders need production for tomorrow', { tenantId });
        return;
      }

      // Send production reminders to managers/owners
      for (const user of users) {
        try {
          await this.notificationService.sendNotification(
            NotificationType.PRODUCTION_REMINDER,
            user.email,
            {
              orderCount: ordersNeedingProduction.length,
              productionDate: tomorrow.toLocaleDateString(),
              orders: ordersNeedingProduction.map((order: any) => ({
                orderNumber: order.orderNumber || order.id,
                customerName: order.customer?.name || 'Unknown',
                deliveryDate: order.deliveryDate.toLocaleDateString()
              }))
            },
            tenantId,
            user.id
          );

          logger.info('Production reminder sent', {
            userId: user.id,
            userEmail: user.email,
            orderCount: ordersNeedingProduction.length,
            tenantId
          });
        } catch (error) {
          logger.error('Failed to send production reminder', {
            error,
            userId: user.id,
            tenantId
          });
        }
      }

      logger.info(`Sent production reminders to ${users.length} users for ${ordersNeedingProduction.length} orders`, {
        tenantId
      });
    } catch (error) {
      logger.error('Failed to send production reminders', { error, tenantId });
      throw error;
    }
  }

  /**
   * Process all automated notifications for a tenant
   */
  async processAutomatedNotifications(tenantId: string): Promise<void> {
    try {
      logger.info('Processing automated notifications', { tenantId });

      // Run all automated notification checks
      await Promise.allSettled([
        this.checkAndSendLowStockAlerts(tenantId),
        this.sendDeliveryReminders(tenantId),
        this.sendProductionReminders(tenantId)
      ]);

      logger.info('Completed automated notifications processing', { tenantId });
    } catch (error) {
      logger.error('Failed to process automated notifications', { error, tenantId });
      throw error;
    }
  }

  /**
   * Get status message for order status
   */
  private getStatusMessage(status: OrderStatus): string {
    switch (status) {
      case OrderStatus.CONFIRMED:
        return 'Your order has been confirmed and is being prepared for production.';
      case OrderStatus.IN_PRODUCTION:
        return 'Your order is currently being prepared in our kitchen.';
      case OrderStatus.READY:
        return 'Your order is ready for pickup or delivery!';
      case OrderStatus.DELIVERED:
        return 'Your order has been successfully delivered. Thank you for your business!';
      case OrderStatus.CANCELLED:
        return 'Your order has been cancelled. If you have any questions, please contact us.';
      default:
        return 'Your order status has been updated.';
    }
  }
}