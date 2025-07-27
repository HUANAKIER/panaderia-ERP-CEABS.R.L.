import { BaseEntity } from './common';

export interface NotificationTemplate extends BaseEntity {
  tenantId: string;
  name: string;
  type: NotificationType;
  subject: string;
  htmlContent: string;
  textContent: string;
  variables: string[]; // List of template variables like {{customerName}}, {{orderTotal}}
  isActive: boolean;
}

export interface Notification extends BaseEntity {
  tenantId: string;
  userId?: string; // Optional - for user-specific notifications
  type: NotificationType;
  channel: NotificationChannel;
  recipient: string; // Email address, phone number, etc.
  subject: string;
  content: string;
  status: NotificationStatus;
  scheduledAt?: Date;
  sentAt?: Date;
  failureReason?: string;
  retryCount: number;
  maxRetries: number;
  metadata?: Record<string, any>; // Additional data like orderId, customerId, etc.
}

export interface NotificationPreferences extends BaseEntity {
  tenantId: string;
  userId: string;
  emailNotifications: boolean;
  smsNotifications: boolean;
  pushNotifications: boolean;
  lowStockAlerts: boolean;
  orderUpdates: boolean;
  promotionalEmails: boolean;
  systemNotifications: boolean;
  frequency: NotificationFrequency;
}

export enum NotificationType {
  ORDER_CONFIRMATION = 'order_confirmation',
  ORDER_STATUS_UPDATE = 'order_status_update',
  ORDER_READY = 'order_ready',
  ORDER_DELIVERED = 'order_delivered',
  LOW_STOCK_ALERT = 'low_stock_alert',
  PAYMENT_CONFIRMATION = 'payment_confirmation',
  PAYMENT_FAILED = 'payment_failed',
  PROMOTIONAL = 'promotional',
  SYSTEM_ALERT = 'system_alert',
  PRODUCTION_REMINDER = 'production_reminder',
  DELIVERY_REMINDER = 'delivery_reminder'
}

export enum NotificationChannel {
  EMAIL = 'email',
  SMS = 'sms',
  PUSH = 'push',
  IN_APP = 'in_app'
}

export enum NotificationStatus {
  PENDING = 'pending',
  SCHEDULED = 'scheduled',
  SENT = 'sent',
  FAILED = 'failed',
  CANCELLED = 'cancelled'
}

export enum NotificationFrequency {
  IMMEDIATE = 'immediate',
  HOURLY = 'hourly',
  DAILY = 'daily',
  WEEKLY = 'weekly'
}

// Request/Response types
export interface CreateNotificationRequest {
  type: NotificationType;
  channel: NotificationChannel;
  recipient: string;
  templateId?: string;
  templateData?: Record<string, any>;
  scheduledAt?: Date;
  metadata?: Record<string, any>;
}

export interface CreateNotificationTemplateRequest {
  name: string;
  type: NotificationType;
  subject: string;
  htmlContent: string;
  textContent: string;
  variables: string[];
}

export interface UpdateNotificationTemplateRequest {
  name?: string;
  subject?: string;
  htmlContent?: string;
  textContent?: string;
  variables?: string[];
  isActive?: boolean;
}

export interface UpdateNotificationPreferencesRequest {
  emailNotifications?: boolean;
  smsNotifications?: boolean;
  pushNotifications?: boolean;
  lowStockAlerts?: boolean;
  orderUpdates?: boolean;
  promotionalEmails?: boolean;
  systemNotifications?: boolean;
  frequency?: NotificationFrequency;
}

export interface NotificationStats {
  totalSent: number;
  totalFailed: number;
  successRate: number;
  byType: Record<NotificationType, number>;
  byChannel: Record<NotificationChannel, number>;
}

// Email template rendering context
export interface EmailTemplateContext {
  customerName?: string;
  customerEmail?: string;
  orderNumber?: string;
  orderTotal?: string;
  orderStatus?: string;
  statusMessage?: string;
  orderItems?: Array<{
    name: string;
    quantity: number;
    price: string;
  }>;
  deliveryDate?: string;
  deliveryAddress?: string;
  businessName?: string;
  businessEmail?: string;
  businessPhone?: string;
  inventoryItem?: string;
  currentStock?: number;
  minimumThreshold?: number;
  orderCount?: number;
  productionDate?: string;
  orders?: Array<{
    orderNumber: string;
    customerName: string;
    deliveryDate: string;
  }>;
  [key: string]: any;
}

// Notification queue job
export interface NotificationJob {
  id: string;
  notificationId: string;
  tenantId: string;
  type: NotificationType;
  channel: NotificationChannel;
  recipient: string;
  subject: string;
  content: string;
  scheduledAt: Date;
  retryCount: number;
  maxRetries: number;
  metadata?: Record<string, any>;
}