import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import dotenv from 'dotenv';
import path from 'path';
// import swaggerUi from 'swagger-ui-express';
import { StructuredLogger } from './utils/logger';
import { pool, initializeDatabase } from './utils/database';
import { createMigrationManager } from './utils/migrations';
import { TenantModel } from './models/tenant.model';
import { UserModel } from './models/user.model';
import createApiRoutes from './routes';
import { swaggerSpec } from './config/swagger';
import { requestIdMiddleware, errorHandler, notFoundHandler } from './middleware/error-handler.middleware';
import { loggingMiddleware, errorLoggingMiddleware } from './middleware/logging.middleware';
import { SecurityIncidentService } from './services/security-incident.service';
import { AuditService } from './services/audit.service';
import { PrivacyComplianceService } from './services/privacy-compliance.service';
import { MonitoringService } from './services/monitoring.service';
import { DisasterRecoveryService } from './services/disaster-recovery.service';
import SecurityMiddleware from './middleware/security.middleware';
import healthRoutes from './routes/health.routes';

// Load environment variables
dotenv.config();

// Initialize logger
const logger = new StructuredLogger('app');

// Initialize models
const tenantModel = new TenantModel(pool);
const userModel = new UserModel(pool);

// Initialize security services
const auditService = new AuditService(pool);
const securityService = new SecurityIncidentService(pool, auditService);
const privacyService = new PrivacyComplianceService(pool, auditService);
const securityMiddleware = new SecurityMiddleware(securityService, auditService);

// Create Express app
const app = express();
const port = process.env.PORT || 3000;

// Trust proxy for accurate IP addresses
app.set('trust proxy', 1);

// Security middleware (order is important)
app.use(SecurityMiddleware.securityHeaders); // Security headers
app.use(helmet(SecurityMiddleware.contentSecurityPolicy)); // Enhanced security headers
app.use(cors(SecurityMiddleware.corsOptions)); // Secure CORS configuration
app.use(SecurityMiddleware.requestSizeLimit('10mb')); // Request size limiting
app.use(SecurityMiddleware.apiRateLimit); // General API rate limiting
app.use(securityMiddleware.checkBlockedIP); // Block malicious IPs
app.use(express.json({ limit: '10mb' })); // Parse JSON bodies with size limit
app.use(express.urlencoded({ extended: true, limit: '10mb' })); // Parse URL-encoded bodies
app.use(morgan('combined')); // Enhanced HTTP request logging
app.use(requestIdMiddleware); // Add request ID to all requests
app.use(loggingMiddleware); // Structured logging middleware
app.use(securityMiddleware.auditRequest); // Audit all requests
app.use(securityMiddleware.detectSQLInjection); // SQL injection detection
app.use(securityMiddleware.detectXSS); // XSS detection

// Health check and monitoring endpoints
app.use('/health', healthRoutes);

// API Documentation endpoint (basic JSON response for now)
app.get('/api-docs.json', (req, res) => {
  res.setHeader('Content-Type', 'application/json');
  res.send(swaggerSpec);
});

// Basic API documentation endpoint
app.get('/api-docs', (req, res) => {
  res.json({
    message: 'API Documentation',
    version: swaggerSpec.definition.info.version,
    endpoints: {
      'GET /api/v1/auth/me': 'Get current user information',
      'POST /api/v1/auth/login': 'User authentication',
      'GET /api/v1/customers': 'List customers',
      'POST /api/v1/customers': 'Create customer',
      'GET /api/v1/recipes': 'List recipes',
      'POST /api/v1/recipes': 'Create recipe',
      'GET /api/v1/inventory': 'List inventory items',
      'POST /api/v1/inventory': 'Create inventory item',
      'GET /api/v1/orders': 'List orders',
      'POST /api/v1/orders': 'Create order',
      'GET /api/v1/financial/transactions': 'List financial transactions',
      'POST /api/v1/financial/transactions': 'Create financial transaction',
      'GET /api/v1/production/schedules': 'List production schedules',
      'POST /api/v1/production/schedules': 'Create production schedule'
    }
  });
});

// Tenant context middleware
app.use((req, res, next) => {
  // Extract tenant from subdomain or header
  const tenantId = req.headers['x-tenant-id'] as string;
  
  if (tenantId) {
    // Store tenant ID in request for later use
    (req as any).tenantId = tenantId;
  }
  
  next();
});

// API routes
app.use('/api', createApiRoutes(pool, { securityService, auditService, privacyService }));

// 404 handler for unmatched routes
app.use(notFoundHandler);

// Error logging middleware
app.use(errorLoggingMiddleware);

// Global error handler (must be last)
app.use(errorHandler);

// Initialize database and start server
async function startServer() {
  try {
    // Initialize database connection
    await initializeDatabase();
    
    // Run migrations
    const migrationsDir = path.join(__dirname, 'migrations');
    const migrationManager = createMigrationManager(pool, migrationsDir);
    await migrationManager.runMigrations();
    
    // Initialize monitoring and disaster recovery
    MonitoringService.initializeDefaultAlerts();
    MonitoringService.startMetricsCollection();
    DisasterRecoveryService.scheduleAutomatedBackups();
    
    // Start server
    app.listen(port, () => {
      logger.info('Server started successfully', {
        port,
        environment: process.env.NODE_ENV,
        version: process.env.npm_package_version || '1.0.0',
      });
    });
  } catch (error) {
    logger.error('Failed to start server', error as Error);
    process.exit(1);
  }
}

// Export app for testing
export { app };

// Start the server only if not in test environment
if (process.env.NODE_ENV !== 'test') {
  startServer();
}