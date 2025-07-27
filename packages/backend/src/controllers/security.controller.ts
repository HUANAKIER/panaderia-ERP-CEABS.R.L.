import { Request, Response } from 'express';
import { SecurityIncidentService } from '../services/security-incident.service';
import { AuditService } from '../services/audit.service';
import { PrivacyComplianceService } from '../services/privacy-compliance.service';
import { createLogger } from '../utils/logger';
import { 
  generateSecurePassword, 
  validatePasswordStrength, 
  maskSensitiveData,
  maskEmail,
  maskPhoneNumber
} from '../utils/encryption';

const logger = createLogger('SecurityController');

/**
 * Controller for security-related endpoints
 */
export class SecurityController {
  private securityService: SecurityIncidentService;
  private auditService: AuditService;
  private privacyService: PrivacyComplianceService;

  constructor(
    securityService: SecurityIncidentService,
    auditService: AuditService,
    privacyService: PrivacyComplianceService
  ) {
    this.securityService = securityService;
    this.auditService = auditService;
    this.privacyService = privacyService;
  }

  /**
   * Get security incidents for the tenant
   */
  getSecurityIncidents = async (req: Request, res: Response): Promise<void> => {
    try {
      const tenantId = req.user!.tenantId;
      const limit = parseInt(req.query.limit as string) || 50;
      const offset = parseInt(req.query.offset as string) || 0;

      const incidents = await this.securityService.getIncidents(tenantId, limit, offset);

      // Log the access to security incidents
      await this.auditService.logSensitiveDataAccess(
        req.user!.userId,
        tenantId,
        'security_incidents',
        'all',
        ['type', 'severity', 'status', 'created_at'],
        req.ip || 'unknown',
        req.get('User-Agent'),
        'Security monitoring'
      );

      res.json({
        incidents,
        pagination: {
          limit,
          offset,
          total: incidents.length
        }
      });
    } catch (error) {
      logger.error('Failed to get security incidents', { error, tenantId: req.user?.tenantId });
      res.status(500).json({ error: 'Failed to get security incidents' });
    }
  };

  /**
   * Update security incident status
   */
  updateIncidentStatus = async (req: Request, res: Response): Promise<void> => {
    try {
      const { incidentId } = req.params;
      const { status, responseActions } = req.body;
      const tenantId = req.user!.tenantId;

      await this.securityService.updateIncidentStatus(incidentId, status, responseActions);

      // Log the incident status update
      await this.auditService.logAction({
        tenantId,
        userId: req.user!.userId,
        action: 'update_incident_status',
        resource: 'security_incident',
        resourceId: incidentId,
        newValues: { status, responseActions },
        sourceIp: req.ip || 'unknown',
        userAgent: req.get('User-Agent'),
        success: true
      });

      res.json({ message: 'Incident status updated successfully' });
    } catch (error) {
      logger.error('Failed to update incident status', { error, incidentId: req.params.incidentId });
      res.status(500).json({ error: 'Failed to update incident status' });
    }
  };

  /**
   * Block an IP address
   */
  blockIP = async (req: Request, res: Response): Promise<void> => {
    try {
      const { ipAddress, reason } = req.body;
      const tenantId = req.user!.tenantId;

      await this.securityService.blockIP(ipAddress, reason, tenantId);

      // Log the IP blocking action
      await this.auditService.logAction({
        tenantId,
        userId: req.user!.userId,
        action: 'block_ip',
        resource: 'ip_address',
        resourceId: ipAddress,
        newValues: { reason },
        sourceIp: req.ip || 'unknown',
        userAgent: req.get('User-Agent'),
        success: true
      });

      res.json({ message: 'IP address blocked successfully' });
    } catch (error) {
      logger.error('Failed to block IP address', { error, ip: req.body.ipAddress });
      res.status(500).json({ error: 'Failed to block IP address' });
    }
  };

  /**
   * Unblock an IP address
   */
  unblockIP = async (req: Request, res: Response): Promise<void> => {
    try {
      const { ipAddress } = req.params;
      const tenantId = req.user!.tenantId;

      await this.securityService.unblockIP(ipAddress);

      // Log the IP unblocking action
      await this.auditService.logAction({
        tenantId,
        userId: req.user!.userId,
        action: 'unblock_ip',
        resource: 'ip_address',
        resourceId: ipAddress,
        sourceIp: req.ip || 'unknown',
        userAgent: req.get('User-Agent'),
        success: true
      });

      res.json({ message: 'IP address unblocked successfully' });
    } catch (error) {
      logger.error('Failed to unblock IP address', { error, ip: req.params.ipAddress });
      res.status(500).json({ error: 'Failed to unblock IP address' });
    }
  };

  /**
   * Get audit logs for the tenant
   */
  getAuditLogs = async (req: Request, res: Response): Promise<void> => {
    try {
      const tenantId = req.user!.tenantId;
      const limit = parseInt(req.query.limit as string) || 100;
      const offset = parseInt(req.query.offset as string) || 0;
      
      const filters: any = {};
      if (req.query.userId) filters.userId = req.query.userId as string;
      if (req.query.action) filters.action = req.query.action as string;
      if (req.query.resource) filters.resource = req.query.resource as string;
      if (req.query.startDate) filters.startDate = new Date(req.query.startDate as string);
      if (req.query.endDate) filters.endDate = new Date(req.query.endDate as string);
      if (req.query.success !== undefined) filters.success = req.query.success === 'true';

      const auditLogs = await this.auditService.getAuditLogs(tenantId, filters, limit, offset);

      // Log the access to audit logs
      await this.auditService.logSensitiveDataAccess(
        req.user!.userId,
        tenantId,
        'audit_logs',
        'all',
        ['action', 'resource', 'user_id', 'created_at'],
        req.ip || 'unknown',
        req.get('User-Agent'),
        'Audit log review'
      );

      res.json({
        auditLogs,
        pagination: {
          limit,
          offset,
          total: auditLogs.length
        }
      });
    } catch (error) {
      logger.error('Failed to get audit logs', { error, tenantId: req.user?.tenantId });
      res.status(500).json({ error: 'Failed to get audit logs' });
    }
  };

  /**
   * Generate compliance report
   */
  generateComplianceReport = async (req: Request, res: Response): Promise<void> => {
    try {
      const tenantId = req.user!.tenantId;
      const startDate = new Date(req.query.startDate as string);
      const endDate = new Date(req.query.endDate as string);

      const report = await this.auditService.generateComplianceReport(tenantId, startDate, endDate);

      // Log the compliance report generation
      await this.auditService.logAction({
        tenantId,
        userId: req.user!.userId,
        action: 'generate_compliance_report',
        resource: 'compliance_report',
        metadata: { startDate, endDate },
        sourceIp: req.ip || 'unknown',
        userAgent: req.get('User-Agent'),
        success: true
      });

      res.json(report);
    } catch (error) {
      logger.error('Failed to generate compliance report', { error, tenantId: req.user?.tenantId });
      res.status(500).json({ error: 'Failed to generate compliance report' });
    }
  };

  /**
   * Export user data for GDPR/CCPA compliance
   */
  exportUserData = async (req: Request, res: Response): Promise<void> => {
    try {
      const { userId } = req.params;
      const tenantId = req.user!.tenantId;
      const { includePersonalData, includeTransactionData, includeAnalyticsData } = req.body;

      const exportRequest = {
        userId,
        tenantId,
        requestedBy: req.user!.userId,
        includePersonalData: includePersonalData !== false,
        includeTransactionData: includeTransactionData !== false,
        includeAnalyticsData: includeAnalyticsData === true
      };

      const exportData = await this.privacyService.exportUserData(exportRequest);

      res.json(exportData);
    } catch (error) {
      logger.error('Failed to export user data', { error, userId: req.params.userId });
      res.status(500).json({ error: 'Failed to export user data' });
    }
  };

  /**
   * Delete user data for GDPR/CCPA compliance
   */
  deleteUserData = async (req: Request, res: Response): Promise<void> => {
    try {
      const { userId } = req.params;
      const tenantId = req.user!.tenantId;
      const { retainFinancialRecords, deletionReason } = req.body;

      const deletionRequest = {
        userId,
        tenantId,
        requestedBy: req.user!.userId,
        retainFinancialRecords: retainFinancialRecords === true,
        deletionReason: deletionReason || 'User requested deletion'
      };

      const deletionSummary = await this.privacyService.deleteUserData(deletionRequest);

      res.json(deletionSummary);
    } catch (error) {
      logger.error('Failed to delete user data', { error, userId: req.params.userId });
      res.status(500).json({ error: 'Failed to delete user data' });
    }
  };

  /**
   * Record user consent
   */
  recordConsent = async (req: Request, res: Response): Promise<void> => {
    try {
      const { consentType, granted } = req.body;
      const tenantId = req.user!.tenantId;
      const userId = req.user!.userId;

      const consent = {
        userId,
        tenantId,
        consentType,
        granted,
        grantedAt: new Date(),
        ipAddress: req.ip || 'unknown',
        userAgent: req.get('User-Agent') || ''
      };

      await this.privacyService.recordConsent(consent);

      res.json({ message: 'Consent recorded successfully' });
    } catch (error) {
      logger.error('Failed to record consent', { error, userId: req.user?.userId });
      res.status(500).json({ error: 'Failed to record consent' });
    }
  };

  /**
   * Revoke user consent
   */
  revokeConsent = async (req: Request, res: Response): Promise<void> => {
    try {
      const { consentType } = req.params;
      const tenantId = req.user!.tenantId;
      const userId = req.user!.userId;

      await this.privacyService.revokeConsent(
        userId,
        tenantId,
        consentType,
        req.ip || 'unknown',
        req.get('User-Agent') || ''
      );

      res.json({ message: 'Consent revoked successfully' });
    } catch (error) {
      logger.error('Failed to revoke consent', { error, userId: req.user?.userId });
      res.status(500).json({ error: 'Failed to revoke consent' });
    }
  };

  /**
   * Get user privacy settings
   */
  getPrivacySettings = async (req: Request, res: Response): Promise<void> => {
    try {
      const tenantId = req.user!.tenantId;
      const userId = req.user!.userId;

      const settings = await this.privacyService.getPrivacySettings(userId, tenantId);

      res.json(settings);
    } catch (error) {
      logger.error('Failed to get privacy settings', { error, userId: req.user?.userId });
      res.status(500).json({ error: 'Failed to get privacy settings' });
    }
  };

  /**
   * Update user privacy settings
   */
  updatePrivacySettings = async (req: Request, res: Response): Promise<void> => {
    try {
      const tenantId = req.user!.tenantId;
      const userId = req.user!.userId;
      const { dataProcessingConsent, marketingConsent, analyticsConsent, dataRetentionPeriod } = req.body;

      const settings = {
        userId,
        tenantId,
        dataProcessingConsent,
        marketingConsent,
        analyticsConsent,
        dataRetentionPeriod,
        updatedAt: new Date()
      };

      await this.privacyService.updatePrivacySettings(settings);

      res.json({ message: 'Privacy settings updated successfully' });
    } catch (error) {
      logger.error('Failed to update privacy settings', { error, userId: req.user?.userId });
      res.status(500).json({ error: 'Failed to update privacy settings' });
    }
  };

  /**
   * Generate secure password
   */
  generatePassword = async (req: Request, res: Response): Promise<void> => {
    try {
      const { length = 16, includeSymbols = true } = req.body;
      
      const password = generateSecurePassword(length, includeSymbols);
      const strength = validatePasswordStrength(password);

      // Log password generation (without the actual password)
      await this.auditService.logAction({
        tenantId: req.user!.tenantId,
        userId: req.user!.userId,
        action: 'generate_password',
        resource: 'password_generator',
        metadata: { length, includeSymbols, strengthScore: strength.score },
        sourceIp: req.ip || 'unknown',
        userAgent: req.get('User-Agent'),
        success: true
      });

      res.json({ 
        password,
        strength: {
          score: strength.score,
          feedback: strength.feedback
        }
      });
    } catch (error) {
      logger.error('Failed to generate password', { error });
      res.status(500).json({ error: 'Failed to generate password' });
    }
  };

  /**
   * Validate password strength
   */
  validatePassword = async (req: Request, res: Response): Promise<void> => {
    try {
      const { password } = req.body;
      
      if (!password) {
        res.status(400).json({ error: 'Password is required' });
        return;
      }

      const strength = validatePasswordStrength(password);

      res.json({ strength });
    } catch (error) {
      logger.error('Failed to validate password', { error });
      res.status(500).json({ error: 'Failed to validate password' });
    }
  };

  /**
   * Get security dashboard data
   */
  getSecurityDashboard = async (req: Request, res: Response): Promise<void> => {
    try {
      const tenantId = req.user!.tenantId;
      const { timeframe = '7d' } = req.query;
      const endDate = new Date();
      const startDate = new Date();
      
      // Calculate start date based on timeframe
      switch (timeframe) {
        case '24h':
          startDate.setHours(startDate.getHours() - 24);
          break;
        case '7d':
          startDate.setDate(startDate.getDate() - 7);
          break;
        case '30d':
          startDate.setDate(startDate.getDate() - 30);
          break;
        default:
          startDate.setDate(startDate.getDate() - 7);
      }

      // Get recent incidents
      const incidents = await this.securityService.getIncidents(tenantId, 10, 0);
      
      // Get compliance report for the timeframe
      const complianceReport = await this.auditService.generateComplianceReport(
        tenantId,
        startDate,
        endDate
      );

      // Calculate security metrics
      const totalIncidents = incidents.length;
      const criticalIncidents = incidents.filter(i => i.severity === 'critical').length;
      const resolvedIncidents = incidents.filter(i => i.status === 'resolved').length;
      const openIncidents = incidents.filter(i => i.status === 'open').length;

      const dashboard = {
        summary: {
          totalIncidents,
          criticalIncidents,
          resolvedIncidents,
          openIncidents,
          resolutionRate: totalIncidents > 0 ? (resolvedIncidents / totalIncidents) * 100 : 0
        },
        recentIncidents: incidents.slice(0, 5).map(incident => ({
          ...incident,
          sourceIp: maskSensitiveData(incident.sourceIp, 1)
        })),
        complianceMetrics: {
          auditEvents: complianceReport.auditStatistics?.length || 0,
          dataAccessEvents: complianceReport.dataAccessStatistics?.length || 0,
          authenticationEvents: complianceReport.authenticationStatistics?.length || 0
        },
        timeframe
      };

      // Log dashboard access
      await this.auditService.logSensitiveDataAccess(
        req.user!.userId,
        tenantId,
        'security_dashboard',
        'dashboard',
        ['incidents', 'metrics', 'compliance'],
        req.ip || 'unknown',
        req.get('User-Agent'),
        'Security dashboard access'
      );

      res.json({ dashboard });
    } catch (error) {
      logger.error('Failed to get security dashboard', { error });
      res.status(500).json({ error: 'Failed to get security dashboard' });
    }
  };

  /**
   * Get data access logs for compliance
   */
  getDataAccessLogs = async (req: Request, res: Response): Promise<void> => {
    try {
      const tenantId = req.user!.tenantId;
      const limit = parseInt(req.query.limit as string) || 100;
      const offset = parseInt(req.query.offset as string) || 0;
      
      const filters: any = {};
      if (req.query.userId) filters.userId = req.query.userId as string;
      if (req.query.resource) filters.resource = req.query.resource as string;
      if (req.query.accessType) filters.accessType = req.query.accessType as string;
      if (req.query.startDate) filters.startDate = new Date(req.query.startDate as string);
      if (req.query.endDate) filters.endDate = new Date(req.query.endDate as string);

      const dataAccessLogs = await this.auditService.getDataAccessLogs(tenantId, filters, limit, offset);

      // Mask sensitive data in logs
      const maskedLogs = dataAccessLogs.map(log => ({
        ...log,
        sourceIp: maskSensitiveData(log.sourceIp, 1),
        userAgent: log.userAgent ? maskSensitiveData(log.userAgent, 10) : undefined
      }));

      // Log the access to data access logs
      await this.auditService.logSensitiveDataAccess(
        req.user!.userId,
        tenantId,
        'data_access_logs',
        'all',
        ['resource', 'access_type', 'user_id', 'created_at'],
        req.ip || 'unknown',
        req.get('User-Agent'),
        'Data access log review'
      );

      res.json({
        dataAccessLogs: maskedLogs,
        pagination: {
          limit,
          offset,
          total: maskedLogs.length
        }
      });
    } catch (error) {
      logger.error('Failed to get data access logs', { error });
      res.status(500).json({ error: 'Failed to get data access logs' });
    }
  };

  /**
   * Mask sensitive fields in audit log values
   */
  private maskSensitiveFields(values: any): any {
    if (!values || typeof values !== 'object') {
      return values;
    }

    const sensitiveFields = ['email', 'phone', 'password', 'ssn', 'creditCard', 'bankAccount'];
    const masked = { ...values };

    for (const field of sensitiveFields) {
      if (masked[field]) {
        if (field === 'email') {
          masked[field] = maskEmail(masked[field]);
        } else if (field === 'phone') {
          masked[field] = maskPhoneNumber(masked[field]);
        } else {
          masked[field] = maskSensitiveData(masked[field]);
        }
      }
    }

    return masked;
  }
}