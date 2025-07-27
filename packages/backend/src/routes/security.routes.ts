import { Router } from 'express';
import { SecurityController } from '../controllers/security.controller';
import { requireRole, requirePermission } from '../middleware/auth.middleware';
import { UserRole } from '@bakery-crm-erp/shared';

/**
 * Create security routes
 * @param securityController Security controller instance
 * @returns Express router with security routes
 */
export function createSecurityRoutes(securityController: SecurityController): Router {
  const router = Router();

  // Security incident management routes (Admin/Manager only)
  router.get(
    '/incidents',
    requireRole([UserRole.OWNER, UserRole.MANAGER]),
    securityController.getSecurityIncidents
  );

  router.patch(
    '/incidents/:incidentId/status',
    requireRole([UserRole.OWNER, UserRole.MANAGER]),
    securityController.updateIncidentStatus
  );

  router.post(
    '/ip/block',
    requireRole([UserRole.OWNER, UserRole.MANAGER]),
    securityController.blockIP
  );

  router.delete(
    '/ip/:ipAddress/block',
    requireRole([UserRole.OWNER, UserRole.MANAGER]),
    securityController.unblockIP
  );

  // Audit log routes (Admin/Manager only)
  router.get(
    '/audit-logs',
    requireRole([UserRole.OWNER, UserRole.MANAGER]),
    securityController.getAuditLogs
  );

  router.get(
    '/compliance-report',
    requireRole([UserRole.OWNER, UserRole.MANAGER]),
    securityController.generateComplianceReport
  );

  // GDPR/CCPA compliance routes
  router.post(
    '/users/:userId/export',
    requireRole([UserRole.OWNER, UserRole.MANAGER]),
    securityController.exportUserData
  );

  router.delete(
    '/users/:userId/data',
    requireRole([UserRole.OWNER, UserRole.MANAGER]),
    securityController.deleteUserData
  );

  // User consent management routes (accessible to all authenticated users)
  router.post('/consent', securityController.recordConsent);
  router.delete('/consent/:consentType', securityController.revokeConsent);

  // Privacy settings routes (accessible to all authenticated users)
  router.get('/privacy-settings', securityController.getPrivacySettings);
  router.put('/privacy-settings', securityController.updatePrivacySettings);

  // Password security routes (accessible to all authenticated users)
  router.post('/password/generate', securityController.generatePassword);
  router.post('/password/validate', securityController.validatePassword);

  // Security dashboard route (Admin/Manager only)
  router.get(
    '/dashboard',
    requireRole([UserRole.OWNER, UserRole.MANAGER]),
    securityController.getSecurityDashboard
  );

  // Data access logs route (Admin/Manager only)
  router.get(
    '/data-access-logs',
    requireRole([UserRole.OWNER, UserRole.MANAGER]),
    securityController.getDataAccessLogs
  );

  return router;
}