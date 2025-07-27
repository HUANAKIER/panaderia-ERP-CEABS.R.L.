import { Router } from 'express';
import { Pool } from 'pg';
import authRoutes from './auth.routes';
import healthRoutes from './health.routes';

interface Services {
  securityService: any;
  auditService: any;
  privacyService: any;
}

export default function createApiRoutes(pool: Pool, services: Services): Router {
  const router = Router();

  // Mount route modules
  router.use('/auth', authRoutes);
  router.use('/health', healthRoutes);

  // Basic API info
  router.get('/', (req, res) => {
    res.json({
      name: 'Bakery CRM/ERP API',
      version: '1.0.0',
      status: 'active'
    });
  });

  return router;
}