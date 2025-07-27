import { Pool } from 'pg';
import { createLogger } from '../utils/logger';
import { EmailService } from './email.service';
import { 
  NotificationModel, 
  NotificationTemplateModel, 
  NotificationPreferencesModel 
} from '../models/notification.model';
import {
  Notification,
  NotificationTemplate,
  NotificationPreferences,
  NotificationType,
  NotificationChannel,
  NotificationStatus,
  CreateNotificationRequest,
  CreateNotificationTemplateRequest,
  UpdateNotificationTemplateRequest,
  UpdateNotificationPreferencesRequest,
  EmailTemplateContext
} from '@bakery-crm-erp/shared';

const logger = createLogger('NotificationService');

export class NotificationService {
  private notificationModel: NotificationModel;
  private templateModel: NotificationTemplateModel;
  private preferencesModel: NotificationPreferencesModel;
  private emailService: EmailService;

  constructor(pool: Pool, emailService: EmailService) {
    this.notificationModel = new NotificationModel(pool);
    this.templateModel = new NotificationTemplateModel(pool);
    this.preferencesModel = new NotificationPreferencesModel(pool);
    this.emailService = emailService;
  }

  /**
   * Send a notification using a template
   */
  async sendNotification(
    type: NotificationType,
    recipient: string,
    templateData: EmailTemplateContext,
    tenantId: string,
    userId?: string,
    scheduledAt?: Date
  ): Promise<Notification> {
    try {
      // Get the template for this notification type
      const template = await this.templateModel.getTemplateByType(type, tenantId);
      
      if (!template) {
        throw new Error(`No template found for notification type: ${type}`);
      }

      // Check user preferences if userId is provided
      if (userId) {
        const preferences = await this.preferencesModel.getPreferencesByUserId(userId, tenantId);
        
        if (preferences && !this.shouldSendNotification(type, preferences)) {
          logger.info('Notification skipped due to user preferences', {
            type,
            userId,
            tenantId
          });
          
          // Still create the notification record but mark it as cancelled
          const notification = await this.notificationModel.createNotification(
            {
              type,
              channel: NotificationChannel.EMAIL,
              recipient,
              scheduledAt,
              metadata: { skipped: true, reason: 'user_preferences' }
            },
            tenantId,
            userId
          );

          await this.notificationModel.updateNotificationStatus(
            notification.id,
            NotificationStatus.CANCELLED,
            tenantId,
            'User preferences disabled this notification type'
          );

          return notification;
        }
      }

      // Render the template
      const subject = this.emailService.renderTemplate(template.subject, templateData);
      const htmlContent = this.emailService.renderTemplate(template.htmlContent, templateData);
      const textContent = this.emailService.renderTemplate(template.textContent, templateData);

      // Create notification record
      const notification = await this.notificationModel.createNotification(
        {
          type,
          channel: NotificationChannel.EMAIL,
          recipient,
          scheduledAt,
          metadata: { templateId: template.id, templateData }
        },
        tenantId,
        userId
      );

      // Update with rendered content
      const updatedNotification = await this.notificationModel.update(
        notification.id,
        {
          subject,
          content: htmlContent
        },
        tenantId
      );

      // Send immediately if not scheduled
      if (!scheduledAt || scheduledAt <= new Date()) {
        await this.processNotification(updatedNotification, textContent);
      }

      return updatedNotification;
    } catch (error) {
      logger.error('Failed to send notification', {
        error,
        type,
        recipient,
        tenantId
      });
      throw error;
    }
  }

  /**
   * Process a notification (actually send it)
   */
  async processNotification(notification: Notification, textContent?: string): Promise<void> {
    try {
      if (notification.channel === NotificationChannel.EMAIL) {
        await this.emailService.sendEmail({
          to: notification.recipient,
          subject: notification.subject,
          html: notification.content,
          text: textContent || notification.content
        });

        await this.notificationModel.updateNotificationStatus(
          notification.id,
          NotificationStatus.SENT,
          notification.tenantId
        );

        logger.info('Notification sent successfully', {
          id: notification.id,
          type: notification.type,
          recipient: notification.recipient
        });
      } else {
        throw new Error(`Unsupported notification channel: ${notification.channel}`);
      }
    } catch (error) {
      await this.notificationModel.updateNotificationStatus(
        notification.id,
        NotificationStatus.FAILED,
        notification.tenantId,
        error instanceof Error ? error.message : 'Unknown error'
      );

      await this.notificationModel.incrementRetryCount(notification.id, notification.tenantId);

      logger.error('Failed to process notification', {
        error,
        notificationId: notification.id,
        type: notification.type
      });

      throw error;
    }
  }

  /**
   * Process pending notifications
   */
  async processPendingNotifications(tenantId: string): Promise<void> {
    try {
      const pendingNotifications = await this.notificationModel.getPendingNotifications(tenantId);

      logger.info(`Processing ${pendingNotifications.length} pending notifications`, { tenantId });

      for (const notification of pendingNotifications) {
        try {
          // Get template for text content if needed
          let textContent = notification.content;
          
          if (notification.metadata?.templateId) {
            const template = await this.templateModel.findById(
              notification.metadata.templateId,
              tenantId
            );
            
            if (template && notification.metadata?.templateData) {
              textContent = this.emailService.renderTemplate(
                template.textContent,
                notification.metadata.templateData
              );
            }
          }

          await this.processNotification(notification, textContent);
        } catch (error) {
          logger.error('Failed to process individual notification', {
            error,
            notificationId: notification.id
          });
          // Continue processing other notifications
        }
      }
    } catch (error) {
      logger.error('Failed to process pending notifications', { error, tenantId });
      throw error;
    }
  }

  /**
   * Retry failed notifications
   */
  async retryFailedNotifications(tenantId: string): Promise<void> {
    try {
      const failedNotifications = await this.notificationModel.getFailedNotificationsForRetry(tenantId);

      logger.info(`Retrying ${failedNotifications.length} failed notifications`, { tenantId });

      for (const notification of failedNotifications) {
        try {
          // Reset status to pending for retry
          await this.notificationModel.updateNotificationStatus(
            notification.id,
            NotificationStatus.PENDING,
            tenantId
          );

          await this.processNotification(notification);
        } catch (error) {
          logger.error('Failed to retry notification', {
            error,
            notificationId: notification.id
          });
          // Continue processing other notifications
        }
      }
    } catch (error) {
      logger.error('Failed to retry failed notifications', { error, tenantId });
      throw error;
    }
  }

  /**
   * Send order confirmation notification
   */
  async sendOrderConfirmation(
    customerEmail: string,
    orderData: {
      customerName: string;
      orderNumber: string;
      orderItems: Array<{ name: string; quantity: number; price: string }>;
      orderTotal: string;
      deliveryDate: string;
      deliveryAddress: string;
      businessName: string;
    },
    tenantId: string,
    userId?: string
  ): Promise<Notification> {
    return this.sendNotification(
      NotificationType.ORDER_CONFIRMATION,
      customerEmail,
      orderData,
      tenantId,
      userId
    );
  }

  /**
   * Send order status update notification
   */
  async sendOrderStatusUpdate(
    customerEmail: string,
    orderData: {
      customerName: string;
      orderNumber: string;
      orderStatus: string;
      statusMessage: string;
      businessName: string;
    },
    tenantId: string,
    userId?: string
  ): Promise<Notification> {
    return this.sendNotification(
      NotificationType.ORDER_STATUS_UPDATE,
      customerEmail,
      orderData,
      tenantId,
      userId
    );
  }

  /**
   * Send low stock alert notification
   */
  async sendLowStockAlert(
    recipientEmail: string,
    inventoryData: {
      inventoryItem: string;
      currentStock: number;
      minimumThreshold: number;
    },
    tenantId: string,
    userId?: string
  ): Promise<Notification> {
    return this.sendNotification(
      NotificationType.LOW_STOCK_ALERT,
      recipientEmail,
      inventoryData,
      tenantId,
      userId
    );
  }

  /**
   * Template management methods
   */
  async createTemplate(
    data: CreateNotificationTemplateRequest,
    tenantId: string
  ): Promise<NotificationTemplate> {
    return this.templateModel.createTemplate(data, tenantId);
  }

  async updateTemplate(
    id: string,
    data: UpdateNotificationTemplateRequest,
    tenantId: string
  ): Promise<NotificationTemplate> {
    return this.templateModel.updateTemplate(id, data, tenantId);
  }

  async getTemplate(id: string, tenantId: string): Promise<NotificationTemplate | null> {
    return this.templateModel.findById(id, tenantId);
  }

  async getTemplates(tenantId: string): Promise<NotificationTemplate[]> {
    return this.templateModel.getActiveTemplates(tenantId);
  }

  async deleteTemplate(id: string, tenantId: string): Promise<boolean> {
    return this.templateModel.delete(id, tenantId);
  }

  /**
   * Preferences management methods
   */
  async getNotificationPreferences(
    userId: string,
    tenantId: string
  ): Promise<NotificationPreferences | null> {
    return this.preferencesModel.getPreferencesByUserId(userId, tenantId);
  }

  async updateNotificationPreferences(
    userId: string,
    data: UpdateNotificationPreferencesRequest,
    tenantId: string
  ): Promise<NotificationPreferences> {
    return this.preferencesModel.updatePreferences(userId, data, tenantId);
  }

  async createDefaultPreferences(
    userId: string,
    tenantId: string
  ): Promise<NotificationPreferences> {
    return this.preferencesModel.createDefaultPreferences(userId, tenantId);
  }

  /**
   * Notification history and stats
   */
  async getNotificationHistory(
    tenantId: string,
    recipient?: string,
    limit = 50
  ): Promise<Notification[]> {
    if (recipient) {
      return this.notificationModel.getNotificationsByRecipient(recipient, tenantId, limit);
    }
    
    return this.notificationModel.findAll(
      {
        pagination: { page: 1, limit },
        sortBy: 'created_at',
        sortDirection: 'desc'
      },
      tenantId
    );
  }

  async getNotificationStats(tenantId: string, days = 30): Promise<any> {
    return this.notificationModel.getNotificationStats(tenantId, days);
  }

  /**
   * Create default notification templates for a tenant
   */
  async createDefaultTemplates(tenantId: string): Promise<NotificationTemplate[]> {
    const defaultTemplates = [
      {
        name: 'Order Confirmation',
        type: NotificationType.ORDER_CONFIRMATION,
        subject: 'Order Confirmation - {{orderNumber}}',
        htmlContent: '<h2>Thank you for your order!</h2><p>Dear {{customerName}},</p><p>We have received your order <strong>{{orderNumber}}</strong> and it is being processed.</p><h3>Order Details:</h3><ul>{{#orderItems}}<li>{{name}} - Quantity: {{quantity}} - Price: ${{price}}</li>{{/orderItems}}</ul><p><strong>Total: ${{orderTotal}}</strong></p><p>Delivery Date: {{deliveryDate}}</p><p>Delivery Address: {{deliveryAddress}}</p><p>Thank you for choosing {{businessName}}!</p>',
        textContent: 'Thank you for your order!\n\nDear {{customerName}},\n\nWe have received your order {{orderNumber}} and it is being processed.\n\nOrder Details:\n{{#orderItems}}- {{name}} - Quantity: {{quantity}} - Price: ${{price}}\n{{/orderItems}}\n\nTotal: ${{orderTotal}}\nDelivery Date: {{deliveryDate}}\nDelivery Address: {{deliveryAddress}}\n\nThank you for choosing {{businessName}}!',
        variables: ['customerName', 'orderNumber', 'orderItems', 'orderTotal', 'deliveryDate', 'deliveryAddress', 'businessName']
      },
      {
        name: 'Order Status Update',
        type: NotificationType.ORDER_STATUS_UPDATE,
        subject: 'Order Update - {{orderNumber}}',
        htmlContent: '<h2>Order Status Update</h2><p>Dear {{customerName}},</p><p>Your order <strong>{{orderNumber}}</strong> status has been updated to: <strong>{{orderStatus}}</strong></p><p>{{statusMessage}}</p><p>Thank you for your patience!</p><p>Best regards,<br>{{businessName}}</p>',
        textContent: 'Order Status Update\n\nDear {{customerName}},\n\nYour order {{orderNumber}} status has been updated to: {{orderStatus}}\n\n{{statusMessage}}\n\nThank you for your patience!\n\nBest regards,\n{{businessName}}',
        variables: ['customerName', 'orderNumber', 'orderStatus', 'statusMessage', 'businessName']
      },
      {
        name: 'Low Stock Alert',
        type: NotificationType.LOW_STOCK_ALERT,
        subject: 'Low Stock Alert - {{inventoryItem}}',
        htmlContent: '<h2>Low Stock Alert</h2><p>The inventory item <strong>{{inventoryItem}}</strong> is running low.</p><p>Current Stock: {{currentStock}}</p><p>Minimum Threshold: {{minimumThreshold}}</p><p>Please restock as soon as possible to avoid disruptions.</p>',
        textContent: 'Low Stock Alert\n\nThe inventory item {{inventoryItem}} is running low.\n\nCurrent Stock: {{currentStock}}\nMinimum Threshold: {{minimumThreshold}}\n\nPlease restock as soon as possible to avoid disruptions.',
        variables: ['inventoryItem', 'currentStock', 'minimumThreshold']
      },
      {
        name: 'Delivery Reminder',
        type: NotificationType.DELIVERY_REMINDER,
        subject: 'Delivery Reminder - {{orderNumber}}',
        htmlContent: '<h2>Delivery Reminder</h2><p>Dear {{customerName}},</p><p>This is a friendly reminder that your order <strong>{{orderNumber}}</strong> is scheduled for delivery tomorrow.</p><p>Delivery Date: {{deliveryDate}}</p><p>Delivery Address: {{deliveryAddress}}</p><p>Please ensure someone is available to receive your order.</p><p>Thank you for choosing {{businessName}}!</p>',
        textContent: 'Delivery Reminder\n\nDear {{customerName}},\n\nThis is a friendly reminder that your order {{orderNumber}} is scheduled for delivery tomorrow.\n\nDelivery Date: {{deliveryDate}}\nDelivery Address: {{deliveryAddress}}\n\nPlease ensure someone is available to receive your order.\n\nThank you for choosing {{businessName}}!',
        variables: ['customerName', 'orderNumber', 'deliveryDate', 'deliveryAddress', 'businessName']
      },
      {
        name: 'Production Reminder',
        type: NotificationType.PRODUCTION_REMINDER,
        subject: 'Production Reminder - {{orderCount}} Orders Due',
        htmlContent: '<h2>Production Reminder</h2><p>You have <strong>{{orderCount}}</strong> orders that need to be produced for {{productionDate}}.</p><h3>Orders:</h3><ul>{{#orders}}<li>{{orderNumber}} - {{customerName}} (Delivery: {{deliveryDate}})</li>{{/orders}}</ul><p>Please ensure production is scheduled accordingly.</p>',
        textContent: 'Production Reminder\n\nYou have {{orderCount}} orders that need to be produced for {{productionDate}}.\n\nOrders:\n{{#orders}}- {{orderNumber}} - {{customerName}} (Delivery: {{deliveryDate}})\n{{/orders}}\n\nPlease ensure production is scheduled accordingly.',
        variables: ['orderCount', 'productionDate', 'orders']
      }
    ];

    const createdTemplates: NotificationTemplate[] = [];
    
    for (const templateData of defaultTemplates) {
      try {
        const template = await this.createTemplate(templateData, tenantId);
        createdTemplates.push(template);
        logger.info('Default template created', { templateName: templateData.name, tenantId });
      } catch (error) {
        logger.error('Failed to create default template', { 
          error, 
          templateName: templateData.name, 
          tenantId 
        });
      }
    }

    return createdTemplates;
  }

  /**
   * Check if notification should be sent based on user preferences
   */
  private shouldSendNotification(
    type: NotificationType,
    preferences: NotificationPreferences
  ): boolean {
    if (!preferences.emailNotifications) {
      return false;
    }

    switch (type) {
      case NotificationType.LOW_STOCK_ALERT:
        return preferences.lowStockAlerts;
      case NotificationType.ORDER_CONFIRMATION:
      case NotificationType.ORDER_STATUS_UPDATE:
      case NotificationType.ORDER_READY:
      case NotificationType.ORDER_DELIVERED:
        return preferences.orderUpdates;
      case NotificationType.PROMOTIONAL:
        return preferences.promotionalEmails;
      case NotificationType.SYSTEM_ALERT:
        return preferences.systemNotifications;
      default:
        return true;
    }
  }
}