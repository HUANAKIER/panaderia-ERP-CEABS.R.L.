import request from 'supertest';
import express from 'express';
import { Pool } from 'pg';
import createApiRoutes from '../routes';
import { requestIdMiddleware, errorHandler, notFoundHandler } from '../middleware/error-handler.middleware';
import { apiVersionMiddleware } from '../middleware/api-version.middleware';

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
  app.use('/api', createApiRoutes(mockPool));
  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
};

describe('API Integration Tests', () => {
  let app: express.Application;

  beforeEach(() => {
    app = createTestApp();
    jest.clearAllMocks();
  });

  describe('API Versioning', () => {
    it('should handle v1 API requests', async () => {
      const response = await request(app)
        .get('/api/v1/customers')
        .set('X-Tenant-Id', 'test-tenant-id')
        .set('Authorization', 'Bearer test-token');

      expect(response.headers['x-api-version']).toBe('v1');
      expect(response.headers['x-supported-versions']).toBe('v1');
    });

    it('should default to v1 for backward compatibility', async () => {
      const response = await request(app)
        .get('/api/customers')
        .set('X-Tenant-Id', 'test-tenant-id')
        .set('Authorization', 'Bearer test-token');

      expect(response.headers['x-api-version']).toBe('v1');
    });

    it('should reject unsupported API versions', async () => {
      const response = await request(app)
        .get('/api/v2/customers')
        .set('X-Tenant-Id', 'test-tenant-id')
        .set('Authorization', 'Bearer test-token');

      expect(response.status).toBe(400);
      expect(response.body.error.code).toBe('UNSUPPORTED_API_VERSION');
    });

    it('should handle version from Accept header', async () => {
      const response = await request(app)
        .get('/api/customers')
        .set('Accept', 'application/vnd.bakery-api.v1+json')
        .set('X-Tenant-Id', 'test-tenant-id')
        .set('Authorization', 'Bearer test-token');

      expect(response.headers['x-api-version']).toBe('v1');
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

    it('should handle JSON parsing errors', async () => {
      const response = await request(app)
        .post('/api/v1/customers')
        .set('Content-Type', 'application/json')
        .set('X-Tenant-Id', 'test-tenant-id')
        .set('Authorization', 'Bearer test-token')
        .send('invalid json');

      expect(response.status).toBe(400);
      expect(response.body.error.code).toBe('INVALID_INPUT');
    });
  });

  describe('Rate Limiting Headers', () => {
    it('should include rate limiting headers', async () => {
      const response = await request(app)
        .get('/api/v1/customers')
        .set('X-Tenant-Id', 'test-tenant-id')
        .set('Authorization', 'Bearer test-token');

      expect(response.headers['x-ratelimit-limit']).toBeDefined();
      expect(response.headers['x-ratelimit-remaining']).toBeDefined();
      expect(response.headers['x-ratelimit-reset']).toBeDefined();
    });
  });

  describe('Security Headers', () => {
    it('should include security headers', async () => {
      const response = await request(app)
        .get('/api/v1/customers')
        .set('X-Tenant-Id', 'test-tenant-id')
        .set('Authorization', 'Bearer test-token');

      expect(response.headers['x-api-version']).toBeDefined();
      expect(response.headers['x-request-id']).toBeDefined();
    });
  });

  describe('Content Type Handling', () => {
    it('should handle JSON content type', async () => {
      const response = await request(app)
        .post('/api/v1/customers')
        .set('Content-Type', 'application/json')
        .set('X-Tenant-Id', 'test-tenant-id')
        .set('Authorization', 'Bearer test-token')
        .send({ name: 'Test Customer' });

      expect(response.headers['content-type']).toMatch(/application\/json/);
    });

    it('should reject unsupported content types for POST requests', async () => {
      const response = await request(app)
        .post('/api/v1/customers')
        .set('Content-Type', 'text/plain')
        .set('X-Tenant-Id', 'test-tenant-id')
        .set('Authorization', 'Bearer test-token')
        .send('plain text data');

      expect(response.status).toBe(400);
    });
  });

  describe('Tenant Isolation', () => {
    it('should require tenant ID header for protected routes', async () => {
      const response = await request(app)
        .get('/api/v1/customers')
        .set('Authorization', 'Bearer test-token');

      // This would be handled by the auth middleware, but we're testing the flow
      expect(response.status).toBe(401);
    });

    it('should include tenant ID in error responses when provided', async () => {
      const tenantId = 'test-tenant-id';
      const response = await request(app)
        .get('/api/v1/non-existent')
        .set('X-Tenant-Id', tenantId);

      expect(response.body.error.tenantId).toBe(tenantId);
    });
  });

  describe('HTTP Methods', () => {
    const endpoints = [
      { method: 'get', path: '/api/v1/customers' },
      { method: 'post', path: '/api/v1/customers' },
      { method: 'get', path: '/api/v1/recipes' },
      { method: 'post', path: '/api/v1/recipes' },
      { method: 'get', path: '/api/v1/inventory' },
      { method: 'post', path: '/api/v1/inventory' },
      { method: 'get', path: '/api/v1/orders' },
      { method: 'post', path: '/api/v1/orders' },
      { method: 'get', path: '/api/v1/financial/transactions' },
      { method: 'post', path: '/api/v1/financial/transactions' },
      { method: 'get', path: '/api/v1/production/schedules' },
      { method: 'post', path: '/api/v1/production/schedules' }
    ];

    endpoints.forEach(({ method, path }) => {
      it(`should handle ${method.toUpperCase()} ${path}`, async () => {
        const response = await (request(app) as any)[method](path)
          .set('X-Tenant-Id', 'test-tenant-id')
          .set('Authorization', 'Bearer test-token');

        // We expect either a successful response or an authentication error
        // since we're using mock authentication
        expect([200, 201, 401, 403]).toContain(response.status);
      });
    });

    it('should reject unsupported HTTP methods', async () => {
      const response = await request(app)
        .patch('/api/v1/customers')
        .set('X-Tenant-Id', 'test-tenant-id')
        .set('Authorization', 'Bearer test-token');

      expect(response.status).toBe(404);
    });
  });

  describe('Request Size Limits', () => {
    it('should reject requests exceeding size limit', async () => {
      const largePayload = 'x'.repeat(11 * 1024 * 1024); // 11MB payload

      const response = await request(app)
        .post('/api/v1/customers')
        .set('Content-Type', 'application/json')
        .set('X-Tenant-Id', 'test-tenant-id')
        .set('Authorization', 'Bearer test-token')
        .send({ data: largePayload });

      expect(response.status).toBe(413);
    });
  });

  describe('CORS Headers', () => {
    it('should include CORS headers in preflight requests', async () => {
      const response = await request(app)
        .options('/api/v1/customers')
        .set('Origin', 'https://example.com')
        .set('Access-Control-Request-Method', 'POST')
        .set('Access-Control-Request-Headers', 'Content-Type,Authorization');

      expect(response.headers['access-control-allow-origin']).toBeDefined();
      expect(response.headers['access-control-allow-methods']).toBeDefined();
      expect(response.headers['access-control-allow-headers']).toBeDefined();
    });
  });
});