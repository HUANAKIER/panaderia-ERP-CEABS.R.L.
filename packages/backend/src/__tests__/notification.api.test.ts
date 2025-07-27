import request from 'supertest';
import express from 'express';
import { Pool } from 'pg';
import createNotificationRoutes from '../routes/notification.routes';
import { NotificationType, NotificationChannel } from '@bakery-crm-erp/shared';

// Mock dependencies
jest.mock('../services/notification.service');
jest.mock('../services/email.service');
jest.mock('../middleware/auth.middleware', () => ({
  authenticateToken: (req: any, res: any, next: any) => {
    req.user = { id: 'test-user-id' };
    req.tenantId = 'test-tenant-id';
    next();
  }
}));

const mockPool = {} as Pool;
const app = express();
app.use(express.json());
app.use('/api/notifications', createNotificationRoutes(mockPool));

// Mock notification service
const mockNotificationService = {
  sendNotification: jest.fn(),
  getNotificationHistory: jest.fn(),
  getNotificationStats: jest.fn(),
  processPendingNotifications: jest.fn(),
  retryFailedNotifications: jest.fn(),
  createTemplate: jest.fn(),
  updateTemplate: jest.fn(),
  getTemplate: jest.fn(),
  getTemplates: jest.fn(),
  deleteTemplate: jest.fn(),
  getNotificationPreferences: jest.fn(),
  updateNotificationPreferences: jest.fn(),
  createDefaultPreferences: jest.fn()
};

// Mock the NotificationController constructor
jest.mock('../controllers/notification.controller', () => {
  return {
    NotificationController: jest.fn().mockImplementation(() => ({
      sendTestNotification: async (req: any, res: any) => {
        try {
          const { type, recipient, templateData } = req.body;
          const result = await mockNotificationService.sendNotification(
            type,
            recipient,
            templateData || {},
            req.tenantId,
            req.user?.id
          );
          res.status(201).json({ message: 'Test notification sent successfully', notification: result });
        } catch (error) {
          res.status(500).json({ error: 'Failed to send test notification' });
        }
      },
      getNotificationHistory: async (req: any, res: any) => {
        try {
          const { recipient, limit } = req.query;
          const notifications = await mockNotificationService.getNotificationHistory(
            req.tenantId,
            recipient,
            limit ? parseInt(limit, 10) : undefined
          );
          res.json({ notifications });
        } catch (error) {
          res.status(500).json({ error: 'Failed to get notification history' });
        }
      },
      getNotificationStats: async (req: any, res: any) => {
        try {
          const { days } = req.query;
          const stats = await mockNotificationService.getNotificationStats(
            req.tenantId,
            days ? parseInt(days, 10) : undefined
          );
          res.json({ stats });
        } catch (error) {
          res.status(500).json({ error: 'Failed to get notification stats' });
        }
      },
      processPendingNotifications: async (req: any, res: any) => {
        try {
          await mockNotificationService.processPendingNotifications(req.tenantId);
          res.json({ message: 'Pending notifications processed successfully' });
        } catch (error) {
          res.status(500).json({ error: 'Failed to process pending notifications' });
        }
      },
      retryFailedNotifications: async (req: any, res: any) => {
        try {
          await mockNotificationService.retryFailedNotifications(req.tenantId);
          res.json({ message: 'Failed notifications retry initiated' });
        } catch (error) {
          res.status(500).json({ error: 'Failed to retry failed notifications' });
        }
      },
      createTemplate: async (req: any, res: any) => {
        try {
          const templateData = req.body;
          if (!templateData.name || !templateData.type || !templateData.subject || 
              !templateData.htmlContent || !templateData.textContent) {
            res.status(400).json({ error: 'Missing required template fields' });
            return;
          }
          const template = await mockNotificationService.createTemplate(templateData, req.tenantId);
          res.status(201).json({ message: 'Template created successfully', template });
        } catch (error) {
          res.status(500).json({ error: 'Failed to create template' });
        }
      },
      updateTemplate: async (req: any, res: any) => {
        try {
          const { id } = req.params;
          const updateData = req.body;
          const template = await mockNotificationService.updateTemplate(id, updateData, req.tenantId);
          res.json({ message: 'Template updated successfully', template });
        } catch (error) {
          res.status(500).json({ error: 'Failed to update template' });
        }
      },
      getTemplate: async (req: any, res: any) => {
        try {
          const { id } = req.params;
          const template = await mockNotificationService.getTemplate(id, req.tenantId);
          if (!template) {
            res.status(404).json({ error: 'Template not found' });
            return;
          }
          res.json({ template });
        } catch (error) {
          res.status(500).json({ error: 'Failed to get template' });
        }
      },
      getTemplates: async (req: any, res: any) => {
        try {
          const templates = await mockNotificationService.getTemplates(req.tenantId);
          res.json({ templates });
        } catch (error) {
          res.status(500).json({ error: 'Failed to get templates' });
        }
      },
      deleteTemplate: async (req: any, res: any) => {
        try {
          const { id } = req.params;
          const deleted = await mockNotificationService.deleteTemplate(id, req.tenantId);
          if (!deleted) {
            res.status(404).json({ error: 'Template not found' });
            return;
          }
          res.json({ message: 'Template deleted successfully' });
        } catch (error) {
          res.status(500).json({ error: 'Failed to delete template' });
        }
      },
      getNotificationPreferences: async (req: any, res: any) => {
        try {
          let preferences = await mockNotificationService.getNotificationPreferences(req.user?.id, req.tenantId);
          if (!preferences) {
            preferences = await mockNotificationService.createDefaultPreferences(req.user?.id, req.tenantId);
          }
          res.json({ preferences });
        } catch (error) {
          res.status(500).json({ error: 'Failed to get notification preferences' });
        }
      },
      updateNotificationPreferences: async (req: any, res: any) => {
        try {
          const updateData = req.body;
          const preferences = await mockNotificationService.updateNotificationPreferences(
            req.user?.id,
            updateData,
            req.tenantId
          );
          res.json({ message: 'Notification preferences updated successfully', preferences });
        } catch (error) {
          res.status(500).json({ error: 'Failed to update notification preferences' });
        }
      }
    }))
  };
});

describe('Notification API', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('POST /api/notifications/test', () => {
    it('should send test notification successfully', async () => {
      const mockNotification = {
        id: 'notification-id',
        type: NotificationType.ORDER_CONFIRMATION,
        recipient: 'test@example.com',
        status: 'sent'
      };

      mockNotificationService.sendNotification.mockResolvedValue(mockNotification);

      const response = await request(app)
        .post('/api/notifications/test')
        .send({
          type: NotificationType.ORDER_CONFIRMATION,
          recipient: 'test@example.com',
          templateData: { customerName: 'John Doe' }
        });

      expect(response.status).toBe(201);
      expect(response.body.message).toBe('Test notification sent successfully');
      expect(response.body.notification).toEqual(mockNotification);
      expect(mockNotificationService.sendNotification).toHaveBeenCalledWith(
        NotificationType.ORDER_CONFIRMATION,
        'test@example.com',
        { customerName: 'John Doe' },
        'test-tenant-id',
        'test-user-id'
      );
    });

    it('should return 400 if required fields are missing', async () => {
      const response = await request(app)
        .post('/api/notifications/test')
        .send({
          type: NotificationType.ORDER_CONFIRMATION
          // missing recipient
        });

      expect(response.status).toBe(400);
      expect(response.body.error).toBe('Type and recipient are required');
    });
  });

  describe('GET /api/notifications/history', () => {
    it('should return notification history', async () => {
      const mockNotifications = [
        {
          id: 'notification-1',
          type: NotificationType.ORDER_CONFIRMATION,
          recipient: 'test@example.com',
          status: 'sent',
          createdAt: new Date()
        },
        {
          id: 'notification-2',
          type: NotificationType.LOW_STOCK_ALERT,
          recipient: 'manager@bakery.com',
          status: 'sent',
          createdAt: new Date()
        }
      ];

      mockNotificationService.getNotificationHistory.mockResolvedValue(mockNotifications);

      const response = await request(app)
        .get('/api/notifications/history')
        .query({ limit: 10 });

      expect(response.status).toBe(200);
      expect(response.body.notifications).toEqual(mockNotifications);
      expect(mockNotificationService.getNotificationHistory).toHaveBeenCalledWith(
        'test-tenant-id',
        undefined,
        10
      );
    });

    it('should filter by recipient', async () => {
      const mockNotifications = [
        {
          id: 'notification-1',
          recipient: 'test@example.com',
          status: 'sent'
        }
      ];

      mockNotificationService.getNotificationHistory.mockResolvedValue(mockNotifications);

      const response = await request(app)
        .get('/api/notifications/history')
        .query({ recipient: 'test@example.com' });

      expect(response.status).toBe(200);
      expect(mockNotificationService.getNotificationHistory).toHaveBeenCalledWith(
        'test-tenant-id',
        'test@example.com',
        undefined
      );
    });
  });

  describe('GET /api/notifications/stats', () => {
    it('should return notification statistics', async () => {
      const mockStats = {
        totalSent: 100,
        totalFailed: 5,
        successRate: 95,
        byType: {
          [NotificationType.ORDER_CONFIRMATION]: 50,
          [NotificationType.LOW_STOCK_ALERT]: 30
        }
      };

      mockNotificationService.getNotificationStats.mockResolvedValue(mockStats);

      const response = await request(app)
        .get('/api/notifications/stats')
        .query({ days: 30 });

      expect(response.status).toBe(200);
      expect(response.body.stats).toEqual(mockStats);
      expect(mockNotificationService.getNotificationStats).toHaveBeenCalledWith(
        'test-tenant-id',
        30
      );
    });
  });

  describe('POST /api/notifications/process-pending', () => {
    it('should process pending notifications', async () => {
      mockNotificationService.processPendingNotifications.mockResolvedValue(undefined);

      const response = await request(app)
        .post('/api/notifications/process-pending');

      expect(response.status).toBe(200);
      expect(response.body.message).toBe('Pending notifications processed successfully');
      expect(mockNotificationService.processPendingNotifications).toHaveBeenCalledWith('test-tenant-id');
    });
  });

  describe('Template Management', () => {
    describe('POST /api/notifications/templates', () => {
      it('should create notification template', async () => {
        const templateData = {
          name: 'Order Confirmation',
          type: NotificationType.ORDER_CONFIRMATION,
          subject: 'Your order is confirmed',
          htmlContent: '<h1>Order Confirmed</h1>',
          textContent: 'Order Confirmed',
          variables: ['customerName', 'orderNumber']
        };

        const mockTemplate = {
          id: 'template-id',
          ...templateData,
          isActive: true
        };

        mockNotificationService.createTemplate.mockResolvedValue(mockTemplate);

        const response = await request(app)
          .post('/api/notifications/templates')
          .send(templateData);

        expect(response.status).toBe(201);
        expect(response.body.message).toBe('Template created successfully');
        expect(response.body.template).toEqual(mockTemplate);
      });

      it('should return 400 if required fields are missing', async () => {
        const response = await request(app)
          .post('/api/notifications/templates')
          .send({
            name: 'Order Confirmation',
            type: NotificationType.ORDER_CONFIRMATION
            // missing subject, htmlContent, textContent
          });

        expect(response.status).toBe(400);
        expect(response.body.error).toBe('Missing required template fields');
      });
    });

    describe('GET /api/notifications/templates', () => {
      it('should return all templates', async () => {
        const mockTemplates = [
          {
            id: 'template-1',
            name: 'Order Confirmation',
            type: NotificationType.ORDER_CONFIRMATION,
            isActive: true
          },
          {
            id: 'template-2',
            name: 'Low Stock Alert',
            type: NotificationType.LOW_STOCK_ALERT,
            isActive: true
          }
        ];

        mockNotificationService.getTemplates.mockResolvedValue(mockTemplates);

        const response = await request(app)
          .get('/api/notifications/templates');

        expect(response.status).toBe(200);
        expect(response.body.templates).toEqual(mockTemplates);
      });
    });

    describe('GET /api/notifications/templates/:id', () => {
      it('should return specific template', async () => {
        const mockTemplate = {
          id: 'template-id',
          name: 'Order Confirmation',
          type: NotificationType.ORDER_CONFIRMATION,
          isActive: true
        };

        mockNotificationService.getTemplate.mockResolvedValue(mockTemplate);

        const response = await request(app)
          .get('/api/notifications/templates/template-id');

        expect(response.status).toBe(200);
        expect(response.body.template).toEqual(mockTemplate);
      });

      it('should return 404 if template not found', async () => {
        mockNotificationService.getTemplate.mockResolvedValue(null);

        const response = await request(app)
          .get('/api/notifications/templates/nonexistent-id');

        expect(response.status).toBe(404);
        expect(response.body.error).toBe('Template not found');
      });
    });
  });

  describe('Preferences Management', () => {
    describe('GET /api/notifications/preferences', () => {
      it('should return user preferences', async () => {
        const mockPreferences = {
          id: 'preferences-id',
          userId: 'test-user-id',
          emailNotifications: true,
          lowStockAlerts: true,
          orderUpdates: true
        };

        mockNotificationService.getNotificationPreferences.mockResolvedValue(mockPreferences);

        const response = await request(app)
          .get('/api/notifications/preferences');

        expect(response.status).toBe(200);
        expect(response.body.preferences).toEqual(mockPreferences);
      });

      it('should create default preferences if none exist', async () => {
        const mockDefaultPreferences = {
          id: 'preferences-id',
          userId: 'test-user-id',
          emailNotifications: true,
          lowStockAlerts: true,
          orderUpdates: true
        };

        mockNotificationService.getNotificationPreferences.mockResolvedValue(null);
        mockNotificationService.createDefaultPreferences.mockResolvedValue(mockDefaultPreferences);

        const response = await request(app)
          .get('/api/notifications/preferences');

        expect(response.status).toBe(200);
        expect(response.body.preferences).toEqual(mockDefaultPreferences);
        expect(mockNotificationService.createDefaultPreferences).toHaveBeenCalledWith(
          'test-user-id',
          'test-tenant-id'
        );
      });
    });

    describe('PUT /api/notifications/preferences', () => {
      it('should update notification preferences', async () => {
        const updateData = {
          lowStockAlerts: false,
          orderUpdates: true
        };

        const mockUpdatedPreferences = {
          id: 'preferences-id',
          userId: 'test-user-id',
          emailNotifications: true,
          lowStockAlerts: false,
          orderUpdates: true
        };

        mockNotificationService.updateNotificationPreferences.mockResolvedValue(mockUpdatedPreferences);

        const response = await request(app)
          .put('/api/notifications/preferences')
          .send(updateData);

        expect(response.status).toBe(200);
        expect(response.body.message).toBe('Notification preferences updated successfully');
        expect(response.body.preferences).toEqual(mockUpdatedPreferences);
        expect(mockNotificationService.updateNotificationPreferences).toHaveBeenCalledWith(
          'test-user-id',
          updateData,
          'test-tenant-id'
        );
      });
    });
  });
});