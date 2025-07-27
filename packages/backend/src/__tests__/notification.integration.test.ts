import { Pool } from 'pg';
import { NotificationService } from '../services/notification.service';
import { NotificationAutomationService } from '../services/notification-automation.service';
import { EmailService } from '../services/email.service';
import { InventoryService } from '../services/inventory.service';
import { OrderService } from '../services/order.service';
import { 
  NotificationModel, 
  NotificationTemplateModel, 
  NotificationPreferencesModel 
} from '../models/notification.model';
import {
  NotificationType,
  NotificationChannel,
  NotificationStatus,
  OrderStatus
} from '@bakery-crm-erp/shared';

// Mock the database pool
const mockPool = {
  connect: jest.fn(),
  query: jest.fn(),
} as unknown as Pool;

const mockClient = {
  query: jest.fn(),
  release: jest.fn(),
};

// Mock email service
const mockEmailService = {
  sendEmail: jest.fn().mockResolvedValue(true),
  renderTemplate: jest.fn().mockImplementation((template: string, context: any) => {
    // Simple template rendering for testing
    let rendered = template;
    for (const [key, value] of Object.entries(context)) {
      rendered = rendered.replace(new RegExp(`{{${key}}}`, 'g'), String(value));
    }
    return rendered;
  }),
  verifyConnection: jest.fn().mockResolvedValue(true)
} as any;

describe('Notification System Integration', () => {
  let notificationService: NotificationService;
  let automationService: NotificationAutomationService;
  let notificationModel: NotificationModel;
  let templateModel: NotificationTemplateModel;
  let preferencesModel: NotificationPreferencesModel;
  
  const tenantId = 'test-tenant-id';
  const userId = 'test-user-id';

  beforeEach(() => {
    jest.clearAllMocks();
    
    (mockPool.connect as jest.Mock).mockResolvedValue(mockClient);
    mockClient.query.mockResolvedValue({ rows: [] });

    // Initialize services
    notificationService = new NotificationService(mockPool, mockEmailService);
    
    // Initialize models
    notificationModel = new NotificationModel(mockPool);
    templateModel = new NotificationTemplateModel(mockPool);
    preferencesModel = new NotificationPreferencesModel(mockPool);

    // Mock inventory and order services for automation
    const mockInventoryService = {
      getLowStockItems: jest.fn().mockResolvedValue([])
    } as any;

    const mockOrderService = {
      getOrder: jest.fn(),
      getOrdersByDateRange: jest.fn().mockResolvedValue([])
    } as any;

    automationService = new NotificationAutomationService(
      mockPool,
      notificationService,
      mockInventoryService,
      mockOrderService
    );
  });

  describe('Template Management', () => {
    it('should create default templates for a tenant', async () => {
      // Mock template creation
      mockClient.query.mockImplementation((query: string) => {
        if (query.includes('INSERT INTO notification_templates')) {
          return {
            rows: [{
              id: 'template-id',
              tenant_id: tenantId,
              name: 'Order Confirmation',
              type: NotificationType.ORDER_CONFIRMATION,
              subject: 'Order Confirmation - {{orderNumber}}',
              html_content: '<h2>Thank you for your order!</h2>',
              text_content: 'Thank you for your order!',
              variables: ['customerName', 'orderNumber'],
              is_active: true,
              created_at: new Date(),
              updated_at: new Date()
            }]
          };
        }
        return { rows: [] };
      });

      const templates = await notificationService.createDefaultTemplates(tenantId);

      expect(templates).toHaveLength(5); // 5 default templates
      expect(templates[0].type).toBe(NotificationType.ORDER_CONFIRMATION);
      expect(templates[0].name).toBe('Order Confirmation');
    });

    it('should retrieve template by type', async () => {
      const mockTemplate = {
        id: 'template-id',
        tenant_id: tenantId,
        name: 'Order Confirmation',
        type: NotificationType.ORDER_CONFIRMATION,
        subject: 'Order Confirmation - {{orderNumber}}',
        html_content: '<h2>Thank you {{customerName}}!</h2>',
        text_content: 'Thank you {{customerName}}!',
        variables: ['customerName', 'orderNumber'],
        is_active: true,
        created_at: new Date(),
        updated_at: new Date()
      };

      mockClient.query.mockResolvedValue({ rows: [mockTemplate] });

      const template = await templateModel.getTemplateByType(
        NotificationType.ORDER_CONFIRMATION,
        tenantId
      );

      expect(template).toBeDefined();
      expect(template?.type).toBe(NotificationType.ORDER_CONFIRMATION);
      expect(template?.subject).toBe('Order Confirmation - {{orderNumber}}');
    });
  });

  describe('Notification Sending', () => {
    it('should send order confirmation notification with template rendering', async () => {
      // Mock template retrieval
      const mockTemplate = {
        id: 'template-id',
        tenantId,
        name: 'Order Confirmation',
        type: NotificationType.ORDER_CONFIRMATION,
        subject: 'Order Confirmation - {{orderNumber}}',
        htmlContent: '<h2>Thank you {{customerName}}!</h2><p>Order: {{orderNumber}}</p>',
        textContent: 'Thank you {{customerName}}! Order: {{orderNumber}}',
        variables: ['customerName', 'orderNumber'],
        isActive: true,
        createdAt: new Date(),
        updatedAt: new Date()
      };

      jest.spyOn(templateModel, 'getTemplateByType').mockResolvedValue(mockTemplate);

      // Mock notification creation and update
      const mockNotification = {
        id: 'notification-id',
        tenantId,
        type: NotificationType.ORDER_CONFIRMATION,
        channel: NotificationChannel.EMAIL,
        recipient: 'customer@example.com',
        subject: '',
        content: '',
        status: NotificationStatus.PENDING,
        retryCount: 0,
        maxRetries: 3,
        metadata: {},
        createdAt: new Date(),
        updatedAt: new Date()
      };

      jest.spyOn(notificationModel, 'createNotification').mockResolvedValue(mockNotification);
      jest.spyOn(notificationModel, 'update').mockResolvedValue({
        ...mockNotification,
        subject: 'Order Confirmation - ORD-001',
        content: '<h2>Thank you John Doe!</h2><p>Order: ORD-001</p>'
      });
      jest.spyOn(notificationModel, 'updateNotificationStatus').mockResolvedValue({
        ...mockNotification,
        status: NotificationStatus.SENT
      });

      const templateData = {
        customerName: 'John Doe',
        orderNumber: 'ORD-001'
      };

      const result = await notificationService.sendNotification(
        NotificationType.ORDER_CONFIRMATION,
        'customer@example.com',
        templateData,
        tenantId,
        userId
      );

      expect(mockEmailService.sendEmail).toHaveBeenCalledWith({
        to: 'customer@example.com',
        subject: 'Order Confirmation - ORD-001',
        html: '<h2>Thank you John Doe!</h2><p>Order: ORD-001</p>',
        text: 'Thank you John Doe! Order: ORD-001'
      });

      expect(result.subject).toBe('Order Confirmation - ORD-001');
    });

    it('should respect user notification preferences', async () => {
      const mockTemplate = {
        id: 'template-id',
        tenantId,
        name: 'Order Confirmation',
        type: NotificationType.ORDER_CONFIRMATION,
        subject: 'Order Confirmation',
        htmlContent: '<h2>Order Confirmed</h2>',
        textContent: 'Order Confirmed',
        variables: [],
        isActive: true,
        createdAt: new Date(),
        updatedAt: new Date()
      };

      const mockPreferences = {
        id: 'preferences-id',
        tenantId,
        userId,
        emailNotifications: true,
        smsNotifications: false,
        pushNotifications: true,
        orderUpdates: false, // This should prevent order notifications
        lowStockAlerts: true,
        promotionalEmails: true,
        systemNotifications: true,
        frequency: 'immediate' as any,
        createdAt: new Date(),
        updatedAt: new Date()
      };

      jest.spyOn(templateModel, 'getTemplateByType').mockResolvedValue(mockTemplate);
      jest.spyOn(preferencesModel, 'getPreferencesByUserId').mockResolvedValue(mockPreferences);

      const mockNotification = {
        id: 'notification-id',
        tenantId,
        type: NotificationType.ORDER_CONFIRMATION,
        status: NotificationStatus.CANCELLED,
        createdAt: new Date(),
        updatedAt: new Date()
      };

      jest.spyOn(notificationModel, 'createNotification').mockResolvedValue(mockNotification as any);
      jest.spyOn(notificationModel, 'updateNotificationStatus').mockResolvedValue(mockNotification as any);

      const result = await notificationService.sendNotification(
        NotificationType.ORDER_CONFIRMATION,
        'customer@example.com',
        {},
        tenantId,
        userId
      );

      expect(mockEmailService.sendEmail).not.toHaveBeenCalled();
      expect(notificationModel.updateNotificationStatus).toHaveBeenCalledWith(
        'notification-id',
        NotificationStatus.CANCELLED,
        tenantId,
        'User preferences disabled this notification type'
      );
    });
  });

  describe('Notification Processing', () => {
    it('should process pending notifications', async () => {
      const mockPendingNotifications = [
        {
          id: 'notification-1',
          tenantId,
          type: NotificationType.ORDER_CONFIRMATION,
          channel: NotificationChannel.EMAIL,
          recipient: 'customer1@example.com',
          subject: 'Order Confirmation',
          content: '<h2>Order Confirmed</h2>',
          status: NotificationStatus.PENDING,
          metadata: {}
        },
        {
          id: 'notification-2',
          tenantId,
          type: NotificationType.LOW_STOCK_ALERT,
          channel: NotificationChannel.EMAIL,
          recipient: 'manager@bakery.com',
          subject: 'Low Stock Alert',
          content: '<h2>Low Stock</h2>',
          status: NotificationStatus.PENDING,
          metadata: {}
        }
      ];

      jest.spyOn(notificationModel, 'getPendingNotifications').mockResolvedValue(mockPendingNotifications as any);
      jest.spyOn(notificationModel, 'updateNotificationStatus').mockResolvedValue({} as any);

      await notificationService.processPendingNotifications(tenantId);

      expect(mockEmailService.sendEmail).toHaveBeenCalledTimes(2);
      expect(mockEmailService.sendEmail).toHaveBeenCalledWith({
        to: 'customer1@example.com',
        subject: 'Order Confirmation',
        html: '<h2>Order Confirmed</h2>',
        text: '<h2>Order Confirmed</h2>'
      });
      expect(mockEmailService.sendEmail).toHaveBeenCalledWith({
        to: 'manager@bakery.com',
        subject: 'Low Stock Alert',
        html: '<h2>Low Stock</h2>',
        text: '<h2>Low Stock</h2>'
      });
    });

    it('should handle email sending failures and retry', async () => {
      const mockNotification = {
        id: 'notification-id',
        tenantId,
        type: NotificationType.ORDER_CONFIRMATION,
        channel: NotificationChannel.EMAIL,
        recipient: 'customer@example.com',
        subject: 'Test Subject',
        content: 'Test Content',
        status: NotificationStatus.PENDING,
        retryCount: 0,
        maxRetries: 3
      };

      // Mock email service to fail
      mockEmailService.sendEmail.mockRejectedValue(new Error('SMTP error'));
      jest.spyOn(notificationModel, 'updateNotificationStatus').mockResolvedValue({} as any);
      jest.spyOn(notificationModel, 'incrementRetryCount').mockResolvedValue({} as any);

      await expect(
        notificationService.processNotification(mockNotification as any)
      ).rejects.toThrow('SMTP error');

      expect(notificationModel.updateNotificationStatus).toHaveBeenCalledWith(
        'notification-id',
        NotificationStatus.FAILED,
        tenantId,
        'SMTP error'
      );
      expect(notificationModel.incrementRetryCount).toHaveBeenCalledWith(
        'notification-id',
        tenantId
      );
    });
  });

  describe('Automation Features', () => {
    it('should send low stock alerts to managers and owners', async () => {
      const mockLowStockItems = [
        {
          id: 'item-1',
          name: 'Flour',
          currentStock: 5,
          minimumThreshold: 10
        }
      ];

      const mockUsers = [
        {
          id: 'user-1',
          email: 'manager@bakery.com',
          role: 'manager'
        }
      ];

      // Mock the inventory service
      const mockInventoryService = automationService['inventoryService'] as any;
      mockInventoryService.getLowStockItems.mockResolvedValue(mockLowStockItems);

      // Mock the user model
      const mockUserModel = automationService['userModel'] as any;
      mockUserModel.findAll.mockResolvedValue(mockUsers);

      // Mock the notification service
      jest.spyOn(notificationService, 'sendLowStockAlert').mockResolvedValue({} as any);

      await automationService.checkAndSendLowStockAlerts(tenantId);

      expect(notificationService.sendLowStockAlert).toHaveBeenCalledWith(
        'manager@bakery.com',
        {
          inventoryItem: 'Flour',
          currentStock: 5,
          minimumThreshold: 10
        },
        tenantId,
        'user-1'
      );
    });
  });

  describe('Error Handling', () => {
    it('should handle template not found error', async () => {
      jest.spyOn(templateModel, 'getTemplateByType').mockResolvedValue(null);

      await expect(
        notificationService.sendNotification(
          NotificationType.ORDER_CONFIRMATION,
          'customer@example.com',
          {},
          tenantId
        )
      ).rejects.toThrow('No template found for notification type: order_confirmation');
    });

    it('should handle database connection errors gracefully', async () => {
      mockClient.query.mockRejectedValue(new Error('Database connection failed'));

      await expect(
        notificationModel.createNotification(
          {
            type: NotificationType.ORDER_CONFIRMATION,
            channel: NotificationChannel.EMAIL,
            recipient: 'test@example.com'
          },
          tenantId
        )
      ).rejects.toThrow('Database connection failed');
    });
  });
});