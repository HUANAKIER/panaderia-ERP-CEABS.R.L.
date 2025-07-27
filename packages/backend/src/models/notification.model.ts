import { Pool } from 'pg';
import { BaseModel } from './base.model';
import {
  Notification,
  NotificationTemplate,
  NotificationPreferences,
  NotificationType,
  NotificationChannel,
  NotificationStatus,
  NotificationFrequency,
  CreateNotificationRequest,
  CreateNotificationTemplateRequest,
  UpdateNotificationTemplateRequest,
  UpdateNotificationPreferencesRequest
} from '@bakery-crm-erp/shared';

export class NotificationModel extends BaseModel<Notification> {
  constructor(pool: Pool) {
    super('notifications', pool);
  }

  protected mapRowToEntity(row: any): Notification {
    return {
      id: row.id,
      tenantId: row.tenant_id,
      userId: row.user_id,
      type: row.type as NotificationType,
      channel: row.channel as NotificationChannel,
      recipient: row.recipient,
      subject: row.subject,
      content: row.content,
      status: row.status as NotificationStatus,
      scheduledAt: row.scheduled_at,
      sentAt: row.sent_at,
      failureReason: row.failure_reason,
      retryCount: row.retry_count,
      maxRetries: row.max_retries,
      metadata: row.metadata || {},
      createdAt: row.created_at,
      updatedAt: row.updated_at
    };
  }

  async createNotification(
    data: CreateNotificationRequest,
    tenantId: string,
    userId?: string
  ): Promise<Notification> {
    const notificationData = {
      tenant_id: tenantId,
      user_id: userId,
      type: data.type,
      channel: data.channel,
      recipient: data.recipient,
      subject: '', // Will be set from template or provided
      content: '', // Will be set from template or provided
      status: NotificationStatus.PENDING,
      scheduled_at: data.scheduledAt,
      retry_count: 0,
      max_retries: 3,
      metadata: data.metadata || {}
    };

    return this.create(notificationData, tenantId);
  }

  async updateNotificationStatus(
    id: string,
    status: NotificationStatus,
    tenantId: string,
    failureReason?: string
  ): Promise<Notification> {
    const updateData: any = {
      status,
      updated_at: new Date()
    };

    if (status === NotificationStatus.SENT) {
      updateData.sent_at = new Date();
    }

    if (failureReason) {
      updateData.failure_reason = failureReason;
    }

    return this.update(id, updateData, tenantId);
  }

  async incrementRetryCount(id: string, tenantId: string): Promise<Notification> {
    const client = await this.pool.connect();
    
    try {
      await client.query('SET LOCAL app.current_tenant_id TO $1', [tenantId]);
      
      const result = await client.query(
        `UPDATE notifications 
         SET retry_count = retry_count + 1, updated_at = CURRENT_TIMESTAMP
         WHERE id = $1 
         RETURNING *`,
        [id]
      );

      if (result.rows.length === 0) {
        throw new Error(`Notification with ID ${id} not found`);
      }

      return this.mapRowToEntity(result.rows[0]);
    } finally {
      client.release();
    }
  }

  async getPendingNotifications(tenantId: string, limit = 100): Promise<Notification[]> {
    return this.executeQuery(
      `SELECT * FROM notifications 
       WHERE status = $1 
       AND (scheduled_at IS NULL OR scheduled_at <= CURRENT_TIMESTAMP)
       ORDER BY created_at ASC 
       LIMIT $2`,
      [NotificationStatus.PENDING, limit],
      tenantId
    );
  }

  async getFailedNotificationsForRetry(tenantId: string, limit = 50): Promise<Notification[]> {
    return this.executeQuery(
      `SELECT * FROM notifications 
       WHERE status = $1 
       AND retry_count < max_retries
       AND created_at > CURRENT_TIMESTAMP - INTERVAL '24 hours'
       ORDER BY created_at ASC 
       LIMIT $2`,
      [NotificationStatus.FAILED, limit],
      tenantId
    );
  }

  async getNotificationsByRecipient(
    recipient: string,
    tenantId: string,
    limit = 50
  ): Promise<Notification[]> {
    return this.findAll(
      {
        filters: { recipient },
        pagination: { page: 1, limit },
        sortBy: 'created_at',
        sortDirection: 'desc'
      },
      tenantId
    );
  }

  async getNotificationStats(tenantId: string, days = 30): Promise<any> {
    const client = await this.pool.connect();
    
    try {
      await client.query('SET LOCAL app.current_tenant_id TO $1', [tenantId]);
      
      const result = await client.query(
        `SELECT 
           COUNT(*) as total_notifications,
           COUNT(CASE WHEN status = 'sent' THEN 1 END) as total_sent,
           COUNT(CASE WHEN status = 'failed' THEN 1 END) as total_failed,
           type,
           channel
         FROM notifications 
         WHERE created_at >= CURRENT_TIMESTAMP - INTERVAL '${days} days'
         GROUP BY type, channel`,
        []
      );

      return result.rows;
    } finally {
      client.release();
    }
  }
}

export class NotificationTemplateModel extends BaseModel<NotificationTemplate> {
  constructor(pool: Pool) {
    super('notification_templates', pool);
  }

  protected mapRowToEntity(row: any): NotificationTemplate {
    return {
      id: row.id,
      tenantId: row.tenant_id,
      name: row.name,
      type: row.type as NotificationType,
      subject: row.subject,
      htmlContent: row.html_content,
      textContent: row.text_content,
      variables: row.variables || [],
      isActive: row.is_active,
      createdAt: row.created_at,
      updatedAt: row.updated_at
    };
  }

  async createTemplate(
    data: CreateNotificationTemplateRequest,
    tenantId: string
  ): Promise<NotificationTemplate> {
    const templateData = {
      tenant_id: tenantId,
      name: data.name,
      type: data.type,
      subject: data.subject,
      html_content: data.htmlContent,
      text_content: data.textContent,
      variables: data.variables,
      is_active: true
    };

    return this.create(templateData, tenantId);
  }

  async updateTemplate(
    id: string,
    data: UpdateNotificationTemplateRequest,
    tenantId: string
  ): Promise<NotificationTemplate> {
    const updateData: any = {};

    if (data.name !== undefined) updateData.name = data.name;
    if (data.subject !== undefined) updateData.subject = data.subject;
    if (data.htmlContent !== undefined) updateData.html_content = data.htmlContent;
    if (data.textContent !== undefined) updateData.text_content = data.textContent;
    if (data.variables !== undefined) updateData.variables = data.variables;
    if (data.isActive !== undefined) updateData.is_active = data.isActive;

    return this.update(id, updateData, tenantId);
  }

  async getTemplateByType(
    type: NotificationType,
    tenantId: string
  ): Promise<NotificationTemplate | null> {
    const templates = await this.findAll(
      {
        filters: { type, is_active: true },
        pagination: { page: 1, limit: 1 }
      },
      tenantId
    );

    return templates.length > 0 ? templates[0] : null;
  }

  async getActiveTemplates(tenantId: string): Promise<NotificationTemplate[]> {
    return this.findAll(
      {
        filters: { is_active: true },
        sortBy: 'name',
        sortDirection: 'asc'
      },
      tenantId
    );
  }
}

export class NotificationPreferencesModel extends BaseModel<NotificationPreferences> {
  constructor(pool: Pool) {
    super('notification_preferences', pool);
  }

  protected mapRowToEntity(row: any): NotificationPreferences {
    return {
      id: row.id,
      tenantId: row.tenant_id,
      userId: row.user_id,
      emailNotifications: row.email_notifications,
      smsNotifications: row.sms_notifications,
      pushNotifications: row.push_notifications,
      lowStockAlerts: row.low_stock_alerts,
      orderUpdates: row.order_updates,
      promotionalEmails: row.promotional_emails,
      systemNotifications: row.system_notifications,
      frequency: row.frequency as NotificationFrequency,
      createdAt: row.created_at,
      updatedAt: row.updated_at
    };
  }

  async getPreferencesByUserId(
    userId: string,
    tenantId: string
  ): Promise<NotificationPreferences | null> {
    const preferences = await this.findAll(
      {
        filters: { user_id: userId },
        pagination: { page: 1, limit: 1 }
      },
      tenantId
    );

    return preferences.length > 0 ? preferences[0] : null;
  }

  async createDefaultPreferences(
    userId: string,
    tenantId: string
  ): Promise<NotificationPreferences> {
    const defaultData = {
      tenant_id: tenantId,
      user_id: userId,
      email_notifications: true,
      sms_notifications: false,
      push_notifications: true,
      low_stock_alerts: true,
      order_updates: true,
      promotional_emails: true,
      system_notifications: true,
      frequency: NotificationFrequency.IMMEDIATE
    };

    return this.create(defaultData, tenantId);
  }

  async updatePreferences(
    userId: string,
    data: UpdateNotificationPreferencesRequest,
    tenantId: string
  ): Promise<NotificationPreferences> {
    const existing = await this.getPreferencesByUserId(userId, tenantId);
    
    if (!existing) {
      // Create default preferences first
      await this.createDefaultPreferences(userId, tenantId);
      const newPrefs = await this.getPreferencesByUserId(userId, tenantId);
      if (!newPrefs) {
        throw new Error('Failed to create notification preferences');
      }
      return this.updatePreferences(userId, data, tenantId);
    }

    const updateData: any = {};
    
    if (data.emailNotifications !== undefined) updateData.email_notifications = data.emailNotifications;
    if (data.smsNotifications !== undefined) updateData.sms_notifications = data.smsNotifications;
    if (data.pushNotifications !== undefined) updateData.push_notifications = data.pushNotifications;
    if (data.lowStockAlerts !== undefined) updateData.low_stock_alerts = data.lowStockAlerts;
    if (data.orderUpdates !== undefined) updateData.order_updates = data.orderUpdates;
    if (data.promotionalEmails !== undefined) updateData.promotional_emails = data.promotionalEmails;
    if (data.systemNotifications !== undefined) updateData.system_notifications = data.systemNotifications;
    if (data.frequency !== undefined) updateData.frequency = data.frequency;

    return this.update(existing.id, updateData, tenantId);
  }
}