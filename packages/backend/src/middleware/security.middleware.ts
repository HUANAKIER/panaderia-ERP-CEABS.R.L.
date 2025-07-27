import { Request, Response, NextFunction } from 'express';
import { SecurityIncidentService } from '../services/security-incident.service';
import { AuditService } from '../services/audit.service';
import { createLogger } from '../utils/logger';
import helmet from 'helmet';
import { verifySignature } from '../utils/encryption';

const logger = createLogger('SecurityMiddleware');

/**
 * Security middleware for comprehensive protection
 */
export class SecurityMiddleware {
  private securityService: SecurityIncidentService;
  private auditService: AuditService;

  constructor(securityService: SecurityIncidentService, auditService: AuditService) {
    this.securityService = securityService;
    this.auditService = auditService;
  }

  /**
   * Check if IP is blocked
   */
  checkBlockedIP = (req: Request, res: Response, next: NextFunction): void => {
    const clientIP = req.ip || req.connection.remoteAddress || 'unknown';
    
    if (this.securityService.isIPBlocked(clientIP)) {
      logger.warn('Blocked IP attempted access', { ip: clientIP, path: req.path });
      res.status(403).json({ error: 'Access denied' });
      return;
    }
    
    next();
  };

  /**
   * Detect and prevent SQL injection attempts
   */
  detectSQLInjection = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const clientIP = req.ip || 'unknown';
      const tenantId = req.user?.tenantId || 'unknown';
      const userId = req.user?.userId;
      
      // Check all request parameters for SQL injection
      const allParams = { ...req.query, ...req.body, ...req.params };
      
      for (const [key, value] of Object.entries(allParams)) {
        if (typeof value === 'string') {
          const isSQLInjection = await this.securityService.detectSQLInjection(
            value,
            clientIP,
            tenantId,
            userId
          );
          
          if (isSQLInjection) {
            logger.warn('SQL injection attempt blocked', { 
              ip: clientIP, 
              tenantId, 
              userId, 
              parameter: key,
              path: req.path 
            });
            res.status(400).json({ error: 'Invalid request' });
            return;
          }
        }
      }
      
      next();
    } catch (error) {
      logger.error('SQL injection detection error', { error });
      next();
    }
  };

  /**
   * Detect and prevent XSS attempts
   */
  detectXSS = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const clientIP = req.ip || 'unknown';
      const tenantId = req.user?.tenantId || 'unknown';
      const userId = req.user?.userId;
      
      // Check all request parameters for XSS
      const allParams = { ...req.query, ...req.body, ...req.params };
      
      for (const [key, value] of Object.entries(allParams)) {
        if (typeof value === 'string') {
          const isXSS = await this.securityService.detectXSS(
            value,
            clientIP,
            tenantId,
            userId
          );
          
          if (isXSS) {
            logger.warn('XSS attempt blocked', { 
              ip: clientIP, 
              tenantId, 
              userId, 
              parameter: key,
              path: req.path 
            });
            res.status(400).json({ error: 'Invalid request' });
            return;
          }
        }
      }
      
      next();
    } catch (error) {
      logger.error('XSS detection error', { error });
      next();
    }
  };

  /**
   * Audit all requests
   */
  auditRequest = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const startTime = Date.now();
      const auditService = this.auditService;
      
      // Capture original end function
      const originalEnd = res.end.bind(res);
      
      // Override end function to capture response
      res.end = function(chunk?: any, encoding?: any, cb?: () => void): Response {
        const endTime = Date.now();
        const duration = endTime - startTime;
        
        // Log the request
        const auditData = {
          tenantId: req.user?.tenantId || 'unknown',
          userId: req.user?.userId,
          action: `${req.method}_${req.path}`,
          resource: req.path.split('/')[2] || 'unknown', // Extract resource from path
          sourceIp: req.ip || 'unknown',
          userAgent: req.get('User-Agent'),
          success: res.statusCode < 400,
          metadata: {
            method: req.method,
            path: req.path,
            statusCode: res.statusCode,
            duration,
            queryParams: Object.keys(req.query).length > 0 ? req.query : undefined,
            bodySize: req.get('Content-Length') || 0
          }
        };

        // Don't await this to avoid blocking the response
        auditService.logAction(auditData).catch((error: any) => {
          logger.error('Failed to audit request', { error, auditData });
        });

        // Call original end function
        return originalEnd(chunk, encoding, cb);
      };
      
      next();
    } catch (error) {
      logger.error('Request auditing error', { error });
      next();
    }
  };

  /**
   * Verify request signature for API integrity
   */
  verifyRequestSignature = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const signature = req.get('X-Signature');
      const timestamp = req.get('X-Timestamp');
      const publicKey = req.get('X-Public-Key');
      
      // Skip signature verification for non-critical endpoints
      if (!signature || !timestamp || !publicKey) {
        next();
        return;
      }
      
      // Check timestamp to prevent replay attacks
      const requestTime = parseInt(timestamp);
      const currentTime = Date.now();
      const maxAge = 5 * 60 * 1000; // 5 minutes
      
      if (currentTime - requestTime > maxAge) {
        logger.warn('Request timestamp too old', { 
          timestamp: requestTime, 
          currentTime,
          ip: req.ip 
        });
        res.status(401).json({ error: 'Request expired' });
        return;
      }
      
      // Verify signature
      const payload = `${req.method}${req.path}${timestamp}${JSON.stringify(req.body)}`;
      const isValid = verifySignature(payload, signature, publicKey);
      
      if (!isValid) {
        logger.warn('Invalid request signature', { 
          ip: req.ip, 
          path: req.path 
        });
        res.status(401).json({ error: 'Invalid signature' });
        return;
      }
      
      next();
    } catch (error) {
      logger.error('Signature verification error', { error });
      res.status(500).json({ error: 'Signature verification failed' });
    }
  };

  /**
   * Content Security Policy middleware
   */
  static contentSecurityPolicy = helmet.contentSecurityPolicy({
    directives: {
      defaultSrc: ["'self'"],
      styleSrc: ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com"],
      fontSrc: ["'self'", "https://fonts.gstatic.com"],
      imgSrc: ["'self'", "data:", "https:"],
      scriptSrc: ["'self'"],
      connectSrc: ["'self'"],
      frameSrc: ["'none'"],
      objectSrc: ["'none'"],
      upgradeInsecureRequests: [],
    },
  });

  /**
   * Create a simple rate limiting middleware
   */
  static createRateLimit = (windowMs: number, max: number, message?: string) => {
    const rateLimitStore = new Map<string, { count: number; resetTime: number }>();
    
    return (req: Request, res: Response, next: NextFunction) => {
      const key = req.ip || 'unknown';
      const now = Date.now();
      const resetTime = now + windowMs;
      
      // Clean up expired entries
      for (const [entryKey, entry] of rateLimitStore.entries()) {
        if (entry.resetTime < now) {
          rateLimitStore.delete(entryKey);
        }
      }
      
      // Get or create entry
      let entry = rateLimitStore.get(key);
      if (!entry || entry.resetTime < now) {
        entry = { count: 0, resetTime };
        rateLimitStore.set(key, entry);
      }
      
      // Increment count
      entry.count++;
      
      // Check if limit exceeded
      if (entry.count > max) {
        logger.warn('Rate limit exceeded', { 
          ip: req.ip, 
          path: req.path,
          userAgent: req.get('User-Agent')
        });
        res.status(429).json({ error: message || 'Too many requests' });
        return;
      }
      
      next();
    };
  };

  /**
   * Strict rate limiting for authentication endpoints
   */
  static authRateLimit = SecurityMiddleware.createRateLimit(
    15 * 60 * 1000, // 15 minutes
    5, // 5 attempts
    'Too many authentication attempts'
  );

  /**
   * General API rate limiting
   */
  static apiRateLimit = SecurityMiddleware.createRateLimit(
    15 * 60 * 1000, // 15 minutes
    100, // 100 requests
    'API rate limit exceeded'
  );

  /**
   * Strict rate limiting for sensitive operations
   */
  static sensitiveRateLimit = SecurityMiddleware.createRateLimit(
    60 * 60 * 1000, // 1 hour
    10, // 10 requests
    'Too many sensitive operations'
  );

  /**
   * CORS configuration for security
   */
  static corsOptions = {
    origin: (origin: string | undefined, callback: (err: Error | null, allow?: boolean) => void) => {
      // Allow requests with no origin (mobile apps, etc.)
      if (!origin) return callback(null, true);
      
      // Check if origin is in allowed list (should be environment-specific)
      const allowedOrigins = process.env.ALLOWED_ORIGINS?.split(',') || ['http://localhost:3000'];
      
      if (allowedOrigins.includes(origin)) {
        callback(null, true);
      } else {
        logger.warn('CORS origin blocked', { origin });
        callback(new Error('Not allowed by CORS'));
      }
    },
    credentials: true,
    optionsSuccessStatus: 200,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: [
      'Origin',
      'X-Requested-With',
      'Content-Type',
      'Accept',
      'Authorization',
      'X-Signature',
      'X-Timestamp',
      'X-Public-Key'
    ]
  };

  /**
   * Security headers middleware
   */
  static securityHeaders = (req: Request, res: Response, next: NextFunction): void => {
    // Remove server information
    res.removeHeader('X-Powered-By');
    
    // Security headers
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('X-XSS-Protection', '1; mode=block');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'geolocation=(), microphone=(), camera=()');
    
    // HSTS (HTTP Strict Transport Security)
    if (req.secure) {
      res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains; preload');
    }
    
    next();
  };

  /**
   * Request size limiting
   */
  static requestSizeLimit = (maxSize: string = '10mb') => {
    return (req: Request, res: Response, next: NextFunction): void => {
      const contentLength = req.get('Content-Length');
      if (contentLength) {
        const sizeInBytes = parseInt(contentLength);
        const maxSizeInBytes = parseSize(maxSize);
        
        if (sizeInBytes > maxSizeInBytes) {
          logger.warn('Request size limit exceeded', { 
            size: sizeInBytes, 
            maxSize: maxSizeInBytes,
            ip: req.ip 
          });
          res.status(413).json({ error: 'Request too large' });
          return;
        }
      }
      
      next();
    };
  };
}

/**
 * Parse size string to bytes
 */
function parseSize(size: string): number {
  const units: { [key: string]: number } = {
    b: 1,
    kb: 1024,
    mb: 1024 * 1024,
    gb: 1024 * 1024 * 1024
  };
  
  const match = size.toLowerCase().match(/^(\d+(?:\.\d+)?)\s*([a-z]+)?$/);
  if (!match) return 0;
  
  const value = parseFloat(match[1]);
  const unit = match[2] || 'b';
  
  return Math.floor(value * (units[unit] || 1));
}

export default SecurityMiddleware;