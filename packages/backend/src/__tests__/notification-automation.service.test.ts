import { Pool } from 'pg';
import { NotificationAutomationService } from '../services/notification-automation.service';
import { NotificationService } from '../services/notification.service';
import { InventoryService } from '../services/inventory.service';
import { OrderService } from '../services/order.service';
import { UserModel } from '../models/user.model';
import {
  NotificationType,
  OrderStatus,
  InventoryItem,
  Order,
  User
} from '@bakery-crm-erp/shared';
import { it } from 'node:test';
import { describe } from 'node:test';
import { it } from 'node:test';
import { it } from 'node:test';
import { describe } from 'node:test';
import { it } from 'node:test';
import { it } from 'node:test';
import { describe } from 'node:test';
import { beforeEach } from 'node:test';
import { describe } from 'node:test';

// Mock dependencies
jest.mock('../services/notification.service');
jest.mock('../services/inventory.service');
jest.mock('../services/order.service');
jest.mock('../models/user.model');

const mockPool = {} as Pool;

const mockNotificationService = {
  sendLowStockAlert: jest.fn(),
  sendOrderStatusUpdate: jest.fn(),
  sendOrderConfirmation: jest.fn(),
  sendNotification: jest.fn()
} as any;

const mockInventoryService = {
  getLowStockItems: jest.fn()
} as any;

const mockOrderService = {
  getOrder: jest.fn(),
  getOrdersByDateRange: jest.fn()
} as any;

const mockUserModel = {
  findAll: jest.fn()
} as any;

describe('NotificationAutomationService', () => {
  let automationService: NotificationAutomationService;
  const tenantId = 'test-tenant-id';
  const userId = 'test-user-id';

  beforeEach(() => {
    jest.clearAllMocks();
    automationService = new NotificationAutomationService(
      mockPool,
      mockNotificationService,
      mockInventoryService,
      mockOrderService
    );
    
    // Mock the user model
    (automationService as any).userModel = mockUserModel;
  });

  describe('checkAndSendLowStockAlerts', () => {
    it('should send low stock alerts to managers and owners', async () => {
      const mockLowStockItems: InventoryItem[] = [
        {
          id: 'item-1',
          tenantId,
          name: 'Flour',
          category: 'Ingredients',
          currentStock: 5,
          minimumThreshold: 10,
          unit: 'kg',
          unitCost: 2.50,
          allergens: [],
          tags: [],
          createdAt: new Date(),
          updatedAt: new Date()
        }
      ];

      const mockUsers: User[] = [
        {
          id: 'user-1',
          tenantId,
          email: 'owner@bakery.com',
          firstName: 'John',
          lastName: 'Owner',
          role: 'owner',
          permissions: [],
          isActive: true,
          createdAt: new Date(),
          updatedAt: new Date()
        }
      ];

      mockInventoryService.getLowStockItems.mockResolvedValue(mockLowStockItems);
      mockUserModel.findAll.mockResolvedValue(mockUsers);
      mockNotificationService.sendLowStockAlert.mockResolvedValue({});

      await automationService.checkAndSendLowStockAlerts(tenantId);

      expect(mockInventoryService.getLowStockItems).toHaveBeenCalledWith(tenantId);
      expect(mockUserModel.findAll).toHaveBeenCalledWith(
        {
          filters: {
            role: ['owner', 'manager']
          }
        },
        tenantId
      );

      expect(mockNotificationService.sendLowStockAlert).toHaveBeenCalledWith(
        'owner@bakery.com',
        {
          inventoryItem: 'Flour',
          currentStock: 5,
          minimumThreshold: 10
        },
        tenantId,
        'user-1'
      );
    });

    it('should handle no low stock items', async () => {
      mockInventoryService.getLowStockItems.mockResolvedValue([]);

      await automationService.checkAndSendLowStockAlerts(tenantId);

      expect(mockInventoryService.getLowStockItems).toHaveBeenCalledWith(tenantId);
      expect(mockUserModel.findAll).not.toHaveBeenCalled();
      expect(mockNotificationService.sendLowStockAlert).not.toHaveBeenCalled();
    });
  });

  describe('sendOrderStatusUpdate', () => {
    it('should send order status update notification', async () => {
      const mockOrder = {
        id: 'order-1',
        tenantId,
        customerId: 'customer-1',
        customerName: 'John Doe',
        status: OrderStatus.CONFIRMED,
        items: [],
        totalAmount: 25.00,
        deliveryDate: new Date(),
        paymentStatus: 'pending',
        isCustomOrder: false,
        createdAt: new Date(),
        updatedAt: new Date(),
        customer: {
          id: 'customer-1',
          name: 'John Doe',
          email: 'john@example.com'
        },
        orderNumber: 'ORD-001'
      };

      mockOrderService.getOrder.mockResolvedValue(mockOrder);
      mockNotificationService.sendOrderStatusUpdate.mockResolvedValue({});

      await automationService.sendOrderStatusUpdate(
        'order-1',
        OrderStatus.IN_PRODUCTION,
        tenantId,
        userId
      );

      expect(mockOrderService.getOrder).toHaveBeenCalledWith('order-1', tenantId);
      expect(mockNotificationService.sendOrderStatusUpdate).toHaveBeenCalledWith(
        'john@example.com',
        {
          customerName: 'John Doe',
          orderNumber: 'ORD-001',
          orderStatus: OrderStatus.IN_PRODUCTION,
          statusMessage: 'Your order is currently being prepared in our kitchen.',
          businessName: 'Your Bakery'
        },
        tenantId,
        userId
      );
    });

    it('should handle order not found', async () => {
      mockOrderService.getOrder.mockResolvedValue(null);

      await expect(
        automationService.sendOrderStatusUpdate('nonexistent-order', OrderStatus.CONFIRMED, tenantId)
      ).rejects.toThrow('Order with ID nonexistent-order not found');
    });
  });

  describe('processAutomatedNotifications', () => {
    it('should process all automated notifications', async () => {
      const checkLowStockSpy = jest.spyOn(automationService, 'checkAndSendLowStockAlerts').mockResolvedValue();
      const deliveryRemindersSpy = jest.spyOn(automationService, 'sendDeliveryReminders').mockResolvedValue();
      const productionRemindersSpy = jest.spyOn(automationService, 'sendProductionReminders').mockResolvedValue();

      await automationService.processAutomatedNotifications(tenantId);

      expect(checkLowStockSpy).toHaveBeenCalledWith(tenantId);
      expect(deliveryRemindersSpy).toHaveBeenCalledWith(tenantId);
      expect(productionRemindersSpy).toHaveBeenCalledWith(tenantId);
    });
  });
});