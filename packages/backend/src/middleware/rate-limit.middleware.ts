// Basic rate limiting implementation without external dependencies
import { Request, Response, NextFunction } from 'express';
import { createLogger } from '../utils/logger';

const logger = createLogger('rate-limit');

// Simple in-memory rate limiting store
interface RateLimitEntry {
  count: number;
  resetTime: number;
}

const rateLimitStore = new Map<string, RateLimitEntry>();

/**
 * Custom key generator for tenant-based rate limiting
 */
const tenantKeyGenerator = (req: Request): string => {
  const tenantId = req.headers['x-tenant-id'] as string;
  const userId = (req as any).user?.id;
  const ip = req.ip || 'unknown';
  
  // Use tenant + user combination if available, otherwise fall back to IP
  if (tenantId && userId) {
    return `${tenantId}:${userId}`;
  } else if (tenantId) {
    return `${tenantId}:${ip}`;
  }
  
  return ip;
};

/**
 * Create a rate limiting middleware
 */
const createRateLimit = (windowMs: number, max: number, keyGenerator?: (req: Request) => string) => {
  return (req: Request, res: Response, next: NextFunction) => {
    const key = keyGenerator ? keyGenerator(req) : tenantKeyGenerator(req);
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
    
    // Set headers
    res.setHeader('X-RateLimit-Limit', max.toString());
    res.setHeader('X-RateLimit-Remaining', Math.max(0, max - entry.count).toString());
    res.setHeader('X-RateLimit-Reset', Math.ceil(entry.resetTime / 1000).toString());
    
    // Check if limit exceeded
    if (entry.count > max) {
      const tenantId = req.headers['x-tenant-id'] as string;
      const userId = (req as any).user?.id;
      
      logger.warn('Rate limit exceeded', {
        tenantId,
        userId,
        ip: req.ip,
        path: req.path,
        method: req.method,
        key,
        count: entry.count,
        max
      });

      return res.status(429).json({
        error: {
          code: 'RATE_LIMIT_EXCEEDED',
          message: 'Too many requests. Please try again later.',
          timestamp: new Date().toISOString(),
          requestId: req.headers['x-request-id'] || 'unknown',
          ...(tenantId && { tenantId })
        }
      });
    }
    
    next();
  };
};

/**
 * General API rate limiting - applies to all endpoints
 */
export const generalRateLimit = createRateLimit(15 * 60 * 1000, 1000); // 15 minutes, 1000 requests

/**
 * Authentication rate limiting - stricter limits for auth endpoints
 */
export const authRateLimit = createRateLimit(15 * 60 * 1000, 10, (req: Request) => req.ip || 'unknown'); // 15 minutes, 10 requests per IP

/**
 * API creation rate limiting - for resource creation endpoints
 */
export const creationRateLimit = createRateLimit(60 * 1000, 30); // 1 minute, 30 requests

/**
 * File upload rate limiting - for file upload endpoints
 */
export const uploadRateLimit = createRateLimit(60 * 1000, 10); // 1 minute, 10 requests

/**
 * Search rate limiting - for search endpoints
 */
export const searchRateLimit = createRateLimit(60 * 1000, 100); // 1 minute, 100 requests