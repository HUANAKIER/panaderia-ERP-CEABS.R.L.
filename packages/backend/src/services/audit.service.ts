import { Pool } from 'pg';
import { createLogger } from '../utils/logger';

const logger = createLogger('AuditService');

export interface AuditLog {
  id?: string;
  tenantId: string;
  userId?: string;
  action: string;
  resource: string;
  resourceId?: string;
  oldValues?: any;
  newValues?: any;
  sourceIp: string;
  userAgent?: string;
  sessionId?: string;
  success: boolean;
  errorMessage?: string;
  metadata?: any;
  createdAt: Date;
}

export interface DataAccessLog {
  id?: string;
  tenantId: string;
  userId: string;
  resource: string;
  resourceId: string;
  accessType: DataAccessType;
  fieldsAccessed?: string[];
  sourceIp: string;
  userAgent?: string;
  purpose?: string;
  createdAt: Date;
}

export enum DataAccessType {
  READ = 'read',
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  EXPORT = 'export'
}

/**
 * Service for comprehensive audit logging and compliance tracking
 */
export class AuditService {
  private pool: Pool;

  constructor(pool: Pool) {
    this.pool = pool;
  }

  /**
   * Log a user action for audit purposes
   * @param auditLog Audit log entry
   */
  async logAction(auditLog: Omit<AuditLog, 'id' | 'createdAt'>): Promise<void> {
    try {
      await this.pool.query(`
        INSERT INTO audit_logs (
          tenant_id, user_id, action, resource, resource_id, old_values,
          new_values, source_ip, user_agent, session_id, success,
          error_message, metadata, created_at
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, NOW())
      `, [
        auditLog.tenantId,
        auditLog.userId,
        auditLog.action,
        auditLog.resource,
        auditLog.resourceId,
        auditLog.oldValues ? JSON.stringify(auditLog.oldValues) : null,
        auditLog.newValues ? JSON.stringify(auditLog.newValues) : null,
        auditLog.sourceIp,
        auditLog.userAgent,
        auditLog.sessionId,
        auditLog.success,
        auditLog.errorMessage,
        auditLog.metadata ? JSON.stringify(auditLog.metadata) : null
      ]);

      logger.debug('Action logged', {
        action: auditLog.action,
        resource: auditLog.resource,
        userId: auditLog.userId,
        tenantId: auditLog.tenantId,
        success: auditLog.success
      });
    } catch (error) {
      logger.error('Failed to log action', { error, auditLog });
      // Don't throw error to avoid breaking the main operation
    }
  }

  /**
   * Log data access for compliance tracking
   * @param accessLog Data access log entry
   */
  async logDataAccess(accessLog: Omit<DataAccessLog, 'id' | 'createdAt'>): Promise<void> {
    try {
      await this.pool.query(`
        INSERT INTO data_access_logs (
          tenant_id, user_id, resource, resource_id, access_type,
          fields_accessed, source_ip, user_agent, purpose, created_at
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, NOW())
      `, [
        accessLog.tenantId,
        accessLog.userId,
        accessLog.resource,
        accessLog.resourceId,
        accessLog.accessType,
        accessLog.fieldsAccessed ? JSON.stringify(accessLog.fieldsAccessed) : null,
        accessLog.sourceIp,
        accessLog.userAgent,
        accessLog.purpose
      ]);

      logger.debug('Data access logged', {
        resource: accessLog.resource,
        accessType: accessLog.accessType,
        userId: accessLog.userId,
        tenantId: accessLog.tenantId
      });
    } catch (error) {
      logger.error('Failed to log data access', { error, accessLog });
      // Don't throw error to avoid breaking the main operation
    }
  }

  /**
   * Log user authentication events
   * @param userId User ID
   * @param tenantId Tenant ID
   * @param action Authentication action (login, logout, failed_login)
   * @param sourceIp Source IP address
   * @param userAgent User agent
   * @param success Whether the action was successful
   * @param errorMessage Error message if unsuccessful
   */
  async logAuthentication(
    userId: string | null,
    tenantId: string,
    action: string,
    sourceIp: string,
    userAgent?: string,
    success: boolean = true,
    errorMessage?: string
  ): Promise<void> {
    await this.logAction({
      tenantId,
      userId: userId || undefined,
      action,
      resource: 'authentication',
      sourceIp,
      userAgent,
      success,
      errorMessage
    });
  }

  /**
   * Log data export events for GDPR/CCPA compliance
   * @param userId User ID whose data was exported
   * @param tenantId Tenant ID
   * @param requestedBy User ID who requested the export
   * @param exportData Summary of exported data
   */
  async logDataExport(userId: string, tenantId: string, requestedBy: string, exportData: any): Promise<void> {
    await this.logAction({
      tenantId,
      userId: requestedBy,
      action: 'data_export',
      resource: 'user_data',
      resourceId: userId,
      metadata: {
        exportedDataTypes: Object.keys(exportData.data || {}),
        exportSize: JSON.stringify(exportData).length,
        exportDate: exportData.exportDate
      },
      sourceIp: '127.0.0.1', // System action
      success: true
    });
  }

  /**
   * Log data deletion events for GDPR/CCPA compliance
   * @param userId User ID whose data was deleted
   * @param tenantId Tenant ID
   * @param requestedBy User ID who requested the deletion
   * @param deletionSummary Summary of deleted data
   */
  async logDataDeletion(userId: string, tenantId: string, requestedBy: string, deletionSummary: any): Promise<void> {
    await this.logAction({
      tenantId,
      userId: requestedBy,
      action: 'data_deletion',
      resource: 'user_data',
      resourceId: userId,
      metadata: {
        deletedRecords: deletionSummary.deletedRecords,
        deletionReason: deletionSummary.reason,
        deletionDate: deletionSummary.deletionDate
      },
      sourceIp: '127.0.0.1', // System action
      success: true
    });
  }

  /**
   * Log permission changes
   * @param targetUserId User whose permissions were changed
   * @param tenantId Tenant ID
   * @param changedBy User who made the change
   * @param oldPermissions Old permissions
   * @param newPermissions New permissions
   * @param sourceIp Source IP address
   * @param userAgent User agent
   */
  async logPermissionChange(
    targetUserId: string,
    tenantId: string,
    changedBy: string,
    oldPermissions: any,
    newPermissions: any,
    sourceIp: string,
    userAgent?: string
  ): Promise<void> {
    await this.logAction({
      tenantId,
      userId: changedBy,
      action: 'permission_change',
      resource: 'user_permissions',
      resourceId: targetUserId,
      oldValues: oldPermissions,
      newValues: newPermissions,
      sourceIp,
      userAgent,
      success: true
    });
  }

  /**
   * Log sensitive data access
   * @param userId User accessing the data
   * @param tenantId Tenant ID
   * @param resource Resource being accessed
   * @param resourceId Specific resource ID
   * @param fieldsAccessed Fields that were accessed
   * @param sourceIp Source IP address
   * @param userAgent User agent
   * @param purpose Purpose of access
   */
  async logSensitiveDataAccess(
    userId: string,
    tenantId: string,
    resource: string,
    resourceId: string,
    fieldsAccessed: string[],
    sourceIp: string,
    userAgent?: string,
    purpose?: string
  ): Promise<void> {
    await this.logDataAccess({
      tenantId,
      userId,
      resource,
      resourceId,
      accessType: DataAccessType.READ,
      fieldsAccessed,
      sourceIp,
      userAgent,
      purpose
    });
  }

  /**
   * Get audit logs for a tenant
   * @param tenantId Tenant ID
   * @param filters Optional filters
   * @param limit Number of logs to return
   * @param offset Offset for pagination
   * @returns List of audit logs
   */
  async getAuditLogs(
    tenantId: string,
    filters: {
      userId?: string;
      action?: string;
      resource?: string;
      startDate?: Date;
      endDate?: Date;
      success?: boolean;
    } = {},
    limit: number = 100,
    offset: number = 0
  ): Promise<AuditLog[]> {
    try {
      let query = `
        SELECT * FROM audit_logs
        WHERE tenant_id = $1
      `;
      const params: any[] = [tenantId];
      let paramIndex = 2;

      // Add filters
      if (filters.userId) {
        query += ` AND user_id = $${paramIndex}`;
        params.push(filters.userId);
        paramIndex++;
      }

      if (filters.action) {
        query += ` AND action = $${paramIndex}`;
        params.push(filters.action);
        paramIndex++;
      }

      if (filters.resource) {
        query += ` AND resource = $${paramIndex}`;
        params.push(filters.resource);
        paramIndex++;
      }

      if (filters.startDate) {
        query += ` AND created_at >= $${paramIndex}`;
        params.push(filters.startDate);
        paramIndex++;
      }

      if (filters.endDate) {
        query += ` AND created_at <= $${paramIndex}`;
        params.push(filters.endDate);
        paramIndex++;
      }

      if (filters.success !== undefined) {
        query += ` AND success = $${paramIndex}`;
        params.push(filters.success);
        paramIndex++;
      }

      query += ` ORDER BY created_at DESC LIMIT $${paramIndex} OFFSET $${paramIndex + 1}`;
      params.push(limit, offset);

      const result = await this.pool.query(query, params);

      return result.rows.map(row => ({
        id: row.id,
        tenantId: row.tenant_id,
        userId: row.user_id,
        action: row.action,
        resource: row.resource,
        resourceId: row.resource_id,
        oldValues: row.old_values ? JSON.parse(row.old_values) : undefined,
        newValues: row.new_values ? JSON.parse(row.new_values) : undefined,
        sourceIp: row.source_ip,
        userAgent: row.user_agent,
        sessionId: row.session_id,
        success: row.success,
        errorMessage: row.error_message,
        metadata: row.metadata ? JSON.parse(row.metadata) : undefined,
        createdAt: row.created_at
      }));
    } catch (error) {
      logger.error('Failed to get audit logs', { error, tenantId, filters });
      throw new Error('Failed to get audit logs');
    }
  }

  /**
   * Get data access logs for compliance reporting
   * @param tenantId Tenant ID
   * @param filters Optional filters
   * @param limit Number of logs to return
   * @param offset Offset for pagination
   * @returns List of data access logs
   */
  async getDataAccessLogs(
    tenantId: string,
    filters: {
      userId?: string;
      resource?: string;
      accessType?: DataAccessType;
      startDate?: Date;
      endDate?: Date;
    } = {},
    limit: number = 100,
    offset: number = 0
  ): Promise<DataAccessLog[]> {
    try {
      let query = `
        SELECT * FROM data_access_logs
        WHERE tenant_id = $1
      `;
      const params: any[] = [tenantId];
      let paramIndex = 2;

      // Add filters
      if (filters.userId) {
        query += ` AND user_id = $${paramIndex}`;
        params.push(filters.userId);
        paramIndex++;
      }

      if (filters.resource) {
        query += ` AND resource = $${paramIndex}`;
        params.push(filters.resource);
        paramIndex++;
      }

      if (filters.accessType) {
        query += ` AND access_type = $${paramIndex}`;
        params.push(filters.accessType);
        paramIndex++;
      }

      if (filters.startDate) {
        query += ` AND created_at >= $${paramIndex}`;
        params.push(filters.startDate);
        paramIndex++;
      }

      if (filters.endDate) {
        query += ` AND created_at <= $${paramIndex}`;
        params.push(filters.endDate);
        paramIndex++;
      }

      query += ` ORDER BY created_at DESC LIMIT $${paramIndex} OFFSET $${paramIndex + 1}`;
      params.push(limit, offset);

      const result = await this.pool.query(query, params);

      return result.rows.map(row => ({
        id: row.id,
        tenantId: row.tenant_id,
        userId: row.user_id,
        resource: row.resource,
        resourceId: row.resource_id,
        accessType: row.access_type,
        fieldsAccessed: row.fields_accessed ? JSON.parse(row.fields_accessed) : undefined,
        sourceIp: row.source_ip,
        userAgent: row.user_agent,
        purpose: row.purpose,
        createdAt: row.created_at
      }));
    } catch (error) {
      logger.error('Failed to get data access logs', { error, tenantId, filters });
      throw new Error('Failed to get data access logs');
    }
  }

  /**
   * Generate compliance report
   * @param tenantId Tenant ID
   * @param startDate Start date for report
   * @param endDate End date for report
   * @returns Compliance report
   */
  async generateComplianceReport(tenantId: string, startDate: Date, endDate: Date): Promise<any> {
    try {
      const [auditStats, dataAccessStats, authStats] = await Promise.all([
        this.getAuditStatistics(tenantId, startDate, endDate),
        this.getDataAccessStatistics(tenantId, startDate, endDate),
        this.getAuthenticationStatistics(tenantId, startDate, endDate)
      ]);

      return {
        reportPeriod: {
          startDate: startDate.toISOString(),
          endDate: endDate.toISOString()
        },
        tenantId,
        auditStatistics: auditStats,
        dataAccessStatistics: dataAccessStats,
        authenticationStatistics: authStats,
        generatedAt: new Date().toISOString()
      };
    } catch (error) {
      logger.error('Failed to generate compliance report', { error, tenantId });
      throw new Error('Failed to generate compliance report');
    }
  }

  /**
   * Get audit statistics for a time period
   */
  private async getAuditStatistics(tenantId: string, startDate: Date, endDate: Date): Promise<any> {
    const result = await this.pool.query(`
      SELECT 
        action,
        resource,
        COUNT(*) as count,
        COUNT(CASE WHEN success = true THEN 1 END) as successful,
        COUNT(CASE WHEN success = false THEN 1 END) as failed
      FROM audit_logs
      WHERE tenant_id = $1 AND created_at BETWEEN $2 AND $3
      GROUP BY action, resource
      ORDER BY count DESC
    `, [tenantId, startDate, endDate]);

    return result.rows;
  }

  /**
   * Get data access statistics for a time period
   */
  private async getDataAccessStatistics(tenantId: string, startDate: Date, endDate: Date): Promise<any> {
    const result = await this.pool.query(`
      SELECT 
        resource,
        access_type,
        COUNT(*) as count,
        COUNT(DISTINCT user_id) as unique_users
      FROM data_access_logs
      WHERE tenant_id = $1 AND created_at BETWEEN $2 AND $3
      GROUP BY resource, access_type
      ORDER BY count DESC
    `, [tenantId, startDate, endDate]);

    return result.rows;
  }

  /**
   * Get authentication statistics for a time period
   */
  private async getAuthenticationStatistics(tenantId: string, startDate: Date, endDate: Date): Promise<any> {
    const result = await this.pool.query(`
      SELECT 
        action,
        COUNT(*) as count,
        COUNT(CASE WHEN success = true THEN 1 END) as successful,
        COUNT(CASE WHEN success = false THEN 1 END) as failed,
        COUNT(DISTINCT user_id) as unique_users,
        COUNT(DISTINCT source_ip) as unique_ips
      FROM audit_logs
      WHERE tenant_id = $1 AND resource = 'authentication' AND created_at BETWEEN $2 AND $3
      GROUP BY action
      ORDER BY count DESC
    `, [tenantId, startDate, endDate]);

    return result.rows;
  }
}