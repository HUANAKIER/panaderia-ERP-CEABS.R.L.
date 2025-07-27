import { Request, Response, NextFunction } from 'express';
import { AuthService } from '../services/auth.service';
import { Permission, UserRole } from '@bakery-crm-erp/shared';
import { createLogger } from '../utils/logger';
import { SecurityIncidentService } from '../services/security-incident.service';
import { AuditService } from '../services/audit.service';

const logger = createLogger('AuthMiddleware');

// Extend Express Request type to include user information
declare global {
  namespace Express {
    interface Request {
      user?: {
        userId: string;
        tenantId: string;
        role: UserRole;
        permissions: Permission[];
      };
    }
  }
}

/**
 * Authentication middleware factory
 * @param authService Authentication service instance
 * @param securityService Security incident service instance
 * @param auditService Audit service instance
 * @returns Authentication middleware
 */
export function createAuthMiddleware(
  authService: AuthService, 
  securityService?: SecurityIncidentService,
  auditService?: AuditService
) {
  /**
   * Authenticate requests using JWT token
   */
  return async function authenticate(req: Request, res: Response, next: NextFunction) {
    try {
      const sourceIp = req.ip || req.connection.remoteAddress || 'unknown';
      const userAgent = req.get('User-Agent');

      // Check if IP is blocked
      if (securityService && securityService.isIPBlocked(sourceIp)) {
        logger.warn('Blocked IP attempted access', { sourceIp, path: req.path });
        return res.status(403).json({ error: 'Access denied' });
      }

      // Get token from Authorization header
      const authHeader = req.headers.authorization;
      
      if (!authHeader || !authHeader.startsWith('Bearer ')) {
        // Log failed authentication attempt
        if (auditService) {
          await auditService.logAuthentication(
            null, 
            'unknown', 
            'authentication_failed', 
            sourceIp, 
            userAgent, 
            false, 
            'No authorization header'
          );
        }
        return res.status(401).json({ error: 'Authentication required' });
      }
      
      const token = authHeader.split(' ')[1];
      
      // Verify token
      const sessionInfo = authService.verifyToken(token);
      
      // Add user info to request
      req.user = {
        userId: sessionInfo.userId,
        tenantId: sessionInfo.tenantId,
        role: sessionInfo.role,
        permissions: sessionInfo.permissions
      };

      // Check for suspicious login patterns
      if (securityService) {
        await securityService.detectSuspiciousLogin(
          sessionInfo.userId,
          sessionInfo.tenantId,
          sourceIp,
          userAgent || ''
        );
      }

      // Log successful authentication
      if (auditService) {
        await auditService.logAuthentication(
          sessionInfo.userId,
          sessionInfo.tenantId,
          'authentication_success',
          sourceIp,
          userAgent,
          true
        );
      }
      
      next();
    } catch (error) {
      const sourceIp = req.ip || req.connection.remoteAddress || 'unknown';
      const userAgent = req.get('User-Agent');

      logger.error('Authentication error', { error, path: req.path, sourceIp });

      // Log failed authentication
      if (auditService) {
        await auditService.logAuthentication(
          null,
          'unknown',
          'authentication_failed',
          sourceIp,
          userAgent,
          false,
          error.message
        );
      }

      return res.status(401).json({ error: 'Invalid or expired token' });
    }
  };
}

/**
 * Role-based access control middleware
 * @param allowedRoles Array of roles that can access the route
 * @returns RBAC middleware
 */
export function requireRole(allowedRoles: UserRole[]) {
  return function(req: Request, res: Response, next: NextFunction) {
    try {
      if (!req.user) {
        return res.status(401).json({ error: 'Authentication required' });
      }
      
      if (!allowedRoles.includes(req.user.role)) {
        logger.warn('Unauthorized role access attempt', { 
          userId: req.user.userId,
          role: req.user.role,
          requiredRoles: allowedRoles,
          path: req.path
        });
        
        return res.status(403).json({ error: 'Insufficient permissions' });
      }
      
      next();
    } catch (error) {
      logger.error('Role verification error', { error, path: req.path });
      return res.status(500).json({ error: 'Internal server error' });
    }
  };
}

/**
 * Permission-based access control middleware
 * @param resource Resource name
 * @param requiredActions Array of actions required on the resource
 * @returns Permission middleware
 */
export function requirePermission(resource: string, requiredActions: string[]) {
  return function(req: Request, res: Response, next: NextFunction) {
    try {
      if (!req.user) {
        return res.status(401).json({ error: 'Authentication required' });
      }
      
      // Check if user has the required permissions
      const hasPermission = req.user.permissions.some(permission => {
        if (permission.resource !== resource) {
          return false;
        }
        
        return requiredActions.every(action => permission.actions.includes(action));
      });
      
      if (!hasPermission) {
        logger.warn('Unauthorized permission access attempt', { 
          userId: req.user.userId,
          resource,
          requiredActions,
          path: req.path
        });
        
        return res.status(403).json({ error: 'Insufficient permissions' });
      }
      
      next();
    } catch (error) {
      logger.error('Permission verification error', { error, path: req.path });
      return res.status(500).json({ error: 'Internal server error' });
    }
  };
}

/**
 * Tenant isolation middleware
 * Ensures users can only access resources from their own tenant
 */
export function enforceTenantIsolation() {
  return function(req: Request, res: Response, next: NextFunction) {
    try {
      if (!req.user) {
        return res.status(401).json({ error: 'Authentication required' });
      }
      
      // Get tenant ID from request parameters or query
      const requestTenantId = req.params.tenantId || req.query.tenantId as string;
      
      // If tenant ID is specified in the request, ensure it matches the user's tenant
      if (requestTenantId && requestTenantId !== req.user.tenantId) {
        logger.warn('Cross-tenant access attempt', { 
          userId: req.user.userId,
          userTenantId: req.user.tenantId,
          requestedTenantId: requestTenantId,
          path: req.path
        });
        
        return res.status(403).json({ error: 'Access denied to requested tenant' });
      }
      
      next();
    } catch (error) {
      logger.error('Tenant isolation error', { error, path: req.path });
      return res.status(500).json({ error: 'Internal server error' });
    }
  };
}