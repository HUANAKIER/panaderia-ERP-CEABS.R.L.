import { Router } from 'express';
import { Pool } from 'pg';
import { NotificationController } from '../controllers/notification.controller';
import { createAuthMiddleware } from '../middleware/auth.middleware';
import { AuthService } from '../services/auth.service';

const router = Router();

// Create notification controller
const createNotificationRoutes = (pool: Pool) => {
  const notificationController = new NotificationController(pool);
  const authService = new AuthService(pool);
  const authenticate = createAuthMiddleware(authService);

  // Apply authentication middleware to all routes
  router.use(authenticate);

  // Notification management routes
  router.post('/test', notificationController.sendTestNotification);
  router.get('/history', notificationController.getNotificationHistory);
  router.get('/stats', notificationController.getNotificationStats);
  router.post('/process-pending', notificationController.processPendingNotifications);
  router.post('/retry-failed', notificationController.retryFailedNotifications);

  // Template management routes
  router.post('/templates', notificationController.createTemplate);
  router.post('/templates/defaults', notificationController.createDefaultTemplates);
  router.get('/templates', notificationController.getTemplates);
  router.get('/templates/:id', notificationController.getTemplate);
  router.put('/templates/:id', notificationController.updateTemplate);
  router.delete('/templates/:id', notificationController.deleteTemplate);

  // Preferences management routes
  router.get('/preferences', notificationController.getNotificationPreferences);
  router.put('/preferences', notificationController.updateNotificationPreferences);

  // Automation routes
  router.post('/automation/process-all', notificationController.processAutomatedNotifications);
  router.post('/automation/low-stock-alerts', notificationController.sendLowStockAlerts);
  router.post('/automation/delivery-reminders', notificationController.sendDeliveryReminders);
  router.post('/automation/production-reminders', notificationController.sendProductionReminders);
  router.post('/automation/order-status-update', notificationController.sendOrderStatusUpdate);
  router.post('/automation/order-confirmation', notificationController.sendOrderConfirmation);

  return router;
};

export default createNotificationRoutes;