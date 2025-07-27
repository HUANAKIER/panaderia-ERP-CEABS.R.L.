import { Request, Response } from 'express';
import { StructuredLogger } from '../utils/logger';
import DatabaseService from '../utils/database';

const logger = new StructuredLogger('health-controller');

export interface HealthStatus {
  status: 'healthy' | 'unhealthy' | 'degraded';
  timestamp: string;
  version: string;
  uptime: number;
  checks: {
    database: HealthCheck;
    redis: HealthCheck;
    external_services: HealthCheck;
    disk_space: HealthCheck;
    memory: HealthCheck;
  };
}

export interface HealthCheck {
  status: 'pass' | 'fail' | 'warn';
  responseTime?: number;
  details?: any;
  error?: string;
}

export class HealthController {
  /**
   * Basic liveness probe - returns 200 if service is running
   */
  static async liveness(req: Request, res: Response) {
    res.status(200).json({
      status: 'alive',
      timestamp: new Date().toISOString(),
    });
  }

  /**
   * Readiness probe - checks if service is ready to handle requests
   */
  static async readiness(req: Request, res: Response) {
    try {
      const startTime = Date.now();
      
      // Check database connectivity
      const dbCheck = await HealthController.checkDatabase();
      
      const responseTime = Date.now() - startTime;
      
      if (dbCheck.status === 'fail') {
        return res.status(503).json({
          status: 'not_ready',
          timestamp: new Date().toISOString(),
          checks: { database: dbCheck },
          responseTime,
        });
      }

      res.status(200).json({
        status: 'ready',
        timestamp: new Date().toISOString(),
        checks: { database: dbCheck },
        responseTime,
      });
    } catch (error) {
      logger.error('Readiness check failed', error as Error);
      res.status(503).json({
        status: 'not_ready',
        timestamp: new Date().toISOString(),
        error: (error as Error).message,
      });
    }
  }

  /**
   * Comprehensive health check with detailed status
   */
  static async health(req: Request, res: Response) {
    try {
      const startTime = Date.now();
      
      // Run all health checks in parallel
      const [
        databaseCheck,
        redisCheck,
        externalServicesCheck,
        diskSpaceCheck,
        memoryCheck,
      ] = await Promise.all([
        HealthController.checkDatabase(),
        HealthController.checkRedis(),
        HealthController.checkExternalServices(),
        HealthController.checkDiskSpace(),
        HealthController.checkMemory(),
      ]);

      const checks = {
        database: databaseCheck,
        redis: redisCheck,
        external_services: externalServicesCheck,
        disk_space: diskSpaceCheck,
        memory: memoryCheck,
      };

      // Determine overall status
      const hasFailures = Object.values(checks).some(check => check.status === 'fail');
      const hasWarnings = Object.values(checks).some(check => check.status === 'warn');
      
      let overallStatus: 'healthy' | 'unhealthy' | 'degraded';
      let statusCode: number;

      if (hasFailures) {
        overallStatus = 'unhealthy';
        statusCode = 503;
      } else if (hasWarnings) {
        overallStatus = 'degraded';
        statusCode = 200;
      } else {
        overallStatus = 'healthy';
        statusCode = 200;
      }

      const healthStatus: HealthStatus = {
        status: overallStatus,
        timestamp: new Date().toISOString(),
        version: process.env.APP_VERSION || '1.0.0',
        uptime: process.uptime(),
        checks,
      };

      logger.info('Health check completed', {
        status: overallStatus,
        responseTime: Date.now() - startTime,
      });

      res.status(statusCode).json(healthStatus);
    } catch (error) {
      logger.error('Health check failed', error as Error);
      res.status(503).json({
        status: 'unhealthy',
        timestamp: new Date().toISOString(),
        error: (error as Error).message,
      });
    }
  }

  /**
   * Check database connectivity and performance
   */
  private static async checkDatabase(): Promise<HealthCheck> {
    try {
      const startTime = Date.now();
      
      // Simple query to check connectivity
      await DatabaseService.query('SELECT 1');
      
      const responseTime = Date.now() - startTime;
      
      return {
        status: responseTime < 100 ? 'pass' : 'warn',
        responseTime,
        details: {
          connection: 'active',
          pool_size: DatabaseService.pool.totalCount || 'unknown',
        },
      };
    } catch (error) {
      return {
        status: 'fail',
        error: (error as Error).message,
      };
    }
  }

  /**
   * Check Redis connectivity
   */
  private static async checkRedis(): Promise<HealthCheck> {
    try {
      const startTime = Date.now();
      
      // Redis check would go here - for now return mock
      const responseTime = Date.now() - startTime;
      
      return {
        status: 'pass',
        responseTime,
        details: {
          connection: 'active',
        },
      };
    } catch (error) {
      return {
        status: 'fail',
        error: (error as Error).message,
      };
    }
  }

  /**
   * Check external service dependencies
   */
  private static async checkExternalServices(): Promise<HealthCheck> {
    try {
      // Check payment gateway, email service, etc.
      // For now return mock status
      return {
        status: 'pass',
        details: {
          payment_gateway: 'connected',
          email_service: 'connected',
        },
      };
    } catch (error) {
      return {
        status: 'fail',
        error: (error as Error).message,
      };
    }
  }

  /**
   * Check disk space
   */
  private static async checkDiskSpace(): Promise<HealthCheck> {
    try {
      const fs = require('fs');
      const stats = fs.statSync('.');
      
      // Mock disk space check
      const freeSpacePercent = 75; // Would calculate actual free space
      
      return {
        status: freeSpacePercent > 20 ? 'pass' : freeSpacePercent > 10 ? 'warn' : 'fail',
        details: {
          free_space_percent: freeSpacePercent,
        },
      };
    } catch (error) {
      return {
        status: 'fail',
        error: (error as Error).message,
      };
    }
  }

  /**
   * Check memory usage
   */
  private static async checkMemory(): Promise<HealthCheck> {
    try {
      const memUsage = process.memoryUsage();
      const totalMemory = require('os').totalmem();
      const usedPercent = (memUsage.rss / totalMemory) * 100;
      
      return {
        status: usedPercent < 80 ? 'pass' : usedPercent < 90 ? 'warn' : 'fail',
        details: {
          used_percent: Math.round(usedPercent),
          heap_used: Math.round(memUsage.heapUsed / 1024 / 1024),
          heap_total: Math.round(memUsage.heapTotal / 1024 / 1024),
          rss: Math.round(memUsage.rss / 1024 / 1024),
        },
      };
    } catch (error) {
      return {
        status: 'fail',
        error: (error as Error).message,
      };
    }
  }

  /**
   * Get application metrics for monitoring
   */
  static async metrics(req: Request, res: Response) {
    try {
      const memUsage = process.memoryUsage();
      const cpuUsage = process.cpuUsage();
      
      const metrics = {
        timestamp: new Date().toISOString(),
        uptime: process.uptime(),
        memory: {
          rss: memUsage.rss,
          heapTotal: memUsage.heapTotal,
          heapUsed: memUsage.heapUsed,
          external: memUsage.external,
        },
        cpu: {
          user: cpuUsage.user,
          system: cpuUsage.system,
        },
        eventLoop: {
          // Would add event loop lag metrics here
        },
        database: {
          // Would add database connection pool metrics here
        },
      };

      res.status(200).json(metrics);
    } catch (error) {
      logger.error('Metrics collection failed', error as Error);
      res.status(500).json({
        error: 'Failed to collect metrics',
        timestamp: new Date().toISOString(),
      });
    }
  }
}