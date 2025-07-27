import winston from 'winston';

export interface LogContext {
  tenantId?: string;
  userId?: string;
  requestId?: string;
  operation?: string;
  duration?: number;
  statusCode?: number;
  userAgent?: string;
  ip?: string;
  [key: string]: any;
}

export interface StructuredLogEntry {
  level: string;
  message: string;
  timestamp: string;
  module: string;
  context?: LogContext;
  error?: {
    name: string;
    message: string;
    stack?: string;
  };
}

/**
 * Creates a structured logger instance with the specified module name
 * @param module The module name to include in log entries
 * @returns A configured winston logger with structured logging
 */
export function createLogger(module: string) {
  const transports: winston.transport[] = [
    new winston.transports.Console({
      format: winston.format.combine(
        winston.format.colorize(),
        winston.format.timestamp(),
        winston.format.printf(({ level, message, timestamp, module: mod, context, error, ...meta }) => {
          const contextStr = context ? ` [${JSON.stringify(context)}]` : '';
          const errorStr = error && typeof error === 'object' && 'message' in error ? ` ERROR: ${error.message}` : '';
          const metaStr = Object.keys(meta).length ? ` ${JSON.stringify(meta)}` : '';
          return `${timestamp} [${level.toUpperCase()}] [${mod || module}]${contextStr}: ${message}${errorStr}${metaStr}`;
        })
      ),
    }),
  ];

  // Add file transports for production
  if (process.env.NODE_ENV === 'production') {
    transports.push(
      new winston.transports.File({ 
        filename: 'logs/error.log', 
        level: 'error',
        format: winston.format.json(),
        maxsize: 5242880, // 5MB
        maxFiles: 5,
      }),
      new winston.transports.File({ 
        filename: 'logs/combined.log',
        format: winston.format.json(),
        maxsize: 5242880, // 5MB
        maxFiles: 10,
      })
    );

    // Add Elasticsearch transport if configured (requires winston-elasticsearch package)
    if (process.env.ELASTICSEARCH_URL) {
      try {
        const { ElasticsearchTransport } = require('winston-elasticsearch');
        transports.push(
          new ElasticsearchTransport({
            level: 'info',
            clientOpts: {
              node: process.env.ELASTICSEARCH_URL,
              auth: process.env.ELASTICSEARCH_AUTH ? {
                username: process.env.ELASTICSEARCH_USERNAME || '',
                password: process.env.ELASTICSEARCH_PASSWORD || '',
              } : undefined,
            },
            index: `bakery-crm-logs-${new Date().toISOString().slice(0, 7)}`, // Monthly indices
            transformer: (logData: any): StructuredLogEntry => ({
              level: logData.level,
              message: logData.message,
              timestamp: logData.timestamp,
              module: logData.module,
              context: logData.context,
              error: logData.error,
            }),
          })
        );
      } catch (error) {
        console.warn('winston-elasticsearch not available, skipping Elasticsearch transport');
      }
    }
  }

  return winston.createLogger({
    level: process.env.LOG_LEVEL || 'info',
    format: winston.format.combine(
      winston.format.timestamp(),
      winston.format.errors({ stack: true }),
      winston.format.json()
    ),
    defaultMeta: { module },
    transports,
  });
}

/**
 * Enhanced logger with structured logging methods
 */
export class StructuredLogger {
  private logger: winston.Logger;

  constructor(module: string) {
    this.logger = createLogger(module);
  }

  info(message: string, context?: LogContext) {
    this.logger.info(message, { context });
  }

  warn(message: string, context?: LogContext) {
    this.logger.warn(message, { context });
  }

  error(message: string, error?: Error, context?: LogContext) {
    this.logger.error(message, {
      context,
      error: error ? {
        name: error.name,
        message: error.message,
        stack: error.stack,
      } : undefined,
    });
  }

  debug(message: string, context?: LogContext) {
    this.logger.debug(message, { context });
  }

  logRequest(method: string, url: string, statusCode: number, duration: number, context?: LogContext) {
    this.info(`${method} ${url}`, {
      ...context,
      operation: 'http_request',
      statusCode,
      duration,
    });
  }

  logDatabaseQuery(query: string, duration: number, context?: LogContext) {
    this.debug('Database query executed', {
      ...context,
      operation: 'database_query',
      query: query.substring(0, 200), // Truncate long queries
      duration,
    });
  }

  logBusinessEvent(event: string, data: any, context?: LogContext) {
    this.info(`Business event: ${event}`, {
      ...context,
      operation: 'business_event',
      eventData: data,
    });
  }
}