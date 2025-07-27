import request from 'supertest';
import express from 'express';
import { 
  PaymentProvider, 
  PaymentStatus,
  PaymentMethodType,
  CreatePaymentRequest,
  CreatePaymentResponse,
  CreatePaymentMethodRequest,
  Payment,
  PaymentMethod
} from '@bakery-crm-erp/shared';
import paymentController from '../controllers/payment.controller';
import paymentService from '../services/payment.service';
import { authMiddleware } from '../middleware/auth.middleware';

// Mock dependencies
jest.mock('../services/payment.service');
jest.mock('../middleware/auth.middleware', () => ({
  authMiddleware: jest.fn((req, res, next) => {
    req.user = {
      id: 'user-123',
      tenantId: 'tenant-123',
      email: 'test@example.com',
      role: 'admin'
    };
    next();
  })
}));

describe('Payment API', () => {
  let app: express.Application;
  
  beforeEach(() => {
    jest.clearAllMocks();
    
    // Create Express app
    app = express();
    app.use(express.json());
    
    // Setup routes
    app.post('/api/payments', authMiddleware, paymentController.createPayment.bind(paymentController));
    app.post('/api/payments/:id/confirm', authMiddleware, paymentController.confirmPayment.bind(paymentController));
    app.post('/api/payments/:id/cancel', authMiddleware, paymentController.cancelPayment.bind(paymentController));
    app.post('/api/payments/:id/refund', authMiddleware, paymentController.refundPayment.bind(paymentController));
    app.get('/api/payments/:id', authMiddleware, paymentController.getPayment.bind(paymentController));
    app.get('/api/payments', authMiddleware, paymentController.searchPayments.bind(paymentController));
    app.post('/api/payments/methods', authMiddleware, paymentController.createPaymentMethod.bind(paymentController));
    app.get('/api/payments/methods', authMiddleware, paymentController.getPaymentMethods.bind(paymentController));
    app.delete('/api/payments/methods/:id', authMiddleware, paymentController.deletePaymentMethod.bind(paymentController));
    app.post('/api/payments/methods/:id/default', authMiddleware, paymentController.setDefaultPaymentMethod.bind(paymentController));
    app.post('/api/payments/webhooks/:provider', paymentController.processWebhook.bind(paymentController));
    app.get('/api/payments/config', authMiddleware, paymentController.getPaymentConfig.bind(paymentController));
  });
  
  describe('POST /api/payments', () => {
    it('should create a payment successfully', async () => {
      // Mock data
      const paymentRequest: CreatePaymentRequest = {
        tenantId: 'tenant-123',
        orderId: 'order-123',
        amount: 100.50,
        currency: 'USD',
        provider: PaymentProvider.STRIPE,
        paymentMethodId: 'pm_123456'
      };
      
      const mockPayment: Payment = {
        id: 'payment-123',
        tenantId: paymentRequest.tenantId,
        orderId: paymentRequest.orderId,
        amount: paymentRequest.amount,
        currency: paymentRequest.currency,
        provider: paymentRequest.provider,
        status: PaymentStatus.PENDING,
        createdAt: new Date(),
        updatedAt: new Date()
      };
      
      const mockResponse: CreatePaymentResponse = {
        payment: mockPayment,
        clientSecret: 'pi_secret_123456',
        requiresAction: false
      };
      
      // Setup mocks
      (paymentService.createPayment as jest.Mock).mockResolvedValue(mockResponse);
      
      // Execute
      const response = await request(app)
        .post('/api/payments')
        .send({
          orderId: paymentRequest.orderId,
          amount: paymentRequest.amount,
          currency: paymentRequest.currency,
          provider: paymentRequest.provider,
          paymentMethodId: paymentRequest.paymentMethodId
        });
      
      // Assert
      expect(response.status).toBe(201);
      expect(response.body).toEqual(mockResponse);
      expect(paymentService.createPayment).toHaveBeenCalledWith({
        ...paymentRequest,
        tenantId: 'tenant-123' // Added by auth middleware
      });
    });
    
    it('should handle payment creation errors', async () => {
      // Mock error
      const mockError = new Error('Payment creation failed');
      (paymentService.createPayment as jest.Mock).mockRejectedValue(mockError);
      
      // Execute
      const response = await request(app)
        .post('/api/payments')
        .send({
          orderId: 'order-123',
          amount: 100.50,
          currency: 'USD',
          provider: PaymentProvider.STRIPE
        });
      
      // Assert
      expect(response.status).toBe(400);
      expect(response.body).toEqual({ message: mockError.message });
    });
  });
  
  describe('POST /api/payments/:id/confirm', () => {
    it('should confirm a payment successfully', async () => {
      // Mock data
      const paymentId = 'payment-123';
      const confirmationData = { paymentIntentId: 'pi_123456' };
      
      const mockPayment: Payment = {
        id: paymentId,
        tenantId: 'tenant-123',
        amount: 100.50,
        currency: 'USD',
        provider: PaymentProvider.STRIPE,
        status: PaymentStatus.COMPLETED,
        createdAt: new Date(),
        updatedAt: new Date()
      };
      
      // Setup mocks
      (paymentService.confirmPayment as jest.Mock).mockResolvedValue(mockPayment);
      
      // Execute
      const response = await request(app)
        .post(`/api/payments/${paymentId}/confirm`)
        .send(confirmationData);
      
      // Assert
      expect(response.status).toBe(200);
      expect(response.body).toEqual(mockPayment);
      expect(paymentService.confirmPayment).toHaveBeenCalledWith(
        paymentId,
        confirmationData,
        'tenant-123'
      );
    });
  });
  
  describe('POST /api/payments/:id/refund', () => {
    it('should refund a payment successfully', async () => {
      // Mock data
      const paymentId = 'payment-123';
      const refundData = { amount: 50.25, reason: 'customer_requested' };
      
      const mockPayment: Payment = {
        id: paymentId,
        tenantId: 'tenant-123',
        amount: 100.50,
        currency: 'USD',
        provider: PaymentProvider.STRIPE,
        status: PaymentStatus.PARTIALLY_REFUNDED,
        refundedAmount: refundData.amount,
        createdAt: new Date(),
        updatedAt: new Date()
      };
      
      // Setup mocks
      (paymentService.refundPayment as jest.Mock).mockResolvedValue(mockPayment);
      
      // Execute
      const response = await request(app)
        .post(`/api/payments/${paymentId}/refund`)
        .send(refundData);
      
      // Assert
      expect(response.status).toBe(200);
      expect(response.body).toEqual(mockPayment);
      expect(paymentService.refundPayment).toHaveBeenCalledWith(
        {
          paymentId,
          ...refundData
        },
        'tenant-123'
      );
    });
  });
  
  describe('GET /api/payments', () => {
    it('should search payments successfully', async () => {
      // Mock data
      const mockPayments: Payment[] = [
        {
          id: 'payment-1',
          tenantId: 'tenant-123',
          orderId: 'order-1',
          amount: 100.50,
          currency: 'USD',
          provider: PaymentProvider.STRIPE,
          status: PaymentStatus.COMPLETED,
          createdAt: new Date(),
          updatedAt: new Date()
        },
        {
          id: 'payment-2',
          tenantId: 'tenant-123',
          orderId: 'order-2',
          amount: 200.75,
          currency: 'USD',
          provider: PaymentProvider.PAYPAL,
          status: PaymentStatus.PENDING,
          createdAt: new Date(),
          updatedAt: new Date()
        }
      ];
      
      const mockPaginatedResponse = {
        data: mockPayments,
        total: 2,
        page: 1,
        limit: 20,
        totalPages: 1
      };
      
      // Setup mocks
      (paymentService.searchPayments as jest.Mock).mockResolvedValue(mockPaginatedResponse);
      
      // Execute
      const response = await request(app)
        .get('/api/payments')
        .query({ orderId: 'order-1', status: PaymentStatus.COMPLETED });
      
      // Assert
      expect(response.status).toBe(200);
      expect(response.body).toEqual(mockPaginatedResponse);
      expect(paymentService.searchPayments).toHaveBeenCalledWith({
        tenantId: 'tenant-123',
        orderId: 'order-1',
        status: PaymentStatus.COMPLETED
      });
    });
  });
  
  describe('POST /api/payments/methods', () => {
    it('should create a payment method successfully', async () => {
      // Mock data
      const methodRequest: CreatePaymentMethodRequest = {
        tenantId: 'tenant-123',
        customerId: 'customer-123',
        provider: PaymentProvider.STRIPE,
        type: PaymentMethodType.CREDIT_CARD,
        token: 'tok_visa'
      };
      
      const mockMethod: PaymentMethod = {
        id: 'method-123',
        tenantId: methodRequest.tenantId,
        customerId: methodRequest.customerId,
        provider: methodRequest.provider,
        type: methodRequest.type,
        externalId: 'pm_123456',
        isDefault: true,
        lastFour: '4242',
        expiryMonth: 12,
        expiryYear: 2025,
        cardBrand: 'visa',
        createdAt: new Date(),
        updatedAt: new Date()
      };
      
      // Setup mocks
      (paymentService.createPaymentMethod as jest.Mock).mockResolvedValue(mockMethod);
      
      // Execute
      const response = await request(app)
        .post('/api/payments/methods')
        .send({
          customerId: methodRequest.customerId,
          provider: methodRequest.provider,
          type: methodRequest.type,
          token: methodRequest.token
        });
      
      // Assert
      expect(response.status).toBe(201);
      expect(response.body).toEqual(mockMethod);
      expect(paymentService.createPaymentMethod).toHaveBeenCalledWith({
        ...methodRequest,
        tenantId: 'tenant-123' // Added by auth middleware
      });
    });
  });
  
  describe('POST /api/payments/webhooks/:provider', () => {
    it('should process a webhook successfully', async () => {
      // Mock data
      const provider = PaymentProvider.STRIPE;
      const webhookData = {
        id: 'evt_123456',
        type: 'payment_intent.succeeded',
        data: {
          object: {
            id: 'pi_123456',
            status: 'succeeded'
          }
        }
      };
      
      // Setup mocks
      (paymentService.processWebhook as jest.Mock).mockResolvedValue({
        id: 'webhook-123',
        provider,
        eventType: webhookData.type,
        eventData: webhookData,
        isProcessed: true
      });
      
      // Execute
      const response = await request(app)
        .post(`/api/payments/webhooks/${provider}`)
        .set('stripe-signature', 'sig_123456')
        .send(webhookData);
      
      // Assert
      expect(response.status).toBe(200);
      expect(paymentService.processWebhook).toHaveBeenCalledWith({
        provider,
        eventType: webhookData.type,
        eventData: webhookData,
        signature: 'sig_123456',
        headers: expect.any(Object)
      });
    });
    
    it('should handle webhook processing errors gracefully', async () => {
      // Mock error
      const mockError = new Error('Webhook processing failed');
      (paymentService.processWebhook as jest.Mock).mockRejectedValue(mockError);
      
      // Execute
      const response = await request(app)
        .post(`/api/payments/webhooks/${PaymentProvider.STRIPE}`)
        .send({ type: 'payment_intent.succeeded' });
      
      // Assert
      expect(response.status).toBe(200); // Still return 200 to prevent retries
      expect(response.body).toEqual({ error: mockError.message });
    });
  });
});