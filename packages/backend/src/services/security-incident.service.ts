import { Pool } from 'pg';
import { createLogger } from '../utils/logger';
import { AuditService } from './audit.service';

const logger = createLogger('SecurityIncidentService');

export interface SecurityIncident {
  id?: string;
  tenantId: string;
  type: IncidentType;
  severity: IncidentSeverity;
  description: string;
  sourceIp: string;
  userAgent?: string;
  userId?: string;
  affectedResources: string[];
  detectionMethod: DetectionMethod;
  status: IncidentStatus;
  createdAt: Date;
  resolvedAt?: Date;
  responseActions: string[];
}

export enum IncidentType {
  BRUTE_FORCE_ATTACK = 'brute_force_attack',
  SUSPICIOUS_LOGIN = 'suspicious_login',
  DATA_BREACH_ATTEMPT = 'data_breach_attempt',
  UNAUTHORIZED_ACCESS = 'unauthorized_access',
  SQL_INJECTION_ATTEMPT = 'sql_injection_attempt',
  XSS_ATTEMPT = 'xss_attempt',
  RATE_LIMIT_EXCEEDED = 'rate_limit_exceeded',
  PRIVILEGE_ESCALATION = 'privilege_escalation',
  DATA_EXFILTRATION = 'data_exfiltration',
  MALWARE_DETECTED = 'malware_detected'
}

export enum IncidentSeverity {
  LOW = 'low',
  MEDIUM = 'medium',
  HIGH = 'high',
  CRITICAL = 'critical'
}

export enum DetectionMethod {
  AUTOMATED = 'automated',
  MANUAL = 'manual',
  USER_REPORT = 'user_report',
  THIRD_PARTY = 'third_party'
}

export enum IncidentStatus {
  OPEN = 'open',
  INVESTIGATING = 'investigating',
  CONTAINED = 'contained',
  RESOLVED = 'resolved',
  CLOSED = 'closed'
}

export interface ThreatIndicator {
  type: string;
  value: string;
  confidence: number;
  source: string;
  createdAt: Date;
}

/**
 * Service for detecting and responding to security incidents
 */
export class SecurityIncidentService {
  private pool: Pool;
  private auditService: AuditService;
  private suspiciousIPs: Map<string, { attempts: number; lastAttempt: Date }> = new Map();
  private blockedIPs: Set<string> = new Set();

  constructor(pool: Pool, auditService: AuditService) {
    this.pool = pool;
    this.auditService = auditService;
    
    // Start monitoring processes
    this.startThreatMonitoring();
  }

  /**
   * Report a security incident
   * @param incident Security incident details
   * @returns Created incident ID
   */
  async reportIncident(incident: Omit<SecurityIncident, 'id' | 'createdAt'>): Promise<string> {
    try {
      const result = await this.pool.query(`
        INSERT INTO security_incidents (
          tenant_id, type, severity, description, source_ip, user_agent,
          user_id, affected_resources, detection_method, status, response_actions, created_at
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, NOW())
        RETURNING id
      `, [
        incident.tenantId,
        incident.type,
        incident.severity,
        incident.description,
        incident.sourceIp,
        incident.userAgent,
        incident.userId,
        JSON.stringify(incident.affectedResources),
        incident.detectionMethod,
        incident.status,
        JSON.stringify(incident.responseActions)
      ]);

      const incidentId = result.rows[0].id;

      // Log the incident
      logger.warn('Security incident reported', {
        incidentId,
        type: incident.type,
        severity: incident.severity,
        tenantId: incident.tenantId,
        sourceIp: incident.sourceIp
      });

      // Trigger automated response
      await this.triggerAutomatedResponse(incidentId, incident);

      // Notify security team for high/critical incidents
      if (incident.severity === IncidentSeverity.HIGH || incident.severity === IncidentSeverity.CRITICAL) {
        await this.notifySecurityTeam(incidentId, incident);
      }

      return incidentId;
    } catch (error) {
      logger.error('Failed to report security incident', { error, incident });
      throw new Error('Failed to report security incident');
    }
  }

  /**
   * Detect brute force attacks
   * @param ip Source IP address
   * @param tenantId Tenant ID
   * @param userId User ID (if known)
   * @returns True if brute force attack detected
   */
  async detectBruteForceAttack(ip: string, tenantId: string, userId?: string): Promise<boolean> {
    const key = `${ip}:${tenantId}`;
    const now = new Date();
    const timeWindow = 15 * 60 * 1000; // 15 minutes
    const maxAttempts = 10;

    // Get current attempts for this IP/tenant combination
    const current = this.suspiciousIPs.get(key) || { attempts: 0, lastAttempt: new Date(0) };

    // Reset counter if time window has passed
    if (now.getTime() - current.lastAttempt.getTime() > timeWindow) {
      current.attempts = 0;
    }

    current.attempts++;
    current.lastAttempt = now;
    this.suspiciousIPs.set(key, current);

    // Check if threshold exceeded
    if (current.attempts >= maxAttempts) {
      await this.reportIncident({
        tenantId,
        type: IncidentType.BRUTE_FORCE_ATTACK,
        severity: IncidentSeverity.HIGH,
        description: `Brute force attack detected from IP ${ip} with ${current.attempts} attempts`,
        sourceIp: ip,
        userId,
        affectedResources: ['authentication'],
        detectionMethod: DetectionMethod.AUTOMATED,
        status: IncidentStatus.OPEN,
        responseActions: ['ip_blocked', 'user_notified']
      });

      // Block the IP
      this.blockedIPs.add(ip);
      
      return true;
    }

    return false;
  }

  /**
   * Detect suspicious login patterns
   * @param userId User ID
   * @param tenantId Tenant ID
   * @param ip Source IP
   * @param userAgent User agent
   * @returns True if suspicious activity detected
   */
  async detectSuspiciousLogin(userId: string, tenantId: string, ip: string, userAgent: string): Promise<boolean> {
    try {
      // Check for logins from new locations/devices
      const recentLogins = await this.pool.query(`
        SELECT source_ip, user_agent, created_at
        FROM audit_logs
        WHERE user_id = $1 AND tenant_id = $2 AND action = 'login'
        AND created_at > NOW() - INTERVAL '30 days'
        ORDER BY created_at DESC
        LIMIT 10
      `, [userId, tenantId]);

      const knownIPs = new Set(recentLogins.rows.map(row => row.source_ip));
      const knownUserAgents = new Set(recentLogins.rows.map(row => row.user_agent));

      const isNewIP = !knownIPs.has(ip);
      const isNewDevice = !knownUserAgents.has(userAgent);

      // Check for rapid successive logins from different locations
      const rapidLogins = recentLogins.rows.filter(row => {
        const timeDiff = new Date().getTime() - new Date(row.created_at).getTime();
        return timeDiff < 5 * 60 * 1000; // 5 minutes
      });

      const hasRapidLogins = rapidLogins.length > 0 && rapidLogins.some(row => row.source_ip !== ip);

      if ((isNewIP && isNewDevice) || hasRapidLogins) {
        await this.reportIncident({
          tenantId,
          type: IncidentType.SUSPICIOUS_LOGIN,
          severity: IncidentSeverity.MEDIUM,
          description: `Suspicious login detected for user ${userId} from ${ip}`,
          sourceIp: ip,
          userAgent,
          userId,
          affectedResources: ['user_account'],
          detectionMethod: DetectionMethod.AUTOMATED,
          status: IncidentStatus.OPEN,
          responseActions: ['user_notified', 'additional_verification_required']
        });

        return true;
      }

      return false;
    } catch (error) {
      logger.error('Failed to detect suspicious login', { error, userId, tenantId, ip });
      return false;
    }
  }

  /**
   * Detect SQL injection attempts
   * @param query SQL query or input
   * @param ip Source IP
   * @param tenantId Tenant ID
   * @param userId User ID (if known)
   * @returns True if SQL injection detected
   */
  async detectSQLInjection(query: string, ip: string, tenantId: string, userId?: string): Promise<boolean> {
    const sqlInjectionPatterns = [
      /(\b(SELECT|INSERT|UPDATE|DELETE|DROP|CREATE|ALTER|EXEC|UNION)\b)/i,
      /(--|\/\*|\*\/)/,
      /(\b(OR|AND)\b\s+\d+\s*=\s*\d+)/i,
      /(\b(OR|AND)\b\s+['"]\w+['"]?\s*=\s*['"]\w+['"]?)/i,
      /(UNION\s+SELECT)/i,
      /(INFORMATION_SCHEMA|SYSOBJECTS|SYSCOLUMNS)/i
    ];

    const isSQLInjection = sqlInjectionPatterns.some(pattern => pattern.test(query));

    if (isSQLInjection) {
      await this.reportIncident({
        tenantId,
        type: IncidentType.SQL_INJECTION_ATTEMPT,
        severity: IncidentSeverity.HIGH,
        description: `SQL injection attempt detected from IP ${ip}`,
        sourceIp: ip,
        userId,
        affectedResources: ['database'],
        detectionMethod: DetectionMethod.AUTOMATED,
        status: IncidentStatus.OPEN,
        responseActions: ['request_blocked', 'ip_flagged']
      });

      return true;
    }

    return false;
  }

  /**
   * Detect XSS attempts
   * @param input User input
   * @param ip Source IP
   * @param tenantId Tenant ID
   * @param userId User ID (if known)
   * @returns True if XSS detected
   */
  async detectXSS(input: string, ip: string, tenantId: string, userId?: string): Promise<boolean> {
    const xssPatterns = [
      /<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi,
      /javascript:/i,
      /on\w+\s*=/i,
      /<iframe\b[^<]*(?:(?!<\/iframe>)<[^<]*)*<\/iframe>/gi,
      /<object\b[^<]*(?:(?!<\/object>)<[^<]*)*<\/object>/gi,
      /<embed\b[^>]*>/gi
    ];

    const isXSS = xssPatterns.some(pattern => pattern.test(input));

    if (isXSS) {
      await this.reportIncident({
        tenantId,
        type: IncidentType.XSS_ATTEMPT,
        severity: IncidentSeverity.MEDIUM,
        description: `XSS attempt detected from IP ${ip}`,
        sourceIp: ip,
        userId,
        affectedResources: ['web_application'],
        detectionMethod: DetectionMethod.AUTOMATED,
        status: IncidentStatus.OPEN,
        responseActions: ['input_sanitized', 'request_blocked']
      });

      return true;
    }

    return false;
  }

  /**
   * Check if an IP is blocked
   * @param ip IP address to check
   * @returns True if IP is blocked
   */
  isIPBlocked(ip: string): boolean {
    return this.blockedIPs.has(ip);
  }

  /**
   * Block an IP address
   * @param ip IP address to block
   * @param reason Reason for blocking
   * @param tenantId Tenant ID
   */
  async blockIP(ip: string, reason: string, tenantId: string): Promise<void> {
    this.blockedIPs.add(ip);
    
    await this.pool.query(`
      INSERT INTO blocked_ips (ip_address, reason, tenant_id, blocked_at)
      VALUES ($1, $2, $3, NOW())
      ON CONFLICT (ip_address) DO UPDATE SET
        reason = EXCLUDED.reason,
        blocked_at = EXCLUDED.blocked_at
    `, [ip, reason, tenantId]);

    logger.warn('IP address blocked', { ip, reason, tenantId });
  }

  /**
   * Unblock an IP address
   * @param ip IP address to unblock
   */
  async unblockIP(ip: string): Promise<void> {
    this.blockedIPs.delete(ip);
    
    await this.pool.query(`
      DELETE FROM blocked_ips WHERE ip_address = $1
    `, [ip]);

    logger.info('IP address unblocked', { ip });
  }

  /**
   * Get security incidents for a tenant
   * @param tenantId Tenant ID
   * @param limit Number of incidents to return
   * @param offset Offset for pagination
   * @returns List of security incidents
   */
  async getIncidents(tenantId: string, limit: number = 50, offset: number = 0): Promise<SecurityIncident[]> {
    try {
      const result = await this.pool.query(`
        SELECT * FROM security_incidents
        WHERE tenant_id = $1
        ORDER BY created_at DESC
        LIMIT $2 OFFSET $3
      `, [tenantId, limit, offset]);

      return result.rows.map(row => ({
        id: row.id,
        tenantId: row.tenant_id,
        type: row.type,
        severity: row.severity,
        description: row.description,
        sourceIp: row.source_ip,
        userAgent: row.user_agent,
        userId: row.user_id,
        affectedResources: JSON.parse(row.affected_resources || '[]'),
        detectionMethod: row.detection_method,
        status: row.status,
        createdAt: row.created_at,
        resolvedAt: row.resolved_at,
        responseActions: JSON.parse(row.response_actions || '[]')
      }));
    } catch (error) {
      logger.error('Failed to get security incidents', { error, tenantId });
      throw new Error('Failed to get security incidents');
    }
  }

  /**
   * Update incident status
   * @param incidentId Incident ID
   * @param status New status
   * @param responseActions Additional response actions
   */
  async updateIncidentStatus(incidentId: string, status: IncidentStatus, responseActions: string[] = []): Promise<void> {
    try {
      const resolvedAt = status === IncidentStatus.RESOLVED || status === IncidentStatus.CLOSED ? new Date() : null;

      await this.pool.query(`
        UPDATE security_incidents
        SET status = $1, resolved_at = $2, response_actions = response_actions || $3, updated_at = NOW()
        WHERE id = $4
      `, [status, resolvedAt, JSON.stringify(responseActions), incidentId]);

      logger.info('Security incident status updated', { incidentId, status });
    } catch (error) {
      logger.error('Failed to update incident status', { error, incidentId, status });
      throw new Error('Failed to update incident status');
    }
  }

  /**
   * Start threat monitoring processes
   */
  private startThreatMonitoring(): void {
    // Clean up old suspicious IP records every hour
    setInterval(() => {
      const now = new Date();
      const cutoff = 24 * 60 * 60 * 1000; // 24 hours

      for (const [key, data] of this.suspiciousIPs.entries()) {
        if (now.getTime() - data.lastAttempt.getTime() > cutoff) {
          this.suspiciousIPs.delete(key);
        }
      }
    }, 60 * 60 * 1000); // 1 hour

    logger.info('Threat monitoring started');
  }

  /**
   * Trigger automated response to security incident
   * @param incidentId Incident ID
   * @param incident Incident details
   */
  private async triggerAutomatedResponse(incidentId: string, incident: Omit<SecurityIncident, 'id' | 'createdAt'>): Promise<void> {
    try {
      const responses: string[] = [];

      // Automated responses based on incident type
      switch (incident.type) {
        case IncidentType.BRUTE_FORCE_ATTACK:
          await this.blockIP(incident.sourceIp, 'Brute force attack', incident.tenantId);
          responses.push('ip_blocked');
          break;

        case IncidentType.SQL_INJECTION_ATTEMPT:
        case IncidentType.XSS_ATTEMPT:
          await this.blockIP(incident.sourceIp, `${incident.type} attempt`, incident.tenantId);
          responses.push('ip_blocked');
          break;

        case IncidentType.SUSPICIOUS_LOGIN:
          // Could trigger additional verification requirements
          responses.push('additional_verification_required');
          break;
      }

      // Update incident with automated responses
      if (responses.length > 0) {
        await this.updateIncidentStatus(incidentId, IncidentStatus.CONTAINED, responses);
      }
    } catch (error) {
      logger.error('Failed to trigger automated response', { error, incidentId });
    }
  }

  /**
   * Notify security team of critical incidents
   * @param incidentId Incident ID
   * @param incident Incident details
   */
  private async notifySecurityTeam(incidentId: string, incident: Omit<SecurityIncident, 'id' | 'createdAt'>): Promise<void> {
    try {
      // In a real implementation, this would send notifications via email, Slack, PagerDuty, etc.
      logger.error('CRITICAL SECURITY INCIDENT', {
        incidentId,
        type: incident.type,
        severity: incident.severity,
        description: incident.description,
        sourceIp: incident.sourceIp,
        tenantId: incident.tenantId
      });

      // Could integrate with external alerting systems here
    } catch (error) {
      logger.error('Failed to notify security team', { error, incidentId });
    }
  }
}