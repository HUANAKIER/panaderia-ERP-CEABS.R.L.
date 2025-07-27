import { StructuredLogger } from '../utils/logger';
import DatabaseService from '../utils/database';

const logger = new StructuredLogger('monitoring-service');

export interface MetricData {
  name: string;
  value: number;
  timestamp: Date;
  tags: Record<string, string>;
  tenantId?: string;
}

export interface AlertRule {
  id: string;
  name: string;
  metric: string;
  condition: 'gt' | 'lt' | 'eq';
  threshold: number;
  duration: number; // seconds
  enabled: boolean;
  tenantId?: string;
}

export class MonitoringService {
  private static metrics: Map<string, MetricData[]> = new Map();
  private static alerts: AlertRule[] = [];

  /**
   * Record a metric value
   */
  static recordMetric(name: string, value: number, tags: Record<string, string> = {}, tenantId?: string) {
    const metric: MetricData = {
      name,
      value,
      timestamp: new Date(),
      tags,
      tenantId,
    };

    if (!this.metrics.has(name)) {
      this.metrics.set(name, []);
    }

    const metricHistory = this.metrics.get(name)!;
    metricHistory.push(metric);

    // Keep only last 1000 data points per metric
    if (metricHistory.length > 1000) {
      metricHistory.shift();
    }

    // Check alerts
    this.checkAlerts(name, value, tenantId);

    logger.debug('Metric recorded', {
      metric: name,
      value,
      tags,
      tenantId,
    });
  }

  /**
   * Get metric history
   */
  static getMetrics(name: string, tenantId?: string, limit: number = 100): MetricData[] {
    const metrics = this.metrics.get(name) || [];
    
    let filtered = metrics;
    if (tenantId) {
      filtered = metrics.filter(m => m.tenantId === tenantId);
    }

    return filtered.slice(-limit);
  }

  /**
   * Get all available metric names
   */
  static getMetricNames(): string[] {
    return Array.from(this.metrics.keys());
  }

  /**
   * Record business metrics
   */
  static recordBusinessMetric(event: string, value: number = 1, tenantId?: string) {
    this.recordMetric(`business.${event}`, value, { type: 'business' }, tenantId);
  }

  /**
   * Record performance metrics
   */
  static recordPerformanceMetric(operation: string, duration: number, tenantId?: string) {
    this.recordMetric(`performance.${operation}`, duration, { type: 'performance' }, tenantId);
  }

  /**
   * Record error metrics
   */
  static recordErrorMetric(error: string, tenantId?: string) {
    this.recordMetric(`errors.${error}`, 1, { type: 'error' }, tenantId);
  }

  /**
   * Add alert rule
   */
  static addAlertRule(rule: AlertRule) {
    this.alerts.push(rule);
    logger.info('Alert rule added', { rule: rule.name, metric: rule.metric });
  }

  /**
   * Check alerts for a metric
   */
  private static checkAlerts(metricName: string, value: number, tenantId?: string) {
    const relevantAlerts = this.alerts.filter(alert => 
      alert.metric === metricName && 
      alert.enabled &&
      (!alert.tenantId || alert.tenantId === tenantId)
    );

    for (const alert of relevantAlerts) {
      let triggered = false;

      switch (alert.condition) {
        case 'gt':
          triggered = value > alert.threshold;
          break;
        case 'lt':
          triggered = value < alert.threshold;
          break;
        case 'eq':
          triggered = value === alert.threshold;
          break;
      }

      if (triggered) {
        this.triggerAlert(alert, value, tenantId);
      }
    }
  }

  /**
   * Trigger an alert
   */
  private static triggerAlert(alert: AlertRule, value: number, tenantId?: string) {
    logger.warn('Alert triggered', {
      alert: alert.name,
      metric: alert.metric,
      value,
      threshold: alert.threshold,
      condition: alert.condition,
      tenantId,
    });

    // Here you would integrate with alerting systems like:
    // - PagerDuty
    // - Slack
    // - Email notifications
    // - SMS alerts
  }

  /**
   * Get system health metrics
   */
  static getSystemMetrics() {
    const memUsage = process.memoryUsage();
    const cpuUsage = process.cpuUsage();

    return {
      memory: {
        rss: memUsage.rss,
        heapTotal: memUsage.heapTotal,
        heapUsed: memUsage.heapUsed,
        heapUsedPercent: (memUsage.heapUsed / memUsage.heapTotal) * 100,
      },
      cpu: {
        user: cpuUsage.user,
        system: cpuUsage.system,
      },
      uptime: process.uptime(),
      timestamp: new Date().toISOString(),
    };
  }

  /**
   * Get business metrics summary
   */
  static async getBusinessMetrics(tenantId?: string) {
    try {
      // Get metrics from database
      const query = `
        SELECT 
          DATE_TRUNC('day', created_at) as date,
          COUNT(*) as orders_count,
          SUM(total_amount) as revenue
        FROM orders 
        WHERE ($1::uuid IS NULL OR tenant_id = $1)
          AND created_at >= NOW() - INTERVAL '30 days'
        GROUP BY DATE_TRUNC('day', created_at)
        ORDER BY date DESC
      `;

      const result = await DatabaseService.query(query, [tenantId]);

      return {
        daily_metrics: result.rows,
        summary: {
          total_orders: result.rows.reduce((sum: number, row: any) => sum + parseInt(row.orders_count), 0),
          total_revenue: result.rows.reduce((sum: number, row: any) => sum + parseFloat(row.revenue || 0), 0),
        },
      };
    } catch (error) {
      logger.error('Failed to get business metrics', error as Error, { tenantId });
      throw error;
    }
  }

  /**
   * Initialize default alert rules
   */
  static initializeDefaultAlerts() {
    const defaultAlerts: AlertRule[] = [
      {
        id: 'high-memory-usage',
        name: 'High Memory Usage',
        metric: 'system.memory.heap_used_percent',
        condition: 'gt',
        threshold: 85,
        duration: 300,
        enabled: true,
      },
      {
        id: 'high-error-rate',
        name: 'High Error Rate',
        metric: 'errors.http_5xx',
        condition: 'gt',
        threshold: 10,
        duration: 60,
        enabled: true,
      },
      {
        id: 'slow-response-time',
        name: 'Slow Response Time',
        metric: 'performance.http_request',
        condition: 'gt',
        threshold: 2000,
        duration: 120,
        enabled: true,
      },
    ];

    defaultAlerts.forEach(alert => this.addAlertRule(alert));
  }

  /**
   * Start metrics collection
   */
  static startMetricsCollection() {
    // Collect system metrics every 30 seconds
    setInterval(() => {
      const systemMetrics = this.getSystemMetrics();
      
      this.recordMetric('system.memory.rss', systemMetrics.memory.rss);
      this.recordMetric('system.memory.heap_total', systemMetrics.memory.heapTotal);
      this.recordMetric('system.memory.heap_used', systemMetrics.memory.heapUsed);
      this.recordMetric('system.memory.heap_used_percent', systemMetrics.memory.heapUsedPercent);
      this.recordMetric('system.cpu.user', systemMetrics.cpu.user);
      this.recordMetric('system.cpu.system', systemMetrics.cpu.system);
      this.recordMetric('system.uptime', systemMetrics.uptime);
    }, 30000);

    logger.info('Metrics collection started');
  }
}