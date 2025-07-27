import { Pool } from 'pg';
import { 
  PaymentProvider, 
  PaymentStatus,
  PaymentMethodType,
  CreatePaymentRequest
} from '@bakery-crm-erp/shared';
import { PaymentModel } from '../models/payment.model';
import { createLogger } from '../utils/logger';

// Mock the database pool
jest.mock('pg', () => {
  const mPool = {
    connect: jest.fn().mockReturnValue({
      query: jest.fn(),
      release: jest.fn()
    }),
    query: jest.fn(),
    on: jest.fn()
  };
  return { Pool: jest.fn(() => mPool) };
});

// Mock the logger
jest.mock('../utils/logger', () => ({
  createLogger: jest.fn().mockReturnValue({
    info: jest.fn(),
    error: jest.fn(),
    warn: jest.fn(),
    debug: jest.fn()
  })
}));

describe('PaymentModel', () => {
  let paymentModel: PaymentModel;
  let mockPool: any;
  let mockClient: any;
  
  beforeEach(() => {
    jest.clearAllMocks();
    
    mockClient = {
      query: jest.fn(),
      release: jest.fn()
    };
    
    mockPool = new Pool();
    mockPool.connect.mockResolvedValue(mockClient);
    
    paymentModel = new PaymentModel(mockPool);
  });
  
  describe('createPayment', () => {
    it('should create a payment successfully', async () => {
      // Mock data
      const paymentData: CreatePaymentRequest = {
        tenantId: 'tenant-123',
        orderId: 'order-123',
        amount: 100.50,
        currency: 'USD',
        provider: PaymentProvider.STRIPE,
        metadata: { test: 'data' }
      };
      
      // Mock query responses
      const mockPaymentRow = {
        id: 'payment-123',
        tenant_id: paymentData.tenantId,
        order_id: paymentData.orderId,
        subscription_id: null,
        amount: paymentData.amount,
        currency: paymentData.currency,
        provider: paymentData.provider,
        status: PaymentStatus.PENDING,
        payment_method_id: null,
        payment_method_type: null,
        external_id: null,
        external_status: null,
        metadata: paymentData.metadata,
        error_message: null,
        refunded_amount: null,
        receipt_url: null,
        retry_count: 0,
        next_retry_at: null,
        created_at: new Date(),
        updated_at: new Date()
      };
      
      mockClient.query.mockImplementation((query, params) => {
        if (query.includes('INSERT INTO payments')) {
          return { rows: [mockPaymentRow] };
        }
        return { rows: [] };
      });
      
      // Execute
      const result = await paymentModel.createPayment(paymentData);
      
      // Assert
      expect(mockPool.connect).toHaveBeenCalled();
      expect(mockClient.query).toHaveBeenCalledWith(
        expect.stringContaining('INSERT INTO payments'),
        expect.arrayContaining([
          paymentData.tenantId,
          paymentData.orderId,
          null, // subscriptionId
          paymentData.amount,
          paymentData.currency,
          paymentData.provider,
          PaymentStatus.PENDING
        ])
      );
      
      expect(result).toEqual({
        id: mockPaymentRow.id,
        tenantId: mockPaymentRow.tenant_id,
        orderId: mockPaymentRow.order_id,
        subscriptionId: mockPaymentRow.subscription_id,
        amount: mockPaymentRow.amount,
        currency: mockPaymentRow.currency,
        provider: mockPaymentRow.provider,
        status: mockPaymentRow.status,
        paymentMethodId: mockPaymentRow.payment_method_id,
        paymentMethodType: mockPaymentRow.payment_method_type,
        externalId: mockPaymentRow.external_id,
        externalStatus: mockPaymentRow.external_status,
        metadata: mockPaymentRow.metadata,
        errorMessage: mockPaymentRow.error_message,
        refundedAmount: mockPaymentRow.refunded_amount,
        receiptUrl: mockPaymentRow.receipt_url,
        retryCount: mockPaymentRow.retry_count,
        nextRetryAt: mockPaymentRow.next_retry_at,
        createdAt: mockPaymentRow.created_at,
        updatedAt: mockPaymentRow.updated_at
      });
    });
    
    it('should handle errors when creating a payment', async () => {
      // Mock data
      const paymentData: CreatePaymentRequest = {
        tenantId: 'tenant-123',
        orderId: 'order-123',
        amount: 100.50,
        currency: 'USD',
        provider: PaymentProvider.STRIPE
      };
      
      // Mock error
      const mockError = new Error('Database error');
      mockClient.query.mockRejectedValue(mockError);
      
      // Execute and assert
      await expect(paymentModel.createPayment(paymentData)).rejects.toThrow(mockError);
      expect(createLogger('PaymentModel').error).toHaveBeenCalledWith(
        'Error creating payment',
        expect.objectContaining({ error: mockError, data: paymentData })
      );
    });
  });
  
  describe('updatePayment', () => {
    it('should update a payment successfully', async () => {
      // Mock data
      const paymentId = 'payment-123';
      const tenantId = 'tenant-123';
      const updateData = {
        status: PaymentStatus.COMPLETED,
        metadata: { updated: true },
        receiptUrl: 'https://receipt.url'
      };
      
      // Mock query response
      const mockUpdatedRow = {
        id: paymentId,
        tenant_id: tenantId,
        status: updateData.status,
        metadata: updateData.metadata,
        receipt_url: updateData.receiptUrl,
        created_at: new Date(),
        updated_at: new Date()
      };
      
      mockClient.query.mockResolvedValue({ rows: [mockUpdatedRow] });
      
      // Execute
      const result = await paymentModel.updatePayment(paymentId, updateData, tenantId);
      
      // Assert
      expect(mockClient.query).toHaveBeenCalledWith(
        expect.stringContaining('UPDATE payments'),
        expect.arrayContaining([
          updateData.status,
          JSON.stringify(updateData.metadata),
          updateData.receiptUrl,
          paymentId
        ])
      );
      
      expect(result.id).toBe(paymentId);
      expect(result.status).toBe(updateData.status);
      expect(result.metadata).toBe(updateData.metadata);
      expect(result.receiptUrl).toBe(updateData.receiptUrl);
    });
    
    it('should handle errors when updating a payment', async () => {
      // Mock data
      const paymentId = 'payment-123';
      const tenantId = 'tenant-123';
      const updateData = { status: PaymentStatus.FAILED };
      
      // Mock error
      const mockError = new Error('Database error');
      mockClient.query.mockRejectedValue(mockError);
      
      // Execute and assert
      await expect(paymentModel.updatePayment(paymentId, updateData, tenantId)).rejects.toThrow(mockError);
      expect(createLogger('PaymentModel').error).toHaveBeenCalledWith(
        'Error updating payment',
        expect.objectContaining({ error: mockError, id: paymentId })
      );
    });
  });
  
  describe('createPaymentMethod', () => {
    it('should create a payment method successfully', async () => {
      // Mock data
      const tenantId = 'tenant-123';
      const customerId = 'customer-123';
      const externalId = 'pm_123456';
      const methodData = {
        customerId,
        provider: PaymentProvider.STRIPE,
        type: PaymentMethodType.CREDIT_CARD,
        isDefault: true,
        lastFour: '4242',
        expiryMonth: 12,
        expiryYear: 2025,
        cardBrand: 'visa',
        billingDetails: { name: 'Test User' }
      };
      
      // Mock query responses
      const mockMethodRow = {
        id: 'method-123',
        tenant_id: tenantId,
        customer_id: customerId,
        provider: methodData.provider,
        type: methodData.type,
        external_id: externalId,
        is_default: methodData.isDefault,
        last_four: methodData.lastFour,
        expiry_month: methodData.expiryMonth,
        expiry_year: methodData.expiryYear,
        card_brand: methodData.cardBrand,
        billing_details: methodData.billingDetails,
        created_at: new Date(),
        updated_at: new Date()
      };
      
      mockClient.query.mockResolvedValue({ rows: [mockMethodRow] });
      
      // Execute
      const result = await paymentModel.createPaymentMethod(methodData, externalId, tenantId);
      
      // Assert
      expect(mockClient.query).toHaveBeenCalledWith(
        expect.stringContaining('INSERT INTO payment_methods'),
        expect.arrayContaining([
          tenantId,
          customerId,
          methodData.provider,
          methodData.type,
          externalId,
          methodData.isDefault
        ])
      );
      
      expect(result.id).toBe(mockMethodRow.id);
      expect(result.tenantId).toBe(mockMethodRow.tenant_id);
      expect(result.customerId).toBe(mockMethodRow.customer_id);
      expect(result.provider).toBe(mockMethodRow.provider);
      expect(result.type).toBe(mockMethodRow.type);
      expect(result.externalId).toBe(mockMethodRow.external_id);
      expect(result.isDefault).toBe(mockMethodRow.is_default);
    });
  });
  
  describe('getPaymentMethods', () => {
    it('should get payment methods for a tenant', async () => {
      // Mock data
      const tenantId = 'tenant-123';
      
      // Mock query response
      const mockMethods = [
        {
          id: 'method-1',
          tenant_id: tenantId,
          customer_id: 'customer-1',
          provider: PaymentProvider.STRIPE,
          type: PaymentMethodType.CREDIT_CARD,
          external_id: 'pm_123',
          is_default: true,
          created_at: new Date(),
          updated_at: new Date()
        },
        {
          id: 'method-2',
          tenant_id: tenantId,
          customer_id: 'customer-2',
          provider: PaymentProvider.PAYPAL,
          type: PaymentMethodType.PAYPAL,
          external_id: 'pp_456',
          is_default: false,
          created_at: new Date(),
          updated_at: new Date()
        }
      ];
      
      mockClient.query.mockResolvedValue({ rows: mockMethods });
      
      // Execute
      const result = await paymentModel.getPaymentMethods(tenantId);
      
      // Assert
      expect(mockClient.query).toHaveBeenCalledWith(
        expect.stringContaining('SELECT * FROM payment_methods WHERE tenant_id = $1'),
        [tenantId]
      );
      
      expect(result).toHaveLength(2);
      expect(result[0].id).toBe(mockMethods[0].id);
      expect(result[0].tenantId).toBe(mockMethods[0].tenant_id);
      expect(result[0].provider).toBe(mockMethods[0].provider);
      expect(result[0].isDefault).toBe(mockMethods[0].is_default);
      
      expect(result[1].id).toBe(mockMethods[1].id);
      expect(result[1].provider).toBe(mockMethods[1].provider);
    });
  });
  
  describe('recordWebhookEvent', () => {
    it('should record a webhook event successfully', async () => {
      // Mock data
      const webhookData = {
        paymentId: 'payment-123',
        provider: PaymentProvider.STRIPE,
        eventType: 'payment_intent.succeeded',
        eventData: { id: 'evt_123', object: 'event' }
      };
      
      // Mock query response
      const mockEventRow = {
        id: 'event-123',
        payment_id: webhookData.paymentId,
        provider: webhookData.provider,
        event_type: webhookData.eventType,
        event_data: webhookData.eventData,
        processed_at: null,
        is_processed: false,
        processing_error: null,
        created_at: new Date()
      };
      
      mockPool.query.mockResolvedValue({ rows: [mockEventRow] });
      
      // Execute
      const result = await paymentModel.recordWebhookEvent(webhookData);
      
      // Assert
      expect(mockPool.query).toHaveBeenCalledWith(
        expect.stringContaining('INSERT INTO payment_webhook_events'),
        expect.arrayContaining([
          webhookData.paymentId,
          webhookData.provider,
          webhookData.eventType,
          JSON.stringify(webhookData.eventData)
        ])
      );
      
      expect(result.id).toBe(mockEventRow.id);
      expect(result.paymentId).toBe(mockEventRow.payment_id);
      expect(result.provider).toBe(mockEventRow.provider);
      expect(result.eventType).toBe(mockEventRow.event_type);
      expect(result.eventData).toBe(mockEventRow.event_data);
      expect(result.isProcessed).toBe(mockEventRow.is_processed);
    });
  });
  
  describe('searchPayments', () => {
    it('should search payments with filters', async () => {
      // Mock data
      const searchParams = {
        tenantId: 'tenant-123',
        orderId: 'order-123',
        status: PaymentStatus.COMPLETED
      };
      
      // Mock query responses
      const mockCountResult = { rows: [{ count: '2' }] };
      const mockPaymentsResult = {
        rows: [
          {
            id: 'payment-1',
            tenant_id: searchParams.tenantId,
            order_id: searchParams.orderId,
            status: searchParams.status,
            amount: 100.00,
            created_at: new Date(),
            updated_at: new Date()
          },
          {
            id: 'payment-2',
            tenant_id: searchParams.tenantId,
            order_id: searchParams.orderId,
            status: searchParams.status,
            amount: 200.00,
            created_at: new Date(),
            updated_at: new Date()
          }
        ]
      };
      
      mockClient.query.mockImplementation((query) => {
        if (query.includes('COUNT(*)')) {
          return mockCountResult;
        }
        return mockPaymentsResult;
      });
      
      // Execute
      const result = await paymentModel.searchPayments(searchParams);
      
      // Assert
      expect(mockClient.query).toHaveBeenCalledWith(
        expect.stringContaining('SELECT COUNT(*)'),
        expect.arrayContaining([
          searchParams.tenantId,
          searchParams.orderId,
          searchParams.status
        ])
      );
      
      expect(result.total).toBe(2);
      expect(result.data).toHaveLength(2);
      expect(result.data[0].id).toBe('payment-1');
      expect(result.data[0].tenantId).toBe(searchParams.tenantId);
      expect(result.data[0].orderId).toBe(searchParams.orderId);
      expect(result.data[0].status).toBe(searchParams.status);
      expect(result.data[1].id).toBe('payment-2');
    });
  });
});