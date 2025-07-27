import { Pool } from 'pg';
import { NotificationService } from '../services/notification.service';
import { EmailService } from '../services/email.service';
import {
  NotificationType,
  NotificationChannel,
  NotificationStatus,
  NotificationPreferences
} from '@bakery-crm-erp/shared';

// Mock dependencies
jest.mock('../services/email.service');
jest.mock('../models/notification.model');

const mockPool = {} as Pool;
const mockEmailService = {
  sendEmail: jest.fn(),
  renderTemplate: jest.fn(),
  verifyConnection: jest.fn()
} as unknown as jest.Mocked<EmailService>;

const mockNotificationModel = {
  createNotification: jest.fn(),
  updateNotificationStatus: jest.fn(),
  update: jest.fn(),
  getPendingNotifications: jest.fn(),
  getFailedNotificationsForRetry: jest.fn(),
  incrementRetryCount: jest.fn()
};

const mockTemplateModel = {
  getTemplateByType: jest.fn(),
  findById: jest.fn()
};

const mockPreferencesModel = {
  getPreferencesByUserId: jest.fn()
};

describe('NotificationService', () => {
  let notificationService: NotificationService;
  const tenantId = 'test-tenant-id';
  const userId = 'test-user-id';

  beforeEach(() => {
    jest.clearAllMocks();
    
    // Reset mock implementations
    mockEmailService.sendEmail.mockResolvedValue(true);
    mockEmailService.renderTemplate.mockReturnValue('rendered content');
    mockEmailService.verifyConnection.mockResolvedValue(true);
    
    notificationService = new NotificationService(mockPool, mockEmailService);
    
    // Mock the models
    (notificationService as any).notificationModel = mockNotificationModel;
    (notificationService as any).templateModel = mockTemplateModel;
    (notificationService as any).preferencesModel = mockPreferencesModel;
  });

  describe('sendNotification', () => {
    const mockTemplate = {
      id: 'template-id',
      type: NotificationType.ORDER_CONFIRMATION,
      subject: 'Order Confirmation - {{orderNumber}}',
      htmlContent: '<h1>Thank you {{customerName}}</h1>',
      textContent: 'Thank you {{customerName}}',
      variables: ['customerName', 'orderNumber']
    };

    const mockNotification = {
      id: 'notification-id',
      tenantId,
      type: NotificationType.ORDER_CONFIRMATION,
      channel: NotificationChannel.EMAIL,
      recipient: 'test@example.com',
      subject: '',
      content: '',
      status: NotificationStatus.PENDING
    };

    it('should send notification successfully', async () => {
      const templateData = {
        customerName: 'John Doe',
        orderNumber: 'ORD-001'
      };

      mockTemplateModel.getTemplateByType.mockResolvedValue(mockTemplate);
      mockPreferencesModel.getPreferencesByUserId.mockResolvedValue(null);
      mockNotificationModel.createNotification.mockResolvedValue(mockNotification);
      mockNotificationModel.update.mockResolvedValue({
        ...mockNotification,
        subject: 'Order Confirmation - ORD-001',
        content: '<h1>Thank you John Doe</h1>'
      });

      (mockEmailService.renderTemplate as jest.Mock)
        .mockReturnValueOnce('Order Confirmation - ORD-001') // subject
        .mockReturnValueOnce('<h1>Thank you John Doe</h1>') // html
        .mockReturnValueOnce('Thank you John Doe'); // text

      mockEmailService.sendEmail.mockResolvedValue(true);
      mockNotificationModel.updateNotificationStatus.mockResolvedValue({
        ...mockNotification,
        status: NotificationStatus.SENT
      });

      const result = await notificationService.sendNotification(
        NotificationType.ORDER_CONFIRMATION,
        'test@example.com',
        templateData,
        tenantId,
        userId
      );

      expect(mockTemplateModel.getTemplateByType).toHaveBeenCalledWith(
        NotificationType.ORDER_CONFIRMATION,
        tenantId
      );
      expect(mockEmailService.sendEmail).toHaveBeenCalledWith({
        to: 'test@example.com',
        subject: 'Order Confirmation - ORD-001',
        html: '<h1>Thank you John Doe</h1>',
        text: 'Thank you John Doe'
      });
      expect(result.subject).toBe('Order Confirmation - ORD-001');
    });

    it('should skip notification if user preferences disable it', async () => {
      const mockPreferences = {
        emailNotifications: true,
        orderUpdates: false // This should prevent order notifications
      };

      mockTemplateModel.getTemplateByType.mockResolvedValue(mockTemplate);
      mockPreferencesModel.getPreferencesByUserId.mockResolvedValue(mockPreferences);
      mockNotificationModel.createNotification.mockResolvedValue(mockNotification);
      mockNotificationModel.updateNotificationStatus.mockResolvedValue({
        ...mockNotification,
        status: NotificationStatus.CANCELLED
      });

      const result = await notificationService.sendNotification(
        NotificationType.ORDER_CONFIRMATION,
        'test@example.com',
        { customerName: 'John Doe' },
        tenantId,
        userId
      );

      expect(mockEmailService.sendEmail).not.toHaveBeenCalled();
      expect(mockNotificationModel.updateNotificationStatus).toHaveBeenCalledWith(
        mockNotification.id,
        NotificationStatus.CANCELLED,
        tenantId,
        'User preferences disabled this notification type'
      );
    });

    it('should throw error if template not found', async () => {
      mockTemplateModel.getTemplateByType.mockResolvedValue(null);

      await expect(
        notificationService.sendNotification(
          NotificationType.ORDER_CONFIRMATION,
          'test@example.com',
          {},
          tenantId
        )
      ).rejects.toThrow('No template found for notification type: order_confirmation');
    });
  });

  describe('processNotification', () => {
    const mockNotification = {
      id: 'notification-id',
      tenantId,
      type: NotificationType.ORDER_CONFIRMATION,
      channel: NotificationChannel.EMAIL,
      recipient: 'test@example.com',
      subject: 'Test Subject',
      content: '<h1>Test Content</h1>',
      status: NotificationStatus.PENDING,
      retryCount: 0,
      maxRetries: 3,
      createdAt: new Date(),
      updatedAt: new Date()
    };

    it('should process email notification successfully', async () => {
      mockEmailService.sendEmail.mockResolvedValue(true);
      mockNotificationModel.updateNotificationStatus.mockResolvedValue({
        ...mockNotification,
        status: NotificationStatus.SENT
      });

      await notificationService.processNotification(mockNotification, 'Test Content');

      expect(mockEmailService.sendEmail).toHaveBeenCalledWith({
        to: 'test@example.com',
        subject: 'Test Subject',
        html: '<h1>Test Content</h1>',
        text: 'Test Content'
      });
      expect(mockNotificationModel.updateNotificationStatus).toHaveBeenCalledWith(
        'notification-id',
        NotificationStatus.SENT,
        tenantId
      );
    });

    it('should handle email sending failure', async () => {
      const error = new Error('SMTP error');
      mockEmailService.sendEmail.mockRejectedValue(error);
      mockNotificationModel.updateNotificationStatus.mockResolvedValue({
        ...mockNotification,
        status: NotificationStatus.FAILED
      });
      mockNotificationModel.incrementRetryCount.mockResolvedValue(mockNotification);

      await expect(
        notificationService.processNotification(mockNotification)
      ).rejects.toThrow('SMTP error');

      expect(mockNotificationModel.updateNotificationStatus).toHaveBeenCalledWith(
        'notification-id',
        NotificationStatus.FAILED,
        tenantId,
        'SMTP error'
      );
      expect(mockNotificationModel.incrementRetryCount).toHaveBeenCalledWith(
        'notification-id',
        tenantId
      );
    });
  });

  describe('processPendingNotifications', () => {
    it('should process multiple pending notifications', async () => {
      const mockPendingNotifications = [
        {
          id: 'notification-1',
          tenantId,
          type: NotificationType.ORDER_CONFIRMATION,
          channel: NotificationChannel.EMAIL,
          recipient: 'test1@example.com',
          subject: 'Test 1',
          content: 'Content 1',
          status: NotificationStatus.PENDING,
          metadata: {}
        },
        {
          id: 'notification-2',
          tenantId,
          type: NotificationType.LOW_STOCK_ALERT,
          channel: NotificationChannel.EMAIL,
          recipient: 'test2@example.com',
          subject: 'Test 2',
          content: 'Content 2',
          status: NotificationStatus.PENDING,
          metadata: {}
        }
      ];

      mockNotificationModel.getPendingNotifications.mockResolvedValue(mockPendingNotifications);
      mockEmailService.sendEmail.mockResolvedValue(true);
      mockNotificationModel.updateNotificationStatus.mockResolvedValue({});

      await notificationService.processPendingNotifications(tenantId);

      expect(mockNotificationModel.getPendingNotifications).toHaveBeenCalledWith(tenantId);
      expect(mockEmailService.sendEmail).toHaveBeenCalledTimes(2);
    });
  });

  describe('sendOrderConfirmation', () => {
    it('should send order confirmation notification', async () => {
      const orderData = {
        customerName: 'John Doe',
        orderNumber: 'ORD-001',
        orderItems: [{ name: 'Cake', quantity: 1, price: '$25.00' }],
        orderTotal: '$25.00',
        deliveryDate: '2024-01-15',
        deliveryAddress: '123 Main St',
        businessName: 'Sweet Bakery'
      };

      const mockNotification = {
        id: 'notification-id',
        type: NotificationType.ORDER_CONFIRMATION
      };

      // Mock the sendNotification method
      jest.spyOn(notificationService, 'sendNotification').mockResolvedValue(mockNotification as any);

      const result = await notificationService.sendOrderConfirmation(
        'customer@example.com',
        orderData,
        tenantId,
        userId
      );

      expect(notificationService.sendNotification).toHaveBeenCalledWith(
        NotificationType.ORDER_CONFIRMATION,
        'customer@example.com',
        orderData,
        tenantId,
        userId
      );
      expect(result.type).toBe(NotificationType.ORDER_CONFIRMATION);
    });
  });

  describe('sendLowStockAlert', () => {
    it('should send low stock alert notification', async () => {
      const inventoryData = {
        inventoryItem: 'Flour',
        currentStock: 5,
        minimumThreshold: 10
      };

      const mockNotification = {
        id: 'notification-id',
        type: NotificationType.LOW_STOCK_ALERT
      };

      jest.spyOn(notificationService, 'sendNotification').mockResolvedValue(mockNotification as any);

      const result = await notificationService.sendLowStockAlert(
        'manager@bakery.com',
        inventoryData,
        tenantId,
        userId
      );

      expect(notificationService.sendNotification).toHaveBeenCalledWith(
        NotificationType.LOW_STOCK_ALERT,
        'manager@bakery.com',
        inventoryData,
        tenantId,
        userId
      );
      expect(result.type).toBe(NotificationType.LOW_STOCK_ALERT);
    });
  });
});