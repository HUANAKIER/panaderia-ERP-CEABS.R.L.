import { Pool } from 'pg';
import { 
  NotificationModel, 
  NotificationTemplateModel, 
  NotificationPreferencesModel 
} from '../models/notification.model';
import {
  NotificationType,
  NotificationChannel,
  NotificationStatus,
  NotificationFrequency
} from '@bakery-crm-erp/shared';

// Mock pool for testing
const mockPool = {
  connect: jest.fn(),
  query: jest.fn(),
} as unknown as Pool;

const mockClient = {
  query: jest.fn().mockResolvedValue({ rows: [] }),
  release: jest.fn(),
};

describe('NotificationModel', () => {
  let notificationModel: NotificationModel;
  const tenantId = 'test-tenant-id';
  const userId = 'test-user-id';

  beforeEach(() => {
    jest.clearAllMocks();
    notificationModel = new NotificationModel(mockPool);
    (mockPool.connect as jest.Mock).mockResolvedValue(mockClient);
    
    // Mock the base model methods
    jest.spyOn(notificationModel, 'create' as any).mockImplementation(async (data: any) => {
      return {
        id: 'notification-id',
        tenantId: data.tenant_id,
        userId: data.user_id,
        type: data.type,
        channel: data.channel,
        recipient: data.recipient,
        subject: data.subject || '',
        content: data.content || '',
        status: data.status,
        retryCount: data.retry_count,
        maxRetries: data.max_retries,
        metadata: data.metadata,
        createdAt: new Date(),
        updatedAt: new Date()
      };
    });
    
    jest.spyOn(notificationModel, 'update' as any).mockImplementation(async (...args: any[]) => {
      const [id, data] = args;
      return {
        id,
        tenantId,
        status: data.status,
        sentAt: data.sent_at,
        failureReason: data.failure_reason,
        updatedAt: data.updated_at
      };
    });
    
    jest.spyOn(notificationModel, 'executeQuery' as any).mockImplementation(async () => {
      return [
        { id: 'notification-1', tenantId, status: 'pending' },
        { id: 'notification-2', tenantId, status: 'pending' }
      ];
    });
  });

  describe('createNotification', () => {
    it('should create a notification successfully', async () => {
      const mockNotificationData = {
        id: 'notification-id',
        tenant_id: tenantId,
        user_id: userId,
        type: NotificationType.ORDER_CONFIRMATION,
        channel: NotificationChannel.EMAIL,
        recipient: 'test@example.com',
        subject: 'Test Subject',
        content: 'Test Content',
        status: NotificationStatus.PENDING,
        retry_count: 0,
        max_retries: 3,
        metadata: {},
        created_at: new Date(),
        updated_at: new Date()
      };

      mockClient.query.mockResolvedValueOnce({ rows: [mockNotificationData] });

      const result = await notificationModel.createNotification(
        {
          type: NotificationType.ORDER_CONFIRMATION,
          channel: NotificationChannel.EMAIL,
          recipient: 'test@example.com'
        },
        tenantId,
        userId
      );

      expect(result.type).toBe(NotificationType.ORDER_CONFIRMATION);
      expect(result.channel).toBe(NotificationChannel.EMAIL);
      expect(result.recipient).toBe('test@example.com');
      expect(mockClient.query).toHaveBeenCalledWith(
        'SET LOCAL app.current_tenant_id TO $1',
        [tenantId]
      );
    });
  });

  describe('updateNotificationStatus', () => {
    it('should update notification status to sent', async () => {
      const mockUpdatedNotification = {
        id: 'notification-id',
        tenant_id: tenantId,
        status: NotificationStatus.SENT,
        sent_at: new Date(),
        updated_at: new Date()
      };

      mockClient.query.mockResolvedValueOnce({ rows: [mockUpdatedNotification] });

      const result = await notificationModel.updateNotificationStatus(
        'notification-id',
        NotificationStatus.SENT,
        tenantId
      );

      expect(result.status).toBe(NotificationStatus.SENT);
      expect(result.sentAt).toBeDefined();
    });

    it('should update notification status to failed with reason', async () => {
      const mockUpdatedNotification = {
        id: 'notification-id',
        tenant_id: tenantId,
        status: NotificationStatus.FAILED,
        failure_reason: 'SMTP error',
        updated_at: new Date()
      };

      mockClient.query.mockResolvedValueOnce({ rows: [mockUpdatedNotification] });

      const result = await notificationModel.updateNotificationStatus(
        'notification-id',
        NotificationStatus.FAILED,
        tenantId,
        'SMTP error'
      );

      expect(result.status).toBe(NotificationStatus.FAILED);
      expect(result.failureReason).toBe('SMTP error');
    });
  });

  describe('getPendingNotifications', () => {
    it('should return pending notifications', async () => {
      const mockPendingNotifications = [
        {
          id: 'notification-1',
          tenant_id: tenantId,
          status: NotificationStatus.PENDING,
          created_at: new Date()
        },
        {
          id: 'notification-2',
          tenant_id: tenantId,
          status: NotificationStatus.PENDING,
          created_at: new Date()
        }
      ];

      mockClient.query.mockResolvedValueOnce({ rows: mockPendingNotifications });

      const result = await notificationModel.getPendingNotifications(tenantId, 100);

      expect(result).toHaveLength(2);
      expect(mockClient.query).toHaveBeenCalledWith(
        expect.stringContaining('WHERE status = $1'),
        [NotificationStatus.PENDING, 100]
      );
    });
  });

  describe('incrementRetryCount', () => {
    it('should increment retry count', async () => {
      const mockUpdatedNotification = {
        id: 'notification-id',
        tenant_id: tenantId,
        retry_count: 1,
        updated_at: new Date()
      };

      mockClient.query
        .mockResolvedValueOnce({}) // SET LOCAL query
        .mockResolvedValueOnce({ rows: [mockUpdatedNotification] }); // UPDATE query

      const result = await notificationModel.incrementRetryCount('notification-id', tenantId);

      expect(result.retryCount).toBe(1);
      expect(mockClient.query).toHaveBeenCalledWith(
        expect.stringContaining('SET retry_count = retry_count + 1'),
        ['notification-id']
      );
    });
  });
});

describe('NotificationTemplateModel', () => {
  let templateModel: NotificationTemplateModel;
  const tenantId = 'test-tenant-id';

  beforeEach(() => {
    jest.clearAllMocks();
    templateModel = new NotificationTemplateModel(mockPool);
    (mockPool.connect as jest.Mock).mockResolvedValue(mockClient);
    
    // Mock the base model methods
    jest.spyOn(templateModel, 'create' as any).mockImplementation(async (data: any) => {
      return {
        id: 'template-id',
        tenantId: data.tenant_id,
        name: data.name,
        type: data.type,
        subject: data.subject,
        htmlContent: data.html_content,
        textContent: data.text_content,
        variables: data.variables,
        isActive: data.is_active,
        createdAt: new Date(),
        updatedAt: new Date()
      };
    });
    
    jest.spyOn(templateModel, 'findAll' as any).mockImplementation(async (options: any) => {
      if (options.filters?.type === NotificationType.ORDER_CONFIRMATION) {
        return [{
          id: 'template-id',
          tenantId,
          type: NotificationType.ORDER_CONFIRMATION,
          name: 'Order Confirmation',
          subject: 'Your order is confirmed',
          htmlContent: '<h1>Order Confirmed</h1>',
          textContent: 'Order Confirmed',
          variables: ['customerName'],
          isActive: true,
          createdAt: new Date(),
          updatedAt: new Date()
        }];
      }
      return [];
    });
  });

  describe('createTemplate', () => {
    it('should create a notification template', async () => {
      const mockTemplateData = {
        id: 'template-id',
        tenant_id: tenantId,
        name: 'Order Confirmation',
        type: NotificationType.ORDER_CONFIRMATION,
        subject: 'Your order is confirmed',
        html_content: '<h1>Order Confirmed</h1>',
        text_content: 'Order Confirmed',
        variables: ['customerName', 'orderNumber'],
        is_active: true,
        created_at: new Date(),
        updated_at: new Date()
      };

      mockClient.query.mockResolvedValueOnce({ rows: [mockTemplateData] });

      const result = await templateModel.createTemplate(
        {
          name: 'Order Confirmation',
          type: NotificationType.ORDER_CONFIRMATION,
          subject: 'Your order is confirmed',
          htmlContent: '<h1>Order Confirmed</h1>',
          textContent: 'Order Confirmed',
          variables: ['customerName', 'orderNumber']
        },
        tenantId
      );

      expect(result.name).toBe('Order Confirmation');
      expect(result.type).toBe(NotificationType.ORDER_CONFIRMATION);
      expect(result.isActive).toBe(true);
    });
  });

  describe('getTemplateByType', () => {
    it('should return template by type', async () => {
      const mockTemplate = {
        id: 'template-id',
        tenant_id: tenantId,
        type: NotificationType.ORDER_CONFIRMATION,
        is_active: true,
        name: 'Order Confirmation',
        subject: 'Your order is confirmed',
        html_content: '<h1>Order Confirmed</h1>',
        text_content: 'Order Confirmed',
        variables: ['customerName'],
        created_at: new Date(),
        updated_at: new Date()
      };

      mockClient.query.mockResolvedValueOnce({ rows: [mockTemplate] });

      const result = await templateModel.getTemplateByType(
        NotificationType.ORDER_CONFIRMATION,
        tenantId
      );

      expect(result).toBeDefined();
      expect(result?.type).toBe(NotificationType.ORDER_CONFIRMATION);
    });

    it('should return null if no template found', async () => {
      mockClient.query.mockResolvedValueOnce({ rows: [] });

      const result = await templateModel.getTemplateByType(
        NotificationType.ORDER_CONFIRMATION,
        tenantId
      );

      expect(result).toBeNull();
    });
  });
});

describe('NotificationPreferencesModel', () => {
  let preferencesModel: NotificationPreferencesModel;
  const tenantId = 'test-tenant-id';
  const userId = 'test-user-id';

  beforeEach(() => {
    jest.clearAllMocks();
    preferencesModel = new NotificationPreferencesModel(mockPool);
    (mockPool.connect as jest.Mock).mockResolvedValue(mockClient);
    
    // Mock the base model methods
    jest.spyOn(preferencesModel, 'create' as any).mockImplementation(async (data: any) => {
      return {
        id: 'preferences-id',
        tenantId: data.tenant_id,
        userId: data.user_id,
        emailNotifications: data.email_notifications,
        smsNotifications: data.sms_notifications,
        pushNotifications: data.push_notifications,
        lowStockAlerts: data.low_stock_alerts,
        orderUpdates: data.order_updates,
        promotionalEmails: data.promotional_emails,
        systemNotifications: data.system_notifications,
        frequency: data.frequency,
        createdAt: new Date(),
        updatedAt: new Date()
      };
    });
    
    jest.spyOn(preferencesModel, 'findAll' as any).mockImplementation(async (options: any) => {
      if (options.filters?.user_id === userId) {
        return [{
          id: 'preferences-id',
          tenantId,
          userId,
          emailNotifications: true,
          lowStockAlerts: false,
          frequency: NotificationFrequency.DAILY,
          createdAt: new Date(),
          updatedAt: new Date()
        }];
      }
      return [];
    });
    
    jest.spyOn(preferencesModel, 'update' as any).mockImplementation(async (...args: any[]) => {
      const [id, data] = args;
      return {
        id,
        tenantId,
        userId,
        lowStockAlerts: data.low_stock_alerts !== undefined ? data.low_stock_alerts : true,
        updatedAt: new Date()
      };
    });
  });

  describe('createDefaultPreferences', () => {
    it('should create default notification preferences', async () => {
      const mockPreferencesData = {
        id: 'preferences-id',
        tenant_id: tenantId,
        user_id: userId,
        email_notifications: true,
        sms_notifications: false,
        push_notifications: true,
        low_stock_alerts: true,
        order_updates: true,
        promotional_emails: true,
        system_notifications: true,
        frequency: NotificationFrequency.IMMEDIATE,
        created_at: new Date(),
        updated_at: new Date()
      };

      mockClient.query.mockResolvedValueOnce({ rows: [mockPreferencesData] });

      const result = await preferencesModel.createDefaultPreferences(userId, tenantId);

      expect(result.emailNotifications).toBe(true);
      expect(result.lowStockAlerts).toBe(true);
      expect(result.frequency).toBe(NotificationFrequency.IMMEDIATE);
    });
  });

  describe('getPreferencesByUserId', () => {
    it('should return user preferences', async () => {
      const mockPreferences = {
        id: 'preferences-id',
        tenant_id: tenantId,
        user_id: userId,
        email_notifications: true,
        low_stock_alerts: false,
        frequency: NotificationFrequency.DAILY,
        created_at: new Date(),
        updated_at: new Date()
      };

      mockClient.query.mockResolvedValueOnce({ rows: [mockPreferences] });

      const result = await preferencesModel.getPreferencesByUserId(userId, tenantId);

      expect(result).toBeDefined();
      expect(result?.userId).toBe(userId);
      expect(result?.lowStockAlerts).toBe(false);
    });
  });

  describe('updatePreferences', () => {
    it('should update existing preferences', async () => {
      const existingPreferences = {
        id: 'preferences-id',
        tenant_id: tenantId,
        user_id: userId,
        email_notifications: true,
        low_stock_alerts: true,
        created_at: new Date(),
        updated_at: new Date()
      };

      const updatedPreferences = {
        ...existingPreferences,
        low_stock_alerts: false,
        updated_at: new Date()
      };

      // Mock finding existing preferences
      mockClient.query
        .mockResolvedValueOnce({ rows: [existingPreferences] }) // getPreferencesByUserId
        .mockResolvedValueOnce({ rows: [updatedPreferences] }); // update

      const result = await preferencesModel.updatePreferences(
        userId,
        { lowStockAlerts: false },
        tenantId
      );

      expect(result.lowStockAlerts).toBe(false);
    });

    it('should create default preferences if none exist', async () => {
      const defaultPreferences = {
        id: 'preferences-id',
        tenant_id: tenantId,
        user_id: userId,
        email_notifications: true,
        low_stock_alerts: true,
        created_at: new Date(),
        updated_at: new Date()
      };

      // Mock no existing preferences, then create default
      mockClient.query
        .mockResolvedValueOnce({ rows: [] }) // getPreferencesByUserId - not found
        .mockResolvedValueOnce({ rows: [defaultPreferences] }) // createDefaultPreferences
        .mockResolvedValueOnce({ rows: [defaultPreferences] }) // getPreferencesByUserId - found
        .mockResolvedValueOnce({ rows: [{ ...defaultPreferences, low_stock_alerts: false }] }); // update

      const result = await preferencesModel.updatePreferences(
        userId,
        { lowStockAlerts: false },
        tenantId
      );

      expect(result).toBeDefined();
    });
  });
});