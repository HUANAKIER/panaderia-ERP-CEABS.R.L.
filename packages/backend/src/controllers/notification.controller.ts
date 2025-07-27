import { Request, Response } from 'express';
import { Pool } from 'pg';
import { NotificationService } from '../services/notification.service';
import { NotificationAutomationService } from '../services/notification-automation.service';
import { EmailService } from '../services/email.service';
import { InventoryService } from '../services/inventory.service';
import { OrderService } from '../services/order.service';
import { createLogger } from '../utils/logger';
import {
  CreateNotificationTemplateRequest,
  UpdateNotificationTemplateRequest,
  UpdateNotificationPreferencesRequest,
  NotificationType,
  OrderStatus
} from '@bakery-crm-erp/shared';

const logger = createLogger('NotificationController');

export class NotificationController {
  private notificationService: NotificationService;
  private automationService: NotificationAutomationService;

  constructor(pool: Pool) {
    const emailService = EmailService.createFromEnv();
    this.notificationService = new NotificationService(pool, emailService);
    
    // Initialize automation service
    const inventoryService = new InventoryService(pool);
    const orderService = new OrderService(pool);
    this.automationService = new NotificationAutomationService(
      pool,
      this.notificationService,
      inventoryService,
      orderService
    );
  }

  /**
   * Send a test notification
   */
  sendTestNotification = async (req: Request, res: Response): Promise<void> => {
    try {
      const tenantId = (req as any).tenantId;
      const userId = (req as any).user?.id;
      const { type, recipient, templateData } = req.body;

      if (!tenantId) {
        res.status(400).json({ error: 'Tenant ID is required' });
        return;
      }

      if (!type || !recipient) {
        res.status(400).json({ error: 'Type and recipient are required' });
        return;
      }

      const notification = await this.notificationService.sendNotification(
        type as NotificationType,
        recipient,
        templateData || {},
        tenantId,
        userId
      );

      res.status(201).json({
        message: 'Test notification sent successfully',
        notification
      });
    } catch (error) {
      logger.error('Failed to send test notification', { error });
      res.status(500).json({ error: 'Failed to send test notification' });
    }
  };

  /**
   * Get notification history
   */
  getNotificationHistory = async (req: Request, res: Response): Promise<void> => {
    try {
      const tenantId = (req as any).tenantId;
      const { recipient, limit } = req.query;

      if (!tenantId) {
        res.status(400).json({ error: 'Tenant ID is required' });
        return;
      }

      const notifications = await this.notificationService.getNotificationHistory(
        tenantId,
        recipient as string,
        limit ? parseInt(limit as string, 10) : undefined
      );

      res.json({ notifications });
    } catch (error) {
      logger.error('Failed to get notification history', { error });
      res.status(500).json({ error: 'Failed to get notification history' });
    }
  };

  /**
   * Get notification statistics
   */
  getNotificationStats = async (req: Request, res: Response): Promise<void> => {
    try {
      const tenantId = (req as any).tenantId;
      const { days } = req.query;

      if (!tenantId) {
        res.status(400).json({ error: 'Tenant ID is required' });
        return;
      }

      const stats = await this.notificationService.getNotificationStats(
        tenantId,
        days ? parseInt(days as string, 10) : undefined
      );

      res.json({ stats });
    } catch (error) {
      logger.error('Failed to get notification stats', { error });
      res.status(500).json({ error: 'Failed to get notification stats' });
    }
  };

  /**
   * Process pending notifications manually
   */
  processPendingNotifications = async (req: Request, res: Response): Promise<void> => {
    try {
      const tenantId = (req as any).tenantId;

      if (!tenantId) {
        res.status(400).json({ error: 'Tenant ID is required' });
        return;
      }

      await this.notificationService.processPendingNotifications(tenantId);

      res.json({ message: 'Pending notifications processed successfully' });
    } catch (error) {
      logger.error('Failed to process pending notifications', { error });
      res.status(500).json({ error: 'Failed to process pending notifications' });
    }
  };

  /**
   * Retry failed notifications
   */
  retryFailedNotifications = async (req: Request, res: Response): Promise<void> => {
    try {
      const tenantId = (req as any).tenantId;

      if (!tenantId) {
        res.status(400).json({ error: 'Tenant ID is required' });
        return;
      }

      await this.notificationService.retryFailedNotifications(tenantId);

      res.json({ message: 'Failed notifications retry initiated' });
    } catch (error) {
      logger.error('Failed to retry failed notifications', { error });
      res.status(500).json({ error: 'Failed to retry failed notifications' });
    }
  };

  // Template management endpoints

  /**
   * Create notification template
   */
  createTemplate = async (req: Request, res: Response): Promise<void> => {
    try {
      const tenantId = (req as any).tenantId;
      const templateData: CreateNotificationTemplateRequest = req.body;

      if (!tenantId) {
        res.status(400).json({ error: 'Tenant ID is required' });
        return;
      }

      // Validate required fields
      if (!templateData.name || !templateData.type || !templateData.subject || 
          !templateData.htmlContent || !templateData.textContent) {
        res.status(400).json({ error: 'Missing required template fields' });
        return;
      }

      const template = await this.notificationService.createTemplate(templateData, tenantId);

      res.status(201).json({
        message: 'Template created successfully',
        template
      });
    } catch (error) {
      logger.error('Failed to create template', { error });
      res.status(500).json({ error: 'Failed to create template' });
    }
  };

  /**
   * Update notification template
   */
  updateTemplate = async (req: Request, res: Response): Promise<void> => {
    try {
      const tenantId = (req as any).tenantId;
      const { id } = req.params;
      const updateData: UpdateNotificationTemplateRequest = req.body;

      if (!tenantId) {
        res.status(400).json({ error: 'Tenant ID is required' });
        return;
      }

      const template = await this.notificationService.updateTemplate(id, updateData, tenantId);

      res.json({
        message: 'Template updated successfully',
        template
      });
    } catch (error) {
      logger.error('Failed to update template', { error });
      res.status(500).json({ error: 'Failed to update template' });
    }
  };

  /**
   * Get notification template
   */
  getTemplate = async (req: Request, res: Response): Promise<void> => {
    try {
      const tenantId = (req as any).tenantId;
      const { id } = req.params;

      if (!tenantId) {
        res.status(400).json({ error: 'Tenant ID is required' });
        return;
      }

      const template = await this.notificationService.getTemplate(id, tenantId);

      if (!template) {
        res.status(404).json({ error: 'Template not found' });
        return;
      }

      res.json({ template });
    } catch (error) {
      logger.error('Failed to get template', { error });
      res.status(500).json({ error: 'Failed to get template' });
    }
  };

  /**
   * Get all notification templates
   */
  getTemplates = async (req: Request, res: Response): Promise<void> => {
    try {
      const tenantId = (req as any).tenantId;

      if (!tenantId) {
        res.status(400).json({ error: 'Tenant ID is required' });
        return;
      }

      const templates = await this.notificationService.getTemplates(tenantId);

      res.json({ templates });
    } catch (error) {
      logger.error('Failed to get templates', { error });
      res.status(500).json({ error: 'Failed to get templates' });
    }
  };

  /**
   * Delete notification template
   */
  deleteTemplate = async (req: Request, res: Response): Promise<void> => {
    try {
      const tenantId = (req as any).tenantId;
      const { id } = req.params;

      if (!tenantId) {
        res.status(400).json({ error: 'Tenant ID is required' });
        return;
      }

      const deleted = await this.notificationService.deleteTemplate(id, tenantId);

      if (!deleted) {
        res.status(404).json({ error: 'Template not found' });
        return;
      }

      res.json({ message: 'Template deleted successfully' });
    } catch (error) {
      logger.error('Failed to delete template', { error });
      res.status(500).json({ error: 'Failed to delete template' });
    }
  };

  // Preferences management endpoints

  /**
   * Get notification preferences
   */
  getNotificationPreferences = async (req: Request, res: Response): Promise<void> => {
    try {
      const tenantId = (req as any).tenantId;
      const userId = (req as any).user?.id;

      if (!tenantId || !userId) {
        res.status(400).json({ error: 'Tenant ID and User ID are required' });
        return;
      }

      let preferences = await this.notificationService.getNotificationPreferences(userId, tenantId);

      // Create default preferences if none exist
      if (!preferences) {
        preferences = await this.notificationService.createDefaultPreferences(userId, tenantId);
      }

      res.json({ preferences });
    } catch (error) {
      logger.error('Failed to get notification preferences', { error });
      res.status(500).json({ error: 'Failed to get notification preferences' });
    }
  };

  /**
   * Update notification preferences
   */
  updateNotificationPreferences = async (req: Request, res: Response): Promise<void> => {
    try {
      const tenantId = (req as any).tenantId;
      const userId = (req as any).user?.id;
      const updateData: UpdateNotificationPreferencesRequest = req.body;

      if (!tenantId || !userId) {
        res.status(400).json({ error: 'Tenant ID and User ID are required' });
        return;
      }

      const preferences = await this.notificationService.updateNotificationPreferences(
        userId,
        updateData,
        tenantId
      );

      res.json({
        message: 'Notification preferences updated successfully',
        preferences
      });
    } catch (error) {
      logger.error('Failed to update notification preferences', { error });
      res.status(500).json({ error: 'Failed to update notification preferences' });
    }
  };

  // Automation endpoints

  /**
   * Process all automated notifications
   */
  processAutomatedNotifications = async (req: Request, res: Response): Promise<void> => {
    try {
      const tenantId = (req as any).tenantId;

      if (!tenantId) {
        res.status(400).json({ error: 'Tenant ID is required' });
        return;
      }

      await this.automationService.processAutomatedNotifications(tenantId);

      res.json({ message: 'Automated notifications processed successfully' });
    } catch (error) {
      logger.error('Failed to process automated notifications', { error });
      res.status(500).json({ error: 'Failed to process automated notifications' });
    }
  };

  /**
   * Send low stock alerts manually
   */
  sendLowStockAlerts = async (req: Request, res: Response): Promise<void> => {
    try {
      const tenantId = (req as any).tenantId;

      if (!tenantId) {
        res.status(400).json({ error: 'Tenant ID is required' });
        return;
      }

      await this.automationService.checkAndSendLowStockAlerts(tenantId);

      res.json({ message: 'Low stock alerts sent successfully' });
    } catch (error) {
      logger.error('Failed to send low stock alerts', { error });
      res.status(500).json({ error: 'Failed to send low stock alerts' });
    }
  };

  /**
   * Send delivery reminders manually
   */
  sendDeliveryReminders = async (req: Request, res: Response): Promise<void> => {
    try {
      const tenantId = (req as any).tenantId;

      if (!tenantId) {
        res.status(400).json({ error: 'Tenant ID is required' });
        return;
      }

      await this.automationService.sendDeliveryReminders(tenantId);

      res.json({ message: 'Delivery reminders sent successfully' });
    } catch (error) {
      logger.error('Failed to send delivery reminders', { error });
      res.status(500).json({ error: 'Failed to send delivery reminders' });
    }
  };

  /**
   * Send production reminders manually
   */
  sendProductionReminders = async (req: Request, res: Response): Promise<void> => {
    try {
      const tenantId = (req as any).tenantId;

      if (!tenantId) {
        res.status(400).json({ error: 'Tenant ID is required' });
        return;
      }

      await this.automationService.sendProductionReminders(tenantId);

      res.json({ message: 'Production reminders sent successfully' });
    } catch (error) {
      logger.error('Failed to send production reminders', { error });
      res.status(500).json({ error: 'Failed to send production reminders' });
    }
  };

  /**
   * Send order status update notification
   */
  sendOrderStatusUpdate = async (req: Request, res: Response): Promise<void> => {
    try {
      const tenantId = (req as any).tenantId;
      const userId = (req as any).user?.id;
      const { orderId, status } = req.body;

      if (!tenantId) {
        res.status(400).json({ error: 'Tenant ID is required' });
        return;
      }

      if (!orderId || !status) {
        res.status(400).json({ error: 'Order ID and status are required' });
        return;
      }

      await this.automationService.sendOrderStatusUpdate(orderId, status as OrderStatus, tenantId, userId);

      res.json({ message: 'Order status update notification sent successfully' });
    } catch (error) {
      logger.error('Failed to send order status update notification', { error });
      res.status(500).json({ error: 'Failed to send order status update notification' });
    }
  };

  /**
   * Send order confirmation notification
   */
  sendOrderConfirmation = async (req: Request, res: Response): Promise<void> => {
    try {
      const tenantId = (req as any).tenantId;
      const userId = (req as any).user?.id;
      const { orderId } = req.body;

      if (!tenantId) {
        res.status(400).json({ error: 'Tenant ID is required' });
        return;
      }

      if (!orderId) {
        res.status(400).json({ error: 'Order ID is required' });
        return;
      }

      await this.automationService.sendOrderConfirmationAutomated(orderId, tenantId, userId);

      res.json({ message: 'Order confirmation notification sent successfully' });
    } catch (error) {
      logger.error('Failed to send order confirmation notification', { error });
      res.status(500).json({ error: 'Failed to send order confirmation notification' });
    }
  };

  /**
   * Create default notification templates for tenant
   */
  createDefaultTemplates = async (req: Request, res: Response): Promise<void> => {
    try {
      const tenantId = (req as any).tenantId;

      if (!tenantId) {
        res.status(400).json({ error: 'Tenant ID is required' });
        return;
      }

      const templates = await this.notificationService.createDefaultTemplates(tenantId);

      res.status(201).json({
        message: 'Default templates created successfully',
        templates
      });
    } catch (error) {
      logger.error('Failed to create default templates', { error });
      res.status(500).json({ error: 'Failed to create default templates' });
    }
  };
}