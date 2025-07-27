import { Pool, PoolClient } from 'pg';
import { createLogger } from '../utils/logger';
import { transaction } from '../utils/database';
import { AuditService } from './audit.service';

const logger = createLogger('PrivacyComplianceService');

export interface DataExportRequest {
  userId: string;
  tenantId: string;
  requestedBy: string;
  includePersonalData: boolean;
  includeTransactionData: boolean;
  includeAnalyticsData: boolean;
}

export interface DataDeletionRequest {
  userId: string;
  tenantId: string;
  requestedBy: string;
  retainFinancialRecords: boolean;
  deletionReason: string;
}

export interface ConsentRecord {
  userId: string;
  tenantId: string;
  consentType: string;
  granted: boolean;
  grantedAt: Date;
  revokedAt?: Date;
  ipAddress: string;
  userAgent: string;
}

export interface PrivacySettings {
  userId: string;
  tenantId: string;
  dataProcessingConsent: boolean;
  marketingConsent: boolean;
  analyticsConsent: boolean;
  dataRetentionPeriod: number; // in days
  updatedAt: Date;
}

/**
 * Service for handling GDPR and CCPA compliance requirements
 */
export class PrivacyComplianceService {
  private pool: Pool;
  private auditService: AuditService;

  constructor(pool: Pool, auditService: AuditService) {
    this.pool = pool;
    this.auditService = auditService;
  }

  /**
   * Export all user data for GDPR/CCPA compliance
   * @param request Data export request
   * @returns Exported data in JSON format
   */
  async exportUserData(request: DataExportRequest): Promise<any> {
    try {
      logger.info('Starting data export', { 
        userId: request.userId, 
        tenantId: request.tenantId,
        requestedBy: request.requestedBy
      });

      const exportData: any = {
        exportDate: new Date().toISOString(),
        userId: request.userId,
        tenantId: request.tenantId,
        requestedBy: request.requestedBy,
        data: {}
      };

      await transaction(async (client) => {
        // Export personal data
        if (request.includePersonalData) {
          exportData.data.personalData = await this.exportPersonalData(client, request.userId, request.tenantId);
        }

        // Export transaction data
        if (request.includeTransactionData) {
          exportData.data.transactionData = await this.exportTransactionData(client, request.userId, request.tenantId);
        }

        // Export analytics data
        if (request.includeAnalyticsData) {
          exportData.data.analyticsData = await this.exportAnalyticsData(client, request.userId, request.tenantId);
        }

        // Export consent records
        exportData.data.consentRecords = await this.exportConsentRecords(client, request.userId, request.tenantId);

        // Export privacy settings
        exportData.data.privacySettings = await this.exportPrivacySettings(client, request.userId, request.tenantId);
      }, request.tenantId);

      // Log the export for audit purposes
      await this.auditService.logDataExport(request.userId, request.tenantId, request.requestedBy, exportData);

      logger.info('Data export completed', { 
        userId: request.userId, 
        tenantId: request.tenantId,
        dataSize: JSON.stringify(exportData).length
      });

      return exportData;
    } catch (error) {
      logger.error('Data export failed', { error, request });
      throw new Error('Failed to export user data');
    }
  }

  /**
   * Delete user data for GDPR/CCPA compliance
   * @param request Data deletion request
   * @returns Deletion summary
   */
  async deleteUserData(request: DataDeletionRequest): Promise<any> {
    try {
      logger.info('Starting data deletion', { 
        userId: request.userId, 
        tenantId: request.tenantId,
        requestedBy: request.requestedBy
      });

      const deletionSummary: any = {
        deletionDate: new Date().toISOString(),
        userId: request.userId,
        tenantId: request.tenantId,
        requestedBy: request.requestedBy,
        reason: request.deletionReason,
        deletedRecords: {}
      };

      await transaction(async (client) => {
        // Delete personal data
        deletionSummary.deletedRecords.personalData = await this.deletePersonalData(client, request.userId, request.tenantId);

        // Delete or anonymize transaction data
        if (!request.retainFinancialRecords) {
          deletionSummary.deletedRecords.transactionData = await this.deleteTransactionData(client, request.userId, request.tenantId);
        } else {
          deletionSummary.deletedRecords.transactionData = await this.anonymizeTransactionData(client, request.userId, request.tenantId);
        }

        // Delete analytics data
        deletionSummary.deletedRecords.analyticsData = await this.deleteAnalyticsData(client, request.userId, request.tenantId);

        // Delete consent records (keep for legal compliance)
        deletionSummary.deletedRecords.consentRecords = await this.anonymizeConsentRecords(client, request.userId, request.tenantId);

        // Delete privacy settings
        deletionSummary.deletedRecords.privacySettings = await this.deletePrivacySettings(client, request.userId, request.tenantId);

        // Delete user account
        deletionSummary.deletedRecords.userAccount = await this.deleteUserAccount(client, request.userId, request.tenantId);
      }, request.tenantId);

      // Log the deletion for audit purposes
      await this.auditService.logDataDeletion(request.userId, request.tenantId, request.requestedBy, deletionSummary);

      logger.info('Data deletion completed', { 
        userId: request.userId, 
        tenantId: request.tenantId,
        deletedRecords: Object.keys(deletionSummary.deletedRecords).length
      });

      return deletionSummary;
    } catch (error) {
      logger.error('Data deletion failed', { error, request });
      throw new Error('Failed to delete user data');
    }
  }

  /**
   * Record user consent
   * @param consent Consent record
   */
  async recordConsent(consent: ConsentRecord): Promise<void> {
    try {
      await this.pool.query(`
        INSERT INTO consent_records (
          user_id, tenant_id, consent_type, granted, granted_at, 
          ip_address, user_agent, created_at
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, NOW())
      `, [
        consent.userId,
        consent.tenantId,
        consent.consentType,
        consent.granted,
        consent.grantedAt,
        consent.ipAddress,
        consent.userAgent
      ]);

      logger.info('Consent recorded', { 
        userId: consent.userId, 
        tenantId: consent.tenantId,
        consentType: consent.consentType,
        granted: consent.granted
      });
    } catch (error) {
      logger.error('Failed to record consent', { error, consent });
      throw new Error('Failed to record consent');
    }
  }

  /**
   * Revoke user consent
   * @param userId User ID
   * @param tenantId Tenant ID
   * @param consentType Type of consent to revoke
   * @param ipAddress IP address of the request
   * @param userAgent User agent of the request
   */
  async revokeConsent(userId: string, tenantId: string, consentType: string, ipAddress: string, userAgent: string): Promise<void> {
    try {
      await this.pool.query(`
        UPDATE consent_records 
        SET revoked_at = NOW(), updated_at = NOW()
        WHERE user_id = $1 AND tenant_id = $2 AND consent_type = $3 AND revoked_at IS NULL
      `, [userId, tenantId, consentType]);

      // Record the revocation
      await this.recordConsent({
        userId,
        tenantId,
        consentType,
        granted: false,
        grantedAt: new Date(),
        ipAddress,
        userAgent
      });

      logger.info('Consent revoked', { userId, tenantId, consentType });
    } catch (error) {
      logger.error('Failed to revoke consent', { error, userId, tenantId, consentType });
      throw new Error('Failed to revoke consent');
    }
  }

  /**
   * Update privacy settings
   * @param settings Privacy settings
   */
  async updatePrivacySettings(settings: PrivacySettings): Promise<void> {
    try {
      await this.pool.query(`
        INSERT INTO privacy_settings (
          user_id, tenant_id, data_processing_consent, marketing_consent,
          analytics_consent, data_retention_period, updated_at
        ) VALUES ($1, $2, $3, $4, $5, $6, $7)
        ON CONFLICT (user_id, tenant_id) 
        DO UPDATE SET
          data_processing_consent = EXCLUDED.data_processing_consent,
          marketing_consent = EXCLUDED.marketing_consent,
          analytics_consent = EXCLUDED.analytics_consent,
          data_retention_period = EXCLUDED.data_retention_period,
          updated_at = EXCLUDED.updated_at
      `, [
        settings.userId,
        settings.tenantId,
        settings.dataProcessingConsent,
        settings.marketingConsent,
        settings.analyticsConsent,
        settings.dataRetentionPeriod,
        settings.updatedAt
      ]);

      logger.info('Privacy settings updated', { 
        userId: settings.userId, 
        tenantId: settings.tenantId
      });
    } catch (error) {
      logger.error('Failed to update privacy settings', { error, settings });
      throw new Error('Failed to update privacy settings');
    }
  }

  /**
   * Get user's privacy settings
   * @param userId User ID
   * @param tenantId Tenant ID
   * @returns Privacy settings
   */
  async getPrivacySettings(userId: string, tenantId: string): Promise<PrivacySettings | null> {
    try {
      const result = await this.pool.query(`
        SELECT * FROM privacy_settings 
        WHERE user_id = $1 AND tenant_id = $2
      `, [userId, tenantId]);

      if (result.rows.length === 0) {
        return null;
      }

      const row = result.rows[0];
      return {
        userId: row.user_id,
        tenantId: row.tenant_id,
        dataProcessingConsent: row.data_processing_consent,
        marketingConsent: row.marketing_consent,
        analyticsConsent: row.analytics_consent,
        dataRetentionPeriod: row.data_retention_period,
        updatedAt: row.updated_at
      };
    } catch (error) {
      logger.error('Failed to get privacy settings', { error, userId, tenantId });
      throw new Error('Failed to get privacy settings');
    }
  }

  // Private helper methods for data export
  private async exportPersonalData(client: PoolClient, userId: string, tenantId: string): Promise<any> {
    const result = await client.query(`
      SELECT u.id, u.email, u.first_name, u.last_name, u.phone, u.created_at, u.updated_at,
             c.personal_info, c.preferences, c.allergies
      FROM users u
      LEFT JOIN customers c ON u.id = c.user_id
      WHERE u.id = $1 AND u.tenant_id = $2
    `, [userId, tenantId]);

    return result.rows[0] || null;
  }

  private async exportTransactionData(client: PoolClient, userId: string, tenantId: string): Promise<any[]> {
    const result = await client.query(`
      SELECT o.id, o.total_amount, o.status, o.created_at, o.delivery_date,
             oi.product_name, oi.quantity, oi.unit_price,
             p.amount, p.status as payment_status, p.created_at as payment_date
      FROM orders o
      LEFT JOIN order_items oi ON o.id = oi.order_id
      LEFT JOIN payments p ON o.id = p.order_id
      WHERE o.customer_id = (SELECT id FROM customers WHERE user_id = $1 AND tenant_id = $2)
      ORDER BY o.created_at DESC
    `, [userId, tenantId]);

    return result.rows;
  }

  private async exportAnalyticsData(client: PoolClient, userId: string, tenantId: string): Promise<any[]> {
    // This would export analytics data from the AI service
    // For now, return empty array as analytics data is in a separate service
    return [];
  }

  private async exportConsentRecords(client: PoolClient, userId: string, tenantId: string): Promise<any[]> {
    const result = await client.query(`
      SELECT consent_type, granted, granted_at, revoked_at, ip_address, user_agent, created_at
      FROM consent_records
      WHERE user_id = $1 AND tenant_id = $2
      ORDER BY created_at DESC
    `, [userId, tenantId]);

    return result.rows;
  }

  private async exportPrivacySettings(client: PoolClient, userId: string, tenantId: string): Promise<any> {
    const result = await client.query(`
      SELECT * FROM privacy_settings
      WHERE user_id = $1 AND tenant_id = $2
    `, [userId, tenantId]);

    return result.rows[0] || null;
  }

  // Private helper methods for data deletion
  private async deletePersonalData(client: PoolClient, userId: string, tenantId: string): Promise<number> {
    const result = await client.query(`
      UPDATE users 
      SET email = 'deleted-' || id || '@deleted.local',
          first_name = 'DELETED',
          last_name = 'DELETED',
          phone = NULL,
          updated_at = NOW()
      WHERE id = $1 AND tenant_id = $2
    `, [userId, tenantId]);

    // Also delete customer personal info
    await client.query(`
      UPDATE customers 
      SET personal_info = '{}',
          preferences = '{}',
          allergies = '[]',
          updated_at = NOW()
      WHERE user_id = $1 AND tenant_id = $2
    `, [userId, tenantId]);

    return result.rowCount || 0;
  }

  private async deleteTransactionData(client: PoolClient, userId: string, tenantId: string): Promise<number> {
    // Delete order items first (foreign key constraint)
    await client.query(`
      DELETE FROM order_items 
      WHERE order_id IN (
        SELECT o.id FROM orders o 
        JOIN customers c ON o.customer_id = c.id 
        WHERE c.user_id = $1 AND c.tenant_id = $2
      )
    `, [userId, tenantId]);

    // Delete payments
    await client.query(`
      DELETE FROM payments 
      WHERE order_id IN (
        SELECT o.id FROM orders o 
        JOIN customers c ON o.customer_id = c.id 
        WHERE c.user_id = $1 AND c.tenant_id = $2
      )
    `, [userId, tenantId]);

    // Delete orders
    const result = await client.query(`
      DELETE FROM orders 
      WHERE customer_id IN (
        SELECT id FROM customers 
        WHERE user_id = $1 AND tenant_id = $2
      )
    `, [userId, tenantId]);

    return result.rowCount || 0;
  }

  private async anonymizeTransactionData(client: PoolClient, userId: string, tenantId: string): Promise<number> {
    // Anonymize orders by removing customer reference but keeping financial data
    const result = await client.query(`
      UPDATE orders 
      SET customer_id = NULL,
          special_instructions = 'ANONYMIZED',
          updated_at = NOW()
      WHERE customer_id IN (
        SELECT id FROM customers 
        WHERE user_id = $1 AND tenant_id = $2
      )
    `, [userId, tenantId]);

    return result.rowCount || 0;
  }

  private async deleteAnalyticsData(client: PoolClient, userId: string, tenantId: string): Promise<number> {
    // This would delete analytics data from the AI service
    // For now, return 0 as analytics data is in a separate service
    return 0;
  }

  private async anonymizeConsentRecords(client: PoolClient, userId: string, tenantId: string): Promise<number> {
    const result = await client.query(`
      UPDATE consent_records 
      SET ip_address = '0.0.0.0',
          user_agent = 'ANONYMIZED',
          updated_at = NOW()
      WHERE user_id = $1 AND tenant_id = $2
    `, [userId, tenantId]);

    return result.rowCount || 0;
  }

  private async deletePrivacySettings(client: PoolClient, userId: string, tenantId: string): Promise<number> {
    const result = await client.query(`
      DELETE FROM privacy_settings 
      WHERE user_id = $1 AND tenant_id = $2
    `, [userId, tenantId]);

    return result.rowCount || 0;
  }

  private async deleteUserAccount(client: PoolClient, userId: string, tenantId: string): Promise<number> {
    // Delete customer record first
    await client.query(`
      DELETE FROM customers 
      WHERE user_id = $1 AND tenant_id = $2
    `, [userId, tenantId]);

    // Delete user account
    const result = await client.query(`
      DELETE FROM users 
      WHERE id = $1 AND tenant_id = $2
    `, [userId, tenantId]);

    return result.rowCount || 0;
  }
}