import { Pool } from 'pg';
import { createLogger } from '../utils/logger';
import { SecurityIncidentService, IncidentType, IncidentSeverity } from './security-incident.service';
import { AuditService } from './audit.service';

const logger = createLogger('SecurityMonitoringService');

export interface SecurityMetrics {
  totalRequests: number;
  blockedRequests: number;
  securityIncidents: number;
  criticalIncidents: number;
  averageResponseTime: number;
  uniqueAttackers: number;
  topAttackTypes: { type: string; count: number }[];
  securityScore: number;
}

export interface ThreatIntelligence {
  maliciousIPs: string[];
  suspiciousUserAgents: string[];
  attackPatterns: { pattern: string; severity: string; count: number }[];
  geographicThreats: { country: string; threatLevel: string; count: number }[];
}

export interface SecurityAlert {
  id: string;
  type: 'critical' | 'high' | 'medium' | 'low';
  title: string;
  description: string;
  affectedSystems: string[];
  recommendedActions: string[];
  createdAt: Date;
  acknowledged: boolean;
}

/**
 * Advanced security monitoring and threat detection service
 */
export class SecurityMonitoringService {
  private pool: Pool;
  private securityService: SecurityIncidentService;
  private auditService: AuditService;
  private alertThresholds: Map<string, number> = new Map();
  private realTimeMetrics: Map<string, any> = new Map();

  constructor(pool: Pool, securityService: SecurityIncidentService, auditService: AuditService) {
    this.pool = pool;
    this.securityService = securityService;
    this.auditService = auditService;
    
    // Initialize alert thresholds
    this.alertThresholds.set('failed_logins_per_hour', 50);
    this.alertThresholds.set('sql_injection_attempts_per_hour', 10);
    this.alertThresholds.set('xss_attempts_per_hour', 20);
    this.alertThresholds.set('blocked_ips_per_hour', 5);
    this.alertThresholds.set('critical_incidents_per_day', 3);
    
    // Start monitoring processes
    this.startRealTimeMonitoring();
  }

  /**
   * Get comprehensive security metrics for a tenant
   * @param tenantId Tenant ID
   * @param timeframe Time period for metrics (24h, 7d, 30d)
   * @returns Security metrics
   */
  async getSecurityMetrics(tenantId: string, timeframe: string = '24h'): Promise<SecurityMetrics> {
    try {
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
          startDate.setHours(startDate.getHours() - 24);
      }

      // Get audit statistics
      const auditStats = await this.pool.query(`
        SELECT 
          COUNT(*) as total_requests,
          COUNT(CASE WHEN success = false THEN 1 END) as failed_requests,
          AVG(CAST(metadata->>'duration' AS INTEGER)) as avg_response_time,
          COUNT(DISTINCT source_ip) as unique_ips
        FROM audit_logs
        WHERE tenant_id = $1 AND created_at BETWEEN $2 AND $3
      `, [tenantId, startDate, endDate]);

      // Get security incident statistics
      const incidentStats = await this.pool.query(`
        SELECT 
          COUNT(*) as total_incidents,
          COUNT(CASE WHEN severity = 'critical' THEN 1 END) as critical_incidents,
          COUNT(DISTINCT source_ip) as unique_attackers,
          type,
          COUNT(*) as type_count
        FROM security_incidents
        WHERE tenant_id = $1 AND created_at BETWEEN $2 AND $3
        GROUP BY type
        ORDER BY type_count DESC
      `, [tenantId, startDate, endDate]);

      // Get blocked request statistics
      const blockedStats = await this.pool.query(`
        SELECT COUNT(*) as blocked_requests
        FROM audit_logs
        WHERE tenant_id = $1 
        AND created_at BETWEEN $2 AND $3
        AND (
          error_message LIKE '%blocked%' OR 
          error_message LIKE '%Invalid request%' OR
          success = false
        )
      `, [tenantId, startDate, endDate]);

      const auditData = auditStats.rows[0];
      const blockedData = blockedStats.rows[0];
      const incidentData = incidentStats.rows;

      const totalRequests = parseInt(auditData.total_requests) || 0;
      const blockedRequests = parseInt(blockedData.blocked_requests) || 0;
      const securityIncidents = incidentData.reduce((sum, row) => sum + parseInt(row.type_count), 0);
      const criticalIncidents = parseInt(incidentData.find(row => row.severity === 'critical')?.type_count) || 0;
      const uniqueAttackers = parseInt(auditData.unique_ips) || 0;
      const averageResponseTime = parseFloat(auditData.avg_response_time) || 0;

      // Calculate security score (0-100)
      const securityScore = this.calculateSecurityScore({
        totalRequests,
        blockedRequests,
        securityIncidents,
        criticalIncidents,
        averageResponseTime
      });

      // Get top attack types
      const topAttackTypes = incidentData.map(row => ({
        type: row.type,
        count: parseInt(row.type_count)
      })).slice(0, 5);

      return {
        totalRequests,
        blockedRequests,
        securityIncidents,
        criticalIncidents,
        averageResponseTime,
        uniqueAttackers,
        topAttackTypes,
        securityScore
      };
    } catch (error) {
      logger.error('Failed to get security metrics', { error, tenantId });
      throw new Error('Failed to get security metrics');
    }
  }

  /**
   * Get threat intelligence data
   * @param tenantId Tenant ID
   * @returns Threat intelligence information
   */
  async getThreatIntelligence(tenantId: string): Promise<ThreatIntelligence> {
    try {
      // Get malicious IPs from recent incidents
      const maliciousIPsResult = await this.pool.query(`
        SELECT DISTINCT source_ip, COUNT(*) as incident_count
        FROM security_incidents
        WHERE tenant_id = $1 
        AND created_at > NOW() - INTERVAL '7 days'
        AND severity IN ('high', 'critical')
        GROUP BY source_ip
        ORDER BY incident_count DESC
        LIMIT 50
      `, [tenantId]);

      const maliciousIPs = maliciousIPsResult.rows.map(row => row.source_ip);

      // Get suspicious user agents
      const suspiciousUAResult = await this.pool.query(`
        SELECT DISTINCT user_agent, COUNT(*) as incident_count
        FROM security_incidents
        WHERE tenant_id = $1 
        AND created_at > NOW() - INTERVAL '7 days'
        AND user_agent IS NOT NULL
        GROUP BY user_agent
        ORDER BY incident_count DESC
        LIMIT 20
      `, [tenantId]);

      const suspiciousUserAgents = suspiciousUAResult.rows.map(row => row.user_agent);

      // Get attack patterns
      const attackPatternsResult = await this.pool.query(`
        SELECT 
          type as pattern,
          severity,
          COUNT(*) as count
        FROM security_incidents
        WHERE tenant_id = $1 
        AND created_at > NOW() - INTERVAL '30 days'
        GROUP BY type, severity
        ORDER BY count DESC
      `, [tenantId]);

      const attackPatterns = attackPatternsResult.rows.map(row => ({
        pattern: row.pattern,
        severity: row.severity,
        count: parseInt(row.count)
      }));

      // Mock geographic threats (in real implementation, would use IP geolocation)
      const geographicThreats = [
        { country: 'Unknown', threatLevel: 'medium', count: maliciousIPs.length }
      ];

      return {
        maliciousIPs,
        suspiciousUserAgents,
        attackPatterns,
        geographicThreats
      };
    } catch (error) {
      logger.error('Failed to get threat intelligence', { error, tenantId });
      throw new Error('Failed to get threat intelligence');
    }
  }

  /**
   * Generate security alerts based on current threats
   * @param tenantId Tenant ID
   * @returns List of security alerts
   */
  async generateSecurityAlerts(tenantId: string): Promise<SecurityAlert[]> {
    try {
      const alerts: SecurityAlert[] = [];
      const now = new Date();
      const oneHourAgo = new Date(now.getTime() - 60 * 60 * 1000);
      const oneDayAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000);

      // Check for excessive failed logins
      const failedLoginsResult = await this.pool.query(`
        SELECT COUNT(*) as failed_logins
        FROM audit_logs
        WHERE tenant_id = $1 
        AND action = 'login'
        AND success = false
        AND created_at > $2
      `, [tenantId, oneHourAgo]);

      const failedLogins = parseInt(failedLoginsResult.rows[0].failed_logins);
      if (failedLogins > this.alertThresholds.get('failed_logins_per_hour')!) {
        alerts.push({
          id: `failed-logins-${Date.now()}`,
          type: 'high',
          title: 'Excessive Failed Login Attempts',
          description: `${failedLogins} failed login attempts detected in the last hour`,
          affectedSystems: ['authentication'],
          recommendedActions: [
            'Review failed login attempts',
            'Consider implementing additional rate limiting',
            'Check for brute force attacks'
          ],
          createdAt: now,
          acknowledged: false
        });
      }

      // Check for SQL injection attempts
      const sqlInjectionResult = await this.pool.query(`
        SELECT COUNT(*) as sql_attempts
        FROM security_incidents
        WHERE tenant_id = $1 
        AND type = 'sql_injection_attempt'
        AND created_at > $2
      `, [tenantId, oneHourAgo]);

      const sqlAttempts = parseInt(sqlInjectionResult.rows[0].sql_attempts);
      if (sqlAttempts > this.alertThresholds.get('sql_injection_attempts_per_hour')!) {
        alerts.push({
          id: `sql-injection-${Date.now()}`,
          type: 'critical',
          title: 'Multiple SQL Injection Attempts',
          description: `${sqlAttempts} SQL injection attempts detected in the last hour`,
          affectedSystems: ['database', 'api'],
          recommendedActions: [
            'Review database query logs',
            'Verify input validation is working',
            'Consider blocking attacking IPs'
          ],
          createdAt: now,
          acknowledged: false
        });
      }

      // Check for critical incidents
      const criticalIncidentsResult = await this.pool.query(`
        SELECT COUNT(*) as critical_incidents
        FROM security_incidents
        WHERE tenant_id = $1 
        AND severity = 'critical'
        AND created_at > $2
      `, [tenantId, oneDayAgo]);

      const criticalIncidents = parseInt(criticalIncidentsResult.rows[0].critical_incidents);
      if (criticalIncidents > this.alertThresholds.get('critical_incidents_per_day')!) {
        alerts.push({
          id: `critical-incidents-${Date.now()}`,
          type: 'critical',
          title: 'Multiple Critical Security Incidents',
          description: `${criticalIncidents} critical security incidents in the last 24 hours`,
          affectedSystems: ['all'],
          recommendedActions: [
            'Immediate security review required',
            'Escalate to security team',
            'Consider emergency response procedures'
          ],
          createdAt: now,
          acknowledged: false
        });
      }

      // Check for unusual data access patterns
      const dataAccessResult = await this.pool.query(`
        SELECT 
          user_id,
          COUNT(*) as access_count,
          COUNT(DISTINCT resource) as unique_resources
        FROM data_access_logs
        WHERE tenant_id = $1 
        AND created_at > $2
        GROUP BY user_id
        HAVING COUNT(*) > 100 OR COUNT(DISTINCT resource) > 20
      `, [tenantId, oneHourAgo]);

      if (dataAccessResult.rows.length > 0) {
        alerts.push({
          id: `unusual-access-${Date.now()}`,
          type: 'medium',
          title: 'Unusual Data Access Patterns',
          description: `Detected unusual data access patterns from ${dataAccessResult.rows.length} users`,
          affectedSystems: ['data-access'],
          recommendedActions: [
            'Review user access patterns',
            'Verify legitimate business need',
            'Consider additional monitoring'
          ],
          createdAt: now,
          acknowledged: false
        });
      }

      return alerts;
    } catch (error) {
      logger.error('Failed to generate security alerts', { error, tenantId });
      throw new Error('Failed to generate security alerts');
    }
  }

  /**
   * Perform automated security health check
   * @param tenantId Tenant ID
   * @returns Health check results
   */
  async performSecurityHealthCheck(tenantId: string): Promise<any> {
    try {
      const healthCheck = {
        timestamp: new Date(),
        tenantId,
        checks: {
          encryption: await this.checkEncryptionHealth(),
          authentication: await this.checkAuthenticationHealth(tenantId),
          dataAccess: await this.checkDataAccessHealth(tenantId),
          incidentResponse: await this.checkIncidentResponseHealth(tenantId),
          compliance: await this.checkComplianceHealth(tenantId)
        },
        overallScore: 0,
        recommendations: [] as string[]
      };

      // Calculate overall health score
      const scores = Object.values(healthCheck.checks).map((check: any) => check.score);
      healthCheck.overallScore = scores.reduce((sum, score) => sum + score, 0) / scores.length;

      // Generate recommendations based on failed checks
      for (const [checkName, checkResult] of Object.entries(healthCheck.checks)) {
        const result = checkResult as any;
        if (result.score < 80) {
          healthCheck.recommendations.push(`Improve ${checkName}: ${result.issues.join(', ')}`);
        }
      }

      return healthCheck;
    } catch (error) {
      logger.error('Failed to perform security health check', { error, tenantId });
      throw new Error('Failed to perform security health check');
    }
  }

  /**
   * Start real-time security monitoring
   */
  private startRealTimeMonitoring(): void {
    // Monitor for attack patterns every minute
    setInterval(async () => {
      try {
        await this.detectAttackPatterns();
      } catch (error) {
        logger.error('Attack pattern detection failed', { error });
      }
    }, 60 * 1000); // 1 minute

    // Update threat intelligence every 5 minutes
    setInterval(async () => {
      try {
        await this.updateThreatIntelligence();
      } catch (error) {
        logger.error('Threat intelligence update failed', { error });
      }
    }, 5 * 60 * 1000); // 5 minutes

    // Generate security reports every hour
    setInterval(async () => {
      try {
        await this.generateHourlySecurityReport();
      } catch (error) {
        logger.error('Hourly security report generation failed', { error });
      }
    }, 60 * 60 * 1000); // 1 hour

    logger.info('Real-time security monitoring started');
  }

  /**
   * Calculate security score based on metrics
   */
  private calculateSecurityScore(metrics: any): number {
    let score = 100;

    // Deduct points for blocked requests
    if (metrics.totalRequests > 0) {
      const blockedRatio = metrics.blockedRequests / metrics.totalRequests;
      score -= blockedRatio * 30; // Max 30 points deduction
    }

    // Deduct points for security incidents
    if (metrics.totalRequests > 0) {
      const incidentRatio = metrics.securityIncidents / metrics.totalRequests;
      score -= incidentRatio * 40; // Max 40 points deduction
    }

    // Deduct points for critical incidents
    score -= metrics.criticalIncidents * 10; // 10 points per critical incident

    // Deduct points for slow response times
    if (metrics.averageResponseTime > 1000) {
      score -= Math.min(20, (metrics.averageResponseTime - 1000) / 100);
    }

    return Math.max(0, Math.min(100, score));
  }

  /**
   * Check encryption health
   */
  private async checkEncryptionHealth(): Promise<any> {
    const issues = [];
    let score = 100;

    // Check if encryption keys are properly configured
    if (!process.env.ENCRYPTION_KEY) {
      issues.push('Encryption key not configured');
      score -= 50;
    }

    if (!process.env.MASTER_KEY) {
      issues.push('Master key not configured');
      score -= 30;
    }

    return { score, issues, status: score >= 80 ? 'healthy' : 'warning' };
  }

  /**
   * Check authentication health
   */
  private async checkAuthenticationHealth(tenantId: string): Promise<any> {
    const issues = [];
    let score = 100;

    try {
      // Check for recent authentication failures
      const failureResult = await this.pool.query(`
        SELECT COUNT(*) as failures
        FROM audit_logs
        WHERE tenant_id = $1 
        AND action = 'login'
        AND success = false
        AND created_at > NOW() - INTERVAL '1 hour'
      `, [tenantId]);

      const failures = parseInt(failureResult.rows[0].failures);
      if (failures > 20) {
        issues.push('High authentication failure rate');
        score -= 20;
      }

      return { score, issues, status: score >= 80 ? 'healthy' : 'warning' };
    } catch (error) {
      return { score: 0, issues: ['Authentication health check failed'], status: 'error' };
    }
  }

  /**
   * Check data access health
   */
  private async checkDataAccessHealth(tenantId: string): Promise<any> {
    const issues = [];
    let score = 100;

    try {
      // Check for excessive data access
      const accessResult = await this.pool.query(`
        SELECT COUNT(*) as access_count
        FROM data_access_logs
        WHERE tenant_id = $1 
        AND created_at > NOW() - INTERVAL '1 hour'
      `, [tenantId]);

      const accessCount = parseInt(accessResult.rows[0].access_count);
      if (accessCount > 1000) {
        issues.push('Excessive data access detected');
        score -= 15;
      }

      return { score, issues, status: score >= 80 ? 'healthy' : 'warning' };
    } catch (error) {
      return { score: 0, issues: ['Data access health check failed'], status: 'error' };
    }
  }

  /**
   * Check incident response health
   */
  private async checkIncidentResponseHealth(tenantId: string): Promise<any> {
    const issues = [];
    let score = 100;

    try {
      // Check for unresolved incidents
      const unresolvedResult = await this.pool.query(`
        SELECT COUNT(*) as unresolved
        FROM security_incidents
        WHERE tenant_id = $1 
        AND status NOT IN ('resolved', 'closed')
        AND created_at < NOW() - INTERVAL '24 hours'
      `, [tenantId]);

      const unresolved = parseInt(unresolvedResult.rows[0].unresolved);
      if (unresolved > 0) {
        issues.push(`${unresolved} unresolved incidents older than 24 hours`);
        score -= unresolved * 10;
      }

      return { score, issues, status: score >= 80 ? 'healthy' : 'warning' };
    } catch (error) {
      return { score: 0, issues: ['Incident response health check failed'], status: 'error' };
    }
  }

  /**
   * Check compliance health
   */
  private async checkComplianceHealth(tenantId: string): Promise<any> {
    const issues = [];
    let score = 100;

    try {
      // Check audit log completeness
      const auditResult = await this.pool.query(`
        SELECT COUNT(*) as audit_count
        FROM audit_logs
        WHERE tenant_id = $1 
        AND created_at > NOW() - INTERVAL '24 hours'
      `, [tenantId]);

      const auditCount = parseInt(auditResult.rows[0].audit_count);
      if (auditCount === 0) {
        issues.push('No audit logs in last 24 hours');
        score -= 30;
      }

      return { score, issues, status: score >= 80 ? 'healthy' : 'warning' };
    } catch (error) {
      return { score: 0, issues: ['Compliance health check failed'], status: 'error' };
    }
  }

  /**
   * Detect attack patterns in real-time
   */
  private async detectAttackPatterns(): Promise<void> {
    // This would implement real-time pattern detection
    // For now, just log that monitoring is active
    logger.debug('Attack pattern detection running');
  }

  /**
   * Update threat intelligence data
   */
  private async updateThreatIntelligence(): Promise<void> {
    // This would update threat intelligence from external sources
    // For now, just log that update is running
    logger.debug('Threat intelligence update running');
  }

  /**
   * Generate hourly security report
   */
  private async generateHourlySecurityReport(): Promise<void> {
    // This would generate and store hourly security reports
    // For now, just log that report generation is running
    logger.debug('Hourly security report generation running');
  }
}