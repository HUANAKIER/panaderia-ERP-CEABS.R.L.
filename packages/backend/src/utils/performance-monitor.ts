import { performance } from 'perf_hooks';
import { logger } from './logger';

export interface PerformanceMetric {
  name: string;
  duration: number;
  timestamp: Date;
  metadata?: any;
}

export class PerformanceMonitor {
  private static metrics: PerformanceMetric[] = [];
  private static activeTimers: Map<string, number> = new Map();

  static startTimer(name: string, metadata?: any): void {
    const startTime = performance.now();
    this.activeTimers.set(name, startTime);
    
    if (metadata) {
      logger.debug(`Performance timer started: ${name}`, metadata);
    }
  }

  static endTimer(name: string, metadata?: any): number {
    const endTime = performance.now();
    const startTime = this.activeTimers.get(name);
    
    if (!startTime) {
      logger.warn(`Performance timer '${name}' was not started`);
      return 0;
    }

    const duration = endTime - startTime;
    this.activeTimers.delete(name);

    const metric: PerformanceMetric = {
      name,
      duration,
      timestamp: new Date(),
      metadata
    };

    this.metrics.push(metric);

    // Log slow operations
    if (duration > 1000) { // More than 1 second
      logger.warn(`Slow operation detected: ${name} took ${duration.toFixed(2)}ms`, metadata);
    }

    return duration;
  }

  static async measureAsync<T>(
    name: string,
    operation: () => Promise<T>,
    metadata?: any
  ): Promise<{ result: T; duration: number }> {
    this.startTimer(name, metadata);
    
    try {
      const result = await operation();
      const duration = this.endTimer(name, metadata);
      return { result, duration };
    } catch (error) {
      this.endTimer(name, { ...metadata, error: error.message });
      throw error;
    }
  }

  static measure<T>(
    name: string,
    operation: () => T,
    metadata?: any
  ): { result: T; duration: number } {
    this.startTimer(name, metadata);
    
    try {
      const result = operation();
      const duration = this.endTimer(name, metadata);
      return { result, duration };
    } catch (error) {
      this.endTimer(name, { ...metadata, error: error.message });
      throw error;
    }
  }

  static getMetrics(filterName?: string): PerformanceMetric[] {
    if (filterName) {
      return this.metrics.filter(metric => metric.name.includes(filterName));
    }
    return [...this.metrics];
  }

  static getAverageTime(name: string): number {
    const filteredMetrics = this.metrics.filter(metric => metric.name === name);
    if (filteredMetrics.length === 0) return 0;
    
    const totalTime = filteredMetrics.reduce((sum, metric) => sum + metric.duration, 0);
    return totalTime / filteredMetrics.length;
  }

  static getSlowestOperations(limit: number = 10): PerformanceMetric[] {
    return [...this.metrics]
      .sort((a, b) => b.duration - a.duration)
      .slice(0, limit);
  }

  static clearMetrics(): void {
    this.metrics = [];
    this.activeTimers.clear();
  }

  static generateReport(): {
    totalOperations: number;
    averageTime: number;
    slowestOperations: PerformanceMetric[];
    operationsByName: { [name: string]: { count: number; averageTime: number; totalTime: number } };
  } {
    const operationsByName: { [name: string]: { count: number; averageTime: number; totalTime: number } } = {};
    
    this.metrics.forEach(metric => {
      if (!operationsByName[metric.name]) {
        operationsByName[metric.name] = { count: 0, averageTime: 0, totalTime: 0 };
      }
      
      operationsByName[metric.name].count++;
      operationsByName[metric.name].totalTime += metric.duration;
    });

    // Calculate averages
    Object.keys(operationsByName).forEach(name => {
      const stats = operationsByName[name];
      stats.averageTime = stats.totalTime / stats.count;
    });

    const totalTime = this.metrics.reduce((sum, metric) => sum + metric.duration, 0);
    const averageTime = this.metrics.length > 0 ? totalTime / this.metrics.length : 0;

    return {
      totalOperations: this.metrics.length,
      averageTime,
      slowestOperations: this.getSlowestOperations(),
      operationsByName
    };
  }
}

// Middleware for Express to automatically measure request performance
export const performanceMiddleware = (req: any, res: any, next: any) => {
  const requestId = `${req.method} ${req.path}`;
  const metadata = {
    method: req.method,
    path: req.path,
    userAgent: req.get('User-Agent'),
    ip: req.ip
  };

  PerformanceMonitor.startTimer(requestId, metadata);

  const originalSend = res.send;
  res.send = function(data: any) {
    PerformanceMonitor.endTimer(requestId, {
      ...metadata,
      statusCode: res.statusCode,
      responseSize: data ? data.length : 0
    });
    
    return originalSend.call(this, data);
  };

  next();
};