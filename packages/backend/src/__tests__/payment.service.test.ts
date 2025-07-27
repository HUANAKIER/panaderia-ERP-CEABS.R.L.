import { 
  PaymentProvider, 
  PaymentStatus,
  PaymentMethodType,
  CreatePaymentRequest,
  CreatePaymentMethodRequest,
  RefundPaymentRequest,
  ProcessWebhookRequest
} from '@bakery-crm-erp/shared';
import { PaymentModel } from '../models/payment.model';
import { PaymentService } from '../services/payment.service';
import subscriptionService from '../services/subscription.service';
import { createLogger } from '../utils/logger';

// Mock dependencies
jest.mock('../models/payment.model');
jest.mock('../services/subscription.service');
jest.mock('../utils/logger', () => ({
  createLogger: jest.fn().mockReturnValue({
    info: jest.fn(),
    error: jest.fn(),
    warn: jest.fn(),
    debug: jest.fn()
  })
}));

// Mock Stripe and PayPal
const mockStripe = {
  paymentIntents: {
    create: jest.fn(),
    retrieve: jest.fn(),
    update: jest.fn(),
    confirm: jest.fn(),
    cancel: jest.fn()
  },
  refunds: {
    create: jest.fn()
  },
  paymentMethods: {
    create: jest.fn(),
    attach: jest.fn(),
    detach: jest.fn()
  },
  customers: {
    create: jest.fn()
  },
  webhooks: {
    constructEvent: jest.fn()
  }
};

const mockPaypal = {
  orders: {
    create: jest.fn(),
    capture: jest.fn()
  },
  refunds: {
    create: jest.fn()
  }
};

// Mock the payment service with our mocked dependencies
jest.mock('../services/payment.service', () => {
  const originalModule = jest.requireActual('../services/payment.service');
  
  // Replace the stripe and paypal objects with our mocks
  const PaymentServiceWithMocks = originalModule.PaymentService;
  PaymentServiceWithMocks.prototype.stripe = mockStripe;
  PaymentServiceWithMocks.prototype.paypal = mockPaypal;
  
  return {
    __esModule: true,
    PaymentService: PaymentServiceWithMocks,
    default: new PaymentServiceWithMocks()
  };
});

describe('PaymentService', () => {
  let paymentService: PaymentService;
  let mockPaymentModel: jest.Mocked<PaymentModel>;
  
  beforeEach(() => {
    jest.clearAllMocks();
    
    // Reset mocks
    mockPaymentModel = new PaymentModel(null) as jest.Mocked<PaymentModel>;
    (PaymentModel as jest.Mock).mockImplementation(() => mockPaymentModel);
    
    // Mock subscription service
    (subscriptionService.validateFeatureAccess as jest.Mock).mockResolvedValue(true);
    
    // Create service instance
    paymentService = new PaymentService();
  });
  
  describe('createPayment', () => {
    it('should create a Stripe payment successfully', async () => {
      // Mock data
      const paymentRequest: CreatePaymentRequest = {
        tenantId: 'tenant-123',
        orderId: 'order-123',
        amount: 100.50,
        currency: 'USD',
        provider: PaymentProvider.STRIPE,
        paymentMethodId: 'pm_123456'
      };
      
      const mockPayment = {
        id: 'payment-123',
        tenantId: paymentRequest.tenantId,
        orderId: paymentRequest.orderId,
        amount: paymentRequest.amount,
        currency: paymentRequest.currency,
        provider: paymentRequest.provider,
        status: PaymentStatus.PENDING
      };
      
      const mockPaymentIntent = {
        id: 'pi_123456',
        client_secret: 'pi_secret_123456',
        status: 'requires_confirmation'
      };
      
      // Setup mocks
      mockPaymentModel.createPayment.mockResolvedValue(mockPayment);
      mockPaymentModel.updatePaymentExternalDetails.mockResolvedValue({
        ...mockPayment,
        externalId: mockPaymentIntent.id,
        externalStatus: mockPaymentIntent.status
      });
      
      mockStripe.paymentIntents.create.mockResolvedValue(mockPaymentIntent);
      
      // Execute
      const result = await paymentService.createPayment(paymentRequest);
      
      // Assert
      expect(mockPaymentModel.createPayment).toHaveBeenCalledWith(paymentRequest);
      expect(mockStripe.paymentIntents.create).toHaveBeenCalledWith(expect.objectContaining({
        amount: Math.round(paymentRequest.amount * 100), // Stripe uses cents
        currency: paymentRequest.currency.toLowerCase(),
        payment_method: paymentRequest.paymentMethodId,
        confirm: true
      }));
      
      expect(mockPaymentModel.updatePaymentExternalDetails).toHaveBeenCalledWith(
        mockPayment.id,
        mockPaymentIntent.id,
        mockPaymentIntent.status,
        paymentRequest.tenantId
      );
      
      expect(result).toEqual({
        payment: {
          ...mockPayment,
          externalId: mockPaymentIntent.id,
          externalStatus: mockPaymentIntent.status
        },
        clientSecret: mockPaymentIntent.client_secret,
        requiresAction: false
      });
    });
    
    it('should create a PayPal payment successfully', async () => {
      // Mock data
      const paymentRequest: CreatePaymentRequest = {
        tenantId: 'tenant-123',
        orderId: 'order-123',
        amount: 100.50,
        currency: 'USD',
        provider: PaymentProvider.PAYPAL,
        returnUrl: 'https://example.com/return',
        cancelUrl: 'https://example.com/cancel'
      };
      
      const mockPayment = {
        id: 'payment-123',
        tenantId: paymentRequest.tenantId,
        orderId: paymentRequest.orderId,
        amount: paymentRequest.amount,
        currency: paymentRequest.currency,
        provider: paymentRequest.provider,
        status: PaymentStatus.PENDING
      };
      
      const mockPayPalOrder = {
        id: 'order-123456',
        status: 'CREATED',
        links: [
          {
            href: 'https://www.sandbox.paypal.com/checkoutnow?token=123456',
            rel: 'approve',
            method: 'GET'
          }
        ]
      };
      
      // Setup mocks
      mockPaymentModel.createPayment.mockResolvedValue(mockPayment);
      mockPaymentModel.updatePaymentExternalDetails.mockResolvedValue({
        ...mockPayment,
        externalId: mockPayPalOrder.id,
        externalStatus: mockPayPalOrder.status
      });
      
      mockPaypal.orders.create.mockResolvedValue(mockPayPalOrder);
      
      // Execute
      const result = await paymentService.createPayment(paymentRequest);
      
      // Assert
      expect(mockPaymentModel.createPayment).toHaveBeenCalledWith(paymentRequest);
      expect(mockPaypal.orders.create).toHaveBeenCalledWith(expect.objectContaining({
        purchase_units: expect.arrayContaining([
          expect.objectContaining({
            amount: expect.objectContaining({
              currency_code: paymentRequest.currency,
              value: paymentRequest.amount.toFixed(2)
            })
          })
        ]),
        application_context: expect.objectContaining({
          return_url: paymentRequest.returnUrl,
          cancel_url: paymentRequest.cancelUrl
        })
      }));
      
      expect(mockPaymentModel.updatePaymentExternalDetails).toHaveBeenCalledWith(
        mockPayment.id,
        mockPayPalOrder.id,
        mockPayPalOrder.status,
        paymentRequest.tenantId
      );
      
      expect(result).toEqual({
        payment: {
          ...mockPayment,
          externalId: mockPayPalOrder.id,
          externalStatus: mockPayPalOrder.status
        },
        redirectUrl: mockPayPalOrder.links[0].href,
        requiresAction: true
      });
    });
    
    it('should handle payment creation errors', async () => {
      // Mock data
      const paymentRequest: CreatePaymentRequest = {
        tenantId: 'tenant-123',
        orderId: 'order-123',
        amount: 100.50,
        currency: 'USD',
        provider: PaymentProvider.STRIPE
      };
      
      const mockPayment = {
        id: 'payment-123',
        tenantId: paymentRequest.tenantId,
        orderId: paymentRequest.orderId,
        amount: paymentRequest.amount,
        currency: paymentRequest.currency,
        provider: paymentRequest.provider,
        status: PaymentStatus.PENDING
      };
      
      // Setup mocks
      mockPaymentModel.createPayment.mockResolvedValue(mockPayment);
      mockStripe.paymentIntents.create.mockRejectedValue(new Error('Stripe error'));
      mockPaymentModel.updatePaymentStatus = jest.fn().mockResolvedValue({
        ...mockPayment,
        status: PaymentStatus.FAILED,
        errorMessage: 'Stripe error'
      });
      
      // Execute and assert
      await expect(paymentService.createPayment(paymentRequest)).rejects.toThrow('Stripe error');
      expect(mockPaymentModel.updatePaymentStatus).toHaveBeenCalledWith(
        mockPayment.id,
        PaymentStatus.FAILED,
        paymentRequest.tenantId,
        'Stripe error'
      );
    });
  });
  
  describe('confirmPayment', () => {
    it('should confirm a Stripe payment successfully', async () => {
      // Mock data
      const paymentId = 'payment-123';
      const tenantId = 'tenant-123';
      const confirmationData = { paymentIntentId: 'pi_123456' };
      
      const mockPayment = {
        id: paymentId,
        tenantId,
        provider: PaymentProvider.STRIPE,
        externalId: confirmationData.paymentIntentId,
        status: PaymentStatus.PENDING
      };
      
      const mockPaymentIntent = {
        id: confirmationData.paymentIntentId,
        status: 'succeeded'
      };
      
      // Setup mocks
      mockPaymentModel.findById.mockResolvedValue(mockPayment);
      mockStripe.paymentIntents.retrieve.mockResolvedValue(mockPaymentIntent);
      mockPaymentModel.updatePaymentExternalDetails.mockResolvedValue({
        ...mockPayment,
        externalStatus: mockPaymentIntent.status
      });
      mockPaymentModel.updatePaymentStatus = jest.fn().mockResolvedValue({
        ...mockPayment,
        status: PaymentStatus.COMPLETED
      });
      
      // Execute
      const result = await paymentService.confirmPayment(paymentId, confirmationData, tenantId);
      
      // Assert
      expect(mockPaymentModel.findById).toHaveBeenCalledWith(paymentId, tenantId);
      expect(mockStripe.paymentIntents.retrieve).toHaveBeenCalledWith(confirmationData.paymentIntentId);
      expect(mockPaymentModel.updatePaymentExternalDetails).toHaveBeenCalledWith(
        paymentId,
        mockPaymentIntent.id,
        mockPaymentIntent.status,
        tenantId
      );
      expect(mockPaymentModel.updatePaymentStatus).toHaveBeenCalledWith(
        paymentId,
        PaymentStatus.COMPLETED,
        tenantId
      );
      
      expect(result).toEqual({
        ...mockPayment,
        status: PaymentStatus.COMPLETED
      });
    });
    
    it('should confirm a PayPal payment successfully', async () => {
      // Mock data
      const paymentId = 'payment-123';
      const tenantId = 'tenant-123';
      const confirmationData = { orderId: 'order-123456' };
      
      const mockPayment = {
        id: paymentId,
        tenantId,
        provider: PaymentProvider.PAYPAL,
        externalId: confirmationData.orderId,
        status: PaymentStatus.PENDING,
        metadata: {}
      };
      
      const mockCaptureResult = {
        id: confirmationData.orderId,
        status: 'COMPLETED',
        purchase_units: [
          {
            payments: {
              captures: [
                {
                  id: 'capture-123456',
                  status: 'COMPLETED',
                  amount: {
                    value: '100.00',
                    currency_code: 'USD'
                  }
                }
              ]
            }
          }
        ]
      };
      
      // Setup mocks
      mockPaymentModel.findById.mockResolvedValue(mockPayment);
      mockPaypal.orders.capture.mockResolvedValue(mockCaptureResult);
      mockPaymentModel.updatePaymentExternalDetails.mockResolvedValue({
        ...mockPayment,
        externalStatus: mockCaptureResult.status
      });
      mockPaymentModel.updatePayment.mockResolvedValue({
        ...mockPayment,
        metadata: { captureId: 'capture-123456' }
      });
      mockPaymentModel.updatePaymentStatus = jest.fn().mockResolvedValue({
        ...mockPayment,
        status: PaymentStatus.COMPLETED,
        metadata: { captureId: 'capture-123456' }
      });
      
      // Execute
      const result = await paymentService.confirmPayment(paymentId, confirmationData, tenantId);
      
      // Assert
      expect(mockPaymentModel.findById).toHaveBeenCalledWith(paymentId, tenantId);
      expect(mockPaypal.orders.capture).toHaveBeenCalledWith(confirmationData.orderId);
      expect(mockPaymentModel.updatePaymentExternalDetails).toHaveBeenCalledWith(
        paymentId,
        mockCaptureResult.id,
        mockCaptureResult.status,
        tenantId
      );
      expect(mockPaymentModel.updatePayment).toHaveBeenCalledWith(
        paymentId,
        { metadata: { captureId: 'capture-123456' } },
        tenantId
      );
      expect(mockPaymentModel.updatePaymentStatus).toHaveBeenCalledWith(
        paymentId,
        PaymentStatus.COMPLETED,
        tenantId
      );
      
      expect(result).toEqual({
        ...mockPayment,
        status: PaymentStatus.COMPLETED,
        metadata: { captureId: 'capture-123456' }
      });
    });
  });
  
  describe('refundPayment', () => {
    it('should refund a Stripe payment successfully', async () => {
      // Mock data
      const refundRequest: RefundPaymentRequest = {
        paymentId: 'payment-123',
        amount: 50.25,
        reason: 'requested_by_customer'
      };
      const tenantId = 'tenant-123';
      
      const mockPayment = {
        id: refundRequest.paymentId,
        tenantId,
        provider: PaymentProvider.STRIPE,
        externalId: 'pi_123456',
        status: PaymentStatus.COMPLETED,
        amount: 100.50,
        currency: 'USD'
      };
      
      const mockRefund = {
        id: 're_123456',
        payment_intent: mockPayment.externalId,
        amount: Math.round(refundRequest.amount! * 100),
        status: 'succeeded'
      };
      
      // Setup mocks
      mockPaymentModel.findById.mockResolvedValue(mockPayment);
      mockStripe.refunds.create.mockResolvedValue(mockRefund);
      mockPaymentModel.updatePayment.mockResolvedValue({
        ...mockPayment,
        status: PaymentStatus.PARTIALLY_REFUNDED,
        refundedAmount: refundRequest.amount
      });
      
      // Execute
      const result = await paymentService.refundPayment(refundRequest, tenantId);
      
      // Assert
      expect(mockPaymentModel.findById).toHaveBeenCalledWith(refundRequest.paymentId, tenantId);
      expect(mockStripe.refunds.create).toHaveBeenCalledWith({
        payment_intent: mockPayment.externalId,
        amount: Math.round(refundRequest.amount! * 100),
        reason: refundRequest.reason
      });
      expect(mockPaymentModel.updatePayment).toHaveBeenCalledWith(
        refundRequest.paymentId,
        {
          status: PaymentStatus.PARTIALLY_REFUNDED,
          refundedAmount: refundRequest.amount
        },
        tenantId
      );
      
      expect(result).toEqual({
        ...mockPayment,
        status: PaymentStatus.PARTIALLY_REFUNDED,
        refundedAmount: refundRequest.amount
      });
    });
    
    it('should handle full refunds correctly', async () => {
      // Mock data
      const refundRequest: RefundPaymentRequest = {
        paymentId: 'payment-123'
      };
      const tenantId = 'tenant-123';
      
      const mockPayment = {
        id: refundRequest.paymentId,
        tenantId,
        provider: PaymentProvider.STRIPE,
        externalId: 'pi_123456',
        status: PaymentStatus.COMPLETED,
        amount: 100.50,
        currency: 'USD'
      };
      
      const mockRefund = {
        id: 're_123456',
        payment_intent: mockPayment.externalId,
        amount: Math.round(mockPayment.amount * 100),
        status: 'succeeded'
      };
      
      // Setup mocks
      mockPaymentModel.findById.mockResolvedValue(mockPayment);
      mockStripe.refunds.create.mockResolvedValue(mockRefund);
      mockPaymentModel.updatePayment.mockResolvedValue({
        ...mockPayment,
        status: PaymentStatus.REFUNDED,
        refundedAmount: mockPayment.amount
      });
      
      // Execute
      const result = await paymentService.refundPayment(refundRequest, tenantId);
      
      // Assert
      expect(mockStripe.refunds.create).toHaveBeenCalledWith({
        payment_intent: mockPayment.externalId,
        amount: Math.round(mockPayment.amount * 100),
        reason: 'requested_by_customer'
      });
      expect(mockPaymentModel.updatePayment).toHaveBeenCalledWith(
        refundRequest.paymentId,
        {
          status: PaymentStatus.REFUNDED,
          refundedAmount: mockPayment.amount
        },
        tenantId
      );
      
      expect(result.status).toBe(PaymentStatus.REFUNDED);
    });
  });
  
  describe('createPaymentMethod', () => {
    it('should create a Stripe payment method successfully', async () => {
      // Mock data
      const methodRequest: CreatePaymentMethodRequest = {
        tenantId: 'tenant-123',
        customerId: 'customer-123',
        provider: PaymentProvider.STRIPE,
        type: PaymentMethodType.CREDIT_CARD,
        token: 'tok_visa',
        isDefault: true,
        billingDetails: {
          name: 'Test User',
          email: 'test@example.com'
        }
      };
      
      const mockStripeMethod = {
        id: 'pm_123456',
        type: 'card',
        card: {
          brand: 'visa',
          last4: '4242',
          exp_month: 12,
          exp_year: 2025
        }
      };
      
      const mockCustomer = {
        id: 'cus_123456',
        email: methodRequest.billingDetails?.email,
        name: methodRequest.billingDetails?.name
      };
      
      const mockCreatedMethod = {
        id: 'method-123',
        tenantId: methodRequest.tenantId,
        customerId: methodRequest.customerId,
        provider: methodRequest.provider,
        type: methodRequest.type,
        externalId: mockStripeMethod.id,
        isDefault: methodRequest.isDefault,
        lastFour: mockStripeMethod.card.last4,
        expiryMonth: mockStripeMethod.card.exp_month,
        expiryYear: mockStripeMethod.card.exp_year,
        cardBrand: mockStripeMethod.card.brand
      };
      
      // Setup mocks
      mockStripe.paymentMethods.create.mockResolvedValue(mockStripeMethod);
      mockStripe.customers.create.mockResolvedValue(mockCustomer);
      mockStripe.paymentMethods.attach.mockResolvedValue({
        ...mockStripeMethod,
        customer: mockCustomer.id
      });
      mockPaymentModel.createPaymentMethod.mockResolvedValue(mockCreatedMethod);
      
      // Execute
      const result = await paymentService.createPaymentMethod(methodRequest);
      
      // Assert
      expect(mockStripe.paymentMethods.create).toHaveBeenCalledWith({
        type: 'card',
        card: { token: methodRequest.token }
      });
      expect(mockStripe.customers.create).toHaveBeenCalledWith({
        email: methodRequest.billingDetails?.email,
        name: methodRequest.billingDetails?.name
      });
      expect(mockStripe.paymentMethods.attach).toHaveBeenCalledWith(
        mockStripeMethod.id,
        { customer: mockCustomer.id }
      );
      expect(mockPaymentModel.createPaymentMethod).toHaveBeenCalledWith(
        expect.objectContaining({
          customerId: methodRequest.customerId,
          provider: methodRequest.provider,
          type: methodRequest.type,
          isDefault: methodRequest.isDefault,
          lastFour: mockStripeMethod.card.last4,
          expiryMonth: mockStripeMethod.card.exp_month,
          expiryYear: mockStripeMethod.card.exp_year,
          cardBrand: mockStripeMethod.card.brand,
          billingDetails: methodRequest.billingDetails
        }),
        mockStripeMethod.id,
        methodRequest.tenantId
      );
      
      expect(result).toEqual(mockCreatedMethod);
    });
  });
  
  describe('processWebhook', () => {
    it('should process a Stripe webhook successfully', async () => {
      // Mock data
      const webhookRequest: ProcessWebhookRequest = {
        provider: PaymentProvider.STRIPE,
        eventType: 'payment_intent.succeeded',
        eventData: {
          id: 'evt_123456',
          type: 'payment_intent.succeeded',
          data: {
            object: {
              id: 'pi_123456',
              status: 'succeeded',
              metadata: {
                paymentId: 'payment-123',
                tenantId: 'tenant-123'
              }
            }
          }
        },
        signature: 'sig_123456'
      };
      
      const mockPayment = {
        id: 'payment-123',
        tenantId: 'tenant-123',
        provider: PaymentProvider.STRIPE,
        externalId: 'pi_123456',
        status: PaymentStatus.PENDING
      };
      
      const mockWebhookEvent = {
        id: 'event-123',
        paymentId: mockPayment.id,
        provider: webhookRequest.provider,
        eventType: webhookRequest.eventType,
        eventData: webhookRequest.eventData,
        isProcessed: false
      };
      
      // Setup mocks
      mockStripe.webhooks.constructEvent.mockReturnValue(webhookRequest.eventData);
      mockPaymentModel.recordWebhookEvent.mockResolvedValue(mockWebhookEvent);
      mockPaymentModel.findById.mockResolvedValue(mockPayment);
      mockPaymentModel.updatePaymentStatus = jest.fn().mockResolvedValue({
        ...mockPayment,
        status: PaymentStatus.COMPLETED
      });
      mockPaymentModel.markWebhookEventProcessed.mockResolvedValue({
        ...mockWebhookEvent,
        isProcessed: true,
        processedAt: expect.any(Date)
      });
      
      // Execute
      const result = await paymentService.processWebhook(webhookRequest);
      
      // Assert
      expect(mockStripe.webhooks.constructEvent).toHaveBeenCalled();
      expect(mockPaymentModel.recordWebhookEvent).toHaveBeenCalledWith({
        provider: webhookRequest.provider,
        eventType: webhookRequest.eventType,
        eventData: webhookRequest.eventData
      });
      expect(mockPaymentModel.findById).toHaveBeenCalledWith(
        mockPayment.id,
        mockPayment.tenantId
      );
      expect(mockPaymentModel.updatePaymentStatus).toHaveBeenCalledWith(
        mockPayment.id,
        PaymentStatus.COMPLETED,
        mockPayment.tenantId
      );
      expect(mockPaymentModel.markWebhookEventProcessed).toHaveBeenCalledWith(mockWebhookEvent.id);
      
      expect(result).toEqual({
        ...mockWebhookEvent,
        isProcessed: true,
        processedAt: expect.any(Date)
      });
    });
    
    it('should handle webhook processing errors', async () => {
      // Mock data
      const webhookRequest: ProcessWebhookRequest = {
        provider: PaymentProvider.STRIPE,
        eventType: 'payment_intent.succeeded',
        eventData: {
          id: 'evt_123456',
          type: 'payment_intent.succeeded',
          data: {
            object: {
              id: 'pi_123456',
              status: 'succeeded',
              metadata: {
                paymentId: 'payment-123',
                tenantId: 'tenant-123'
              }
            }
          }
        }
      };
      
      const mockWebhookEvent = {
        id: 'event-123',
        provider: webhookRequest.provider,
        eventType: webhookRequest.eventType,
        eventData: webhookRequest.eventData,
        isProcessed: false
      };
      
      const mockError = new Error('Processing error');
      
      // Setup mocks
      mockPaymentModel.recordWebhookEvent.mockResolvedValue(mockWebhookEvent);
      mockPaymentModel.findById.mockRejectedValue(mockError);
      mockPaymentModel.markWebhookEventProcessed.mockResolvedValue({
        ...mockWebhookEvent,
        isProcessed: true,
        processedAt: expect.any(Date),
        processingError: mockError.message
      });
      
      // Execute and assert
      await expect(paymentService.processWebhook(webhookRequest)).rejects.toThrow(mockError);
      expect(mockPaymentModel.markWebhookEventProcessed).toHaveBeenCalledWith(
        mockWebhookEvent.id,
        mockError.message
      );
    });
  });
  
  describe('schedulePaymentRetry', () => {
    it('should schedule a payment retry correctly', async () => {
      // Mock data
      const mockPayment = {
        id: 'payment-123',
        tenantId: 'tenant-123',
        provider: PaymentProvider.STRIPE,
        status: PaymentStatus.FAILED,
        retryCount: 0
      };
      
      const mockUpdatedPayment = {
        ...mockPayment,
        retryCount: 1,
        nextRetryAt: expect.any(Date)
      };
      
      // Setup mocks
      mockPaymentModel.updatePaymentRetryInfo.mockResolvedValue(mockUpdatedPayment);
      
      // Execute
      const result = await paymentService.schedulePaymentRetry(mockPayment);
      
      // Assert
      expect(mockPaymentModel.updatePaymentRetryInfo).toHaveBeenCalledWith(
        mockPayment.id,
        1,
        expect.any(Date),
        mockPayment.tenantId
      );
      
      expect(result).toEqual(mockUpdatedPayment);
    });
    
    it('should not retry if maximum attempts reached', async () => {
      // Mock data
      const mockPayment = {
        id: 'payment-123',
        tenantId: 'tenant-123',
        provider: PaymentProvider.STRIPE,
        status: PaymentStatus.FAILED,
        retryCount: 3 // Max is 3
      };
      
      // Execute
      const result = await paymentService.schedulePaymentRetry(mockPayment);
      
      // Assert
      expect(mockPaymentModel.updatePaymentRetryInfo).not.toHaveBeenCalled();
      expect(result).toEqual(mockPayment);
    });
  });
});