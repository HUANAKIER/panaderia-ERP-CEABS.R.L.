import request from 'supertest';
import express from 'express';
import { Pool } from 'pg';
import createApiRoutes from '../routes';
import { requestIdMiddleware, errorHandler, notFoundHandler } from '../middleware/error-handler.middleware';

// Mock database pool
const mockPool = {
  query: jest.fn(),
  connect: jest.fn(),
  end: jest.fn()
} as unknown as Pool;

// Create test app
const createTestApp = () => {
  const app = express();
  app.use(express.json());
  app.use(requestIdMiddleware);
  
  // Health check
  app.get('/health', (req, res) => {
    res.status(200).json({ 
      status: 'ok', 
      timestamp: new Date().toISOString(),
      version: '1.0.0'
    });
  });
  
  app.use('/api', createApiRoutes(mockPool));
  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
};

describe('Basic API Structure Tests', () => {
  let app: express.Application;

  beforeEach(() => {
    app = createTestApp();
    jest.clearAllMocks();
  });

  describe('Health Check', () => {
    it('should return health status', async () => {
      const response = await request(app).get('/health');
      
      expect(response.status).toBe(200);
      expect(response.body.status).toBe('ok');
      expect(response.body.timestamp).toBeDefined();
      expect(response.body.version).toBeDefined();
    });
  });

  describe('API Versioning', () => {
    it('should handle v1 API requests', async () => {
      const response = await request(app)
        .get('/api/v1/customers')
        .set('X-Tenant-Id', 'test-tenant-id');

      expect(response.headers['x-api-version']).toBe('v1');
      expect(response.headers['x-supported-versions']).toBe('v1');
    });

    it('should default to v1 for backward compatibility', async () => {
      const response = await request(app)
        .get('/api/customers')
        .set('X-Tenant-Id', 'test-tenant-id');

      expect(response.headers['x-api-version']).toBe('v1');
    });

    it('should reject unsupported API versions', async () => {
      const response = await request(app)
        .get('/api/v2/customers')
        .set('X-Tenant-Id', 'test-tenant-id');

      expect(response.status).toBe(400);
      expect(response.body.error.code).toBe('UNSUPPORTED_API_VERSION');
    });
  });

  describe('Rate Limiting', () => {
    it('should include rate limiting headers', async () => {
      const response = await request(app)
        .get('/api/v1/customers')
        .set('X-Tenant-Id', 'test-tenant-id');

      expect(response.headers['x-ratelimit-limit']).toBeDefined();
      expect(response.headers['x-ratelimit-remaining']).toBeDefined();
      expect(response.headers['x-ratelimit-reset']).toBeDefined();
    });

    it('should apply different limits to auth endpoints', async () => {
      const response = await request(app)
        .post('/api/v1/auth/login')
        .send({ email: 'test@example.com', password: 'password' });

      expect(response.headers['x-ratelimit-limit']).toBe('10');
    });
  });

  describe('Error Handling', () => {
    it('should return 404 for non-existent routes', async () => {
      const response = await request(app)
        .get('/api/v1/non-existent');

      expect(response.status).toBe(404);
      expect(response.body.error.code).toBe('ROUTE_NOT_FOUND');
      expect(response.body.error.requestId).toBeDefined();
      expect(response.body.error.timestamp).toBeDefined();
    });

    it('should include request ID in all responses', async () => {
      const requestId = 'test-request-id';
      const response = await request(app)
        .get('/api/v1/non-existent')
        .set('X-Request-Id', requestId);

      expect(response.body.error.requestId).toBe(requestId);
      expect(response.headers['x-request-id']).toBe(requestId);
    });

    it('should generate request ID if not provided', async () => {
      const response = await request(app)
        .get('/api/v1/non-existent');

      expect(response.body.error.requestId).toBeDefined();
      expect(response.body.error.requestId).not.toBe('unknown');
      expect(response.headers['x-request-id']).toBeDefined();
    });
  });

  describe('API Endpoints Structure', () => {
    const endpoints = [
      { method: 'get', path: '/api/v1/customers' },
      { method: 'post', path: '/api/v1/customers' },
      { method: 'get', path: '/api/v1/recipes' },
      { method: 'post', path: '/api/v1/recipes' },
      { method: 'get', path: '/api/v1/inventory' },
      { method: 'post', path: '/api/v1/inventory' },
      { method: 'get', path: '/api/v1/orders' },
      { method: 'post', path: '/api/v1/orders' }
    ];

    endpoints.forEach(({ method, path }) => {
      it(`should have ${method.toUpperCase()} ${path} endpoint`, async () => {
        const response = await (request(app) as any)[method](path)
          .set('X-Tenant-Id', 'test-tenant-id');

        // We expect either a successful response or an authentication error
        // since we're using mock authentication
        expect([200, 201, 401, 403, 500]).toContain(response.status);
      });
    });
  });

  describe('Content Type Handling', () => {
    it('should handle JSON content type', async () => {
      const response = await request(app)
        .post('/api/v1/customers')
        .set('Content-Type', 'application/json')
        .set('X-Tenant-Id', 'test-tenant-id')
        .send({ name: 'Test Customer' });

      expect(response.headers['content-type']).toMatch(/application\/json/);
    });
  });

  describe('Tenant Isolation', () => {
    it('should include tenant ID in error responses when provided', async () => {
      const tenantId = 'test-tenant-id';
      const response = await request(app)
        .get('/api/v1/non-existent')
        .set('X-Tenant-Id', tenantId);

      expect(response.body.error.tenantId).toBe(tenantId);
    });
  });
});