import { 
  Payment, 
  PaymentMethod,
  PaymentWebhookEvent,
  CreatePaymentRequest,
  CreatePaymentResponse,
  UpdatePaymentRequest,
  ProcessWebhookRequest,
  RefundPaymentRequest,
  PaymentSearchParams,
  PaymentStatus,
  PaymentProvider,
  PaymentMethodType,
  CreatePaymentMethodRequest,
  PaginatedResponse,
  PaymentConfig
} from '@bakery-crm-erp/shared';
import { PaymentModel } from '../models/payment.model';
import { createLogger } from '../utils/logger';
import database from '../utils/database';
import { SubscriptionService } from './subscription.service';
import orderService from './order.service';

// Import payment gateway libraries
// Note: In a real implementation, these would be installed via npm
// For this example, we'll mock the implementations
const stripe = {
  paymentIntents: {
    create: async (data: any) => ({
      id: `pi_${Math.random().toString(36).substring(2, 15)}`,
      client_secret: `pi_secret_${Math.random().toString(36).substring(2, 15)}`,
      status: 'requires_payment_method'
    }),
    retrieve: async (id: string) => ({
      id,
      status: 'succeeded',
      amount: 1000,
      currency: 'usd'
    }),
    update: async (id: string, data: any) => ({
      id,
      status: 'requires_confirmation',
      ...data
    }),
    confirm: async (id: string) => ({
      id,
      status: 'succeeded'
    }),
    cancel: async (id: string) => ({
      id,
      status: 'canceled'
    })
  },
  refunds: {
    create: async (data: any) => ({
      id: `re_${Math.random().toString(36).substring(2, 15)}`,
      payment_intent: data.payment_intent,
      amount: data.amount,
      status: 'succeeded'
    })
  },
  paymentMethods: {
    create: async (data: any) => ({
      id: `pm_${Math.random().toString(36).substring(2, 15)}`,
      type: data.type,
      card: {
        brand: 'visa',
        last4: '4242',
        exp_month: 12,
        exp_year: 2025
      }
    }),
    attach: async (id: string, data: any) => ({
      id,
      customer: data.customer
    }),
    detach: async (id: string) => ({
      id,
      deleted: true
    })
  },
  customers: {
    create: async (data: any) => ({
      id: `cus_${Math.random().toString(36).substring(2, 15)}`,
      email: data.email,
      name: data.name
    })
  },
  webhooks: {
    constructEvent: (body: string, signature: string, secret: string) => {
      // In a real implementation, this would validate the signature
      return JSON.parse(body);
    }
  }
};

const paypal = {
  orders: {
    create: async (data: any) => ({
      id: `order-${Math.random().toString(36).substring(2, 15)}`,
      status: 'CREATED',
      links: [
        {
          href: `https://www.sandbox.paypal.com/checkoutnow?token=${Math.random().toString(36).substring(2, 15)}`,
          rel: 'approve',
          method: 'GET'
        }
      ]
    }),
    capture: async (id: string) => ({
      id,
      status: 'COMPLETED',
      purchase_units: [
        {
          payments: {
            captures: [
              {
                id: `capture-${Math.random().toString(36).substring(2, 15)}`,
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
    })
  },
  refunds: {
    create: async (captureId: string, data: any) => ({
      id: `refund-${Math.random().toString(36).substring(2, 15)}`,
      status: 'COMPLETED',
      amount: {
        value: data.amount.value,
        currency_code: data.amount.currency_code
      }
    })
  }
};

const logger = createLogger('PaymentService');
const paymentModel = new PaymentModel(database.pool);

/**
 * Payment configuration
 */
const paymentConfig: PaymentConfig = {
  providers: {
    stripe: {
      secretKey: process.env.STRIPE_SECRET_KEY || 'sk_test_mock_key',
      publishableKey: process.env.STRIPE_PUBLISHABLE_KEY || 'pk_test_mock_key',
      webhookSecret: process.env.STRIPE_WEBHOOK_SECRET || 'whsec_mock_secret'
    },
    paypal: {
      clientId: process.env.PAYPAL_CLIENT_ID || 'mock_client_id',
      clientSecret: process.env.PAYPAL_CLIENT_SECRET || 'mock_client_secret',
      webhookId: process.env.PAYPAL_WEBHOOK_ID || 'mock_webhook_id',
      environment: 'sandbox'
    }
  },
  defaultCurrency: 'USD',
  paymentRetrySchedule: [1, 24, 72], // Retry after 1 hour, 24 hours, and 72 hours
  maxRetryAttempts: 3
};

/**
 * Service for payment processing operations
 */
export class PaymentService {
  /**
   * Create a new payment
   * @param data Payment creation data
   * @returns Payment creation response
   */
  async createPayment(data: CreatePaymentRequest): Promise<CreatePaymentResponse> {
    try {
      logger.info('Creating payment', { 
        tenantId: data.tenantId,
        amount: data.amount,
        provider: data.provider
      });
      
      // Check if tenant has access to payment processing feature
      const hasAccess = await subscriptionService.validateFeatureAccess(
        data.tenantId,
        'orders'
      );
      
      if (!hasAccess) {
        throw new Error('Subscription does not include payment processing feature');
      }
      
      // Create payment record in database
      const payment = await paymentModel.createPayment(data);
      
      // Process payment with the appropriate provider
      if (data.provider === PaymentProvider.STRIPE) {
        return await this.processStripePayment(payment, data);
      } else if (data.provider === PaymentProvider.PAYPAL) {
        return await this.processPayPalPayment(payment, data);
      } else {
        throw new Error(`Unsupported payment provider: ${data.provider}`);
      }
    } catch (error) {
      logger.error('Error creating payment', { error, data });
      throw error;
    }
  }
  
  /**
   * Process a Stripe payment
   * @param payment Payment entity
   * @param data Payment creation data
   * @returns Payment creation response
   */
  private async processStripePayment(
    payment: Payment, 
    data: CreatePaymentRequest
  ): Promise<CreatePaymentResponse> {
    try {
      // Create a payment intent with Stripe
      const paymentIntent = await stripe.paymentIntents.create({
        amount: Math.round(data.amount * 100), // Stripe uses cents
        currency: data.currency.toLowerCase(),
        payment_method: data.paymentMethodId,
        confirm: data.paymentMethodId ? true : false,
        return_url: data.returnUrl,
        metadata: {
          paymentId: payment.id,
          tenantId: data.tenantId,
          orderId: data.orderId || '',
          subscriptionId: data.subscriptionId || ''
        }
      });
      
      // Update payment with external ID
      await paymentModel.updatePaymentExternalDetails(
        payment.id,
        paymentIntent.id,
        paymentIntent.status,
        data.tenantId
      );
      
      // Return appropriate response based on payment intent status
      if (paymentIntent.status === 'succeeded') {
        // Payment was successful immediately
        await this.updatePaymentStatus(
          payment.id,
          PaymentStatus.COMPLETED,
          data.tenantId
        );
        
        return {
          payment: {
            ...payment,
            status: PaymentStatus.COMPLETED,
            externalId: paymentIntent.id,
            externalStatus: paymentIntent.status
          },
          requiresAction: false
        };
      } else if (
        paymentIntent.status === 'requires_action' || 
        paymentIntent.status === 'requires_confirmation'
      ) {
        // Payment requires additional action
        return {
          payment: {
            ...payment,
            externalId: paymentIntent.id,
            externalStatus: paymentIntent.status
          },
          clientSecret: paymentIntent.client_secret,
          requiresAction: true
        };
      } else {
        // Payment is still processing or requires payment method
        return {
          payment: {
            ...payment,
            externalId: paymentIntent.id,
            externalStatus: paymentIntent.status
          },
          clientSecret: paymentIntent.client_secret,
          requiresAction: false
        };
      }
    } catch (error) {
      // Update payment status to failed
      await this.updatePaymentStatus(
        payment.id,
        PaymentStatus.FAILED,
        data.tenantId,
        error.message
      );
      
      logger.error('Error processing Stripe payment', { error, paymentId: payment.id });
      throw error;
    }
  }
  
  /**
   * Process a PayPal payment
   * @param payment Payment entity
   * @param data Payment creation data
   * @returns Payment creation response
   */
  private async processPayPalPayment(
    payment: Payment, 
    data: CreatePaymentRequest
  ): Promise<CreatePaymentResponse> {
    try {
      // Create a PayPal order
      const paypalOrder = await paypal.orders.create({
        intent: 'CAPTURE',
        purchase_units: [
          {
            amount: {
              currency_code: data.currency,
              value: data.amount.toFixed(2)
            },
            reference_id: payment.id,
            custom_id: `${data.tenantId}|${data.orderId || ''}|${data.subscriptionId || ''}`
          }
        ],
        application_context: {
          return_url: data.returnUrl,
          cancel_url: data.cancelUrl
        }
      });
      
      // Update payment with external ID
      await paymentModel.updatePaymentExternalDetails(
        payment.id,
        paypalOrder.id,
        paypalOrder.status,
        data.tenantId
      );
      
      // Find the approval URL
      const approvalLink = paypalOrder.links.find(link => link.rel === 'approve');
      
      if (!approvalLink) {
        throw new Error('No approval URL found in PayPal response');
      }
      
      // Return response with redirect URL
      return {
        payment: {
          ...payment,
          externalId: paypalOrder.id,
          externalStatus: paypalOrder.status
        },
        redirectUrl: approvalLink.href,
        requiresAction: true
      };
    } catch (error) {
      // Update payment status to failed
      await this.updatePaymentStatus(
        payment.id,
        PaymentStatus.FAILED,
        data.tenantId,
        error.message
      );
      
      logger.error('Error processing PayPal payment', { error, paymentId: payment.id });
      throw error;
    }
  }
  
  /**
   * Confirm a payment after user action
   * @param id Payment ID
   * @param confirmationData Confirmation data (depends on provider)
   * @param tenantId Tenant ID
   * @returns Updated payment
   */
  async confirmPayment(
    id: string, 
    confirmationData: any, 
    tenantId: string
  ): Promise<Payment> {
    try {
      logger.info('Confirming payment', { id, tenantId });
      
      // Get the payment
      const payment = await paymentModel.findById(id, tenantId);
      
      if (!payment) {
        throw new Error(`Payment with ID ${id} not found`);
      }
      
      // Confirm with the appropriate provider
      if (payment.provider === PaymentProvider.STRIPE) {
        return await this.confirmStripePayment(payment, confirmationData, tenantId);
      } else if (payment.provider === PaymentProvider.PAYPAL) {
        return await this.confirmPayPalPayment(payment, confirmationData, tenantId);
      } else {
        throw new Error(`Unsupported payment provider: ${payment.provider}`);
      }
    } catch (error) {
      logger.error('Error confirming payment', { error, id, tenantId });
      throw error;
    }
  }
  
  /**
   * Confirm a Stripe payment
   * @param payment Payment entity
   * @param confirmationData Confirmation data
   * @param tenantId Tenant ID
   * @returns Updated payment
   */
  private async confirmStripePayment(
    payment: Payment, 
    confirmationData: { paymentIntentId: string }, 
    tenantId: string
  ): Promise<Payment> {
    try {
      // Retrieve the payment intent
      const paymentIntent = await stripe.paymentIntents.retrieve(
        confirmationData.paymentIntentId
      );
      
      // Update payment with latest status
      await paymentModel.updatePaymentExternalDetails(
        payment.id,
        paymentIntent.id,
        paymentIntent.status,
        tenantId
      );
      
      // Update payment status based on payment intent status
      if (paymentIntent.status === 'succeeded') {
        return await this.updatePaymentStatus(
          payment.id,
          PaymentStatus.COMPLETED,
          tenantId
        );
      } else if (paymentIntent.status === 'requires_payment_method' || paymentIntent.status === 'requires_confirmation') {
        return await this.updatePaymentStatus(
          payment.id,
          PaymentStatus.PENDING,
          tenantId
        );
      } else if (paymentIntent.status === 'canceled') {
        return await this.updatePaymentStatus(
          payment.id,
          PaymentStatus.CANCELLED,
          tenantId
        );
      } else {
        return await this.updatePaymentStatus(
          payment.id,
          PaymentStatus.PROCESSING,
          tenantId
        );
      }
    } catch (error) {
      // Update payment status to failed
      await this.updatePaymentStatus(
        payment.id,
        PaymentStatus.FAILED,
        tenantId,
        error.message
      );
      
      logger.error('Error confirming Stripe payment', { error, paymentId: payment.id });
      throw error;
    }
  }
  
  /**
   * Confirm a PayPal payment
   * @param payment Payment entity
   * @param confirmationData Confirmation data
   * @param tenantId Tenant ID
   * @returns Updated payment
   */
  private async confirmPayPalPayment(
    payment: Payment, 
    confirmationData: { orderId: string }, 
    tenantId: string
  ): Promise<Payment> {
    try {
      // Capture the PayPal order
      const captureResult = await paypal.orders.capture(confirmationData.orderId);
      
      // Update payment with latest status
      await paymentModel.updatePaymentExternalDetails(
        payment.id,
        captureResult.id,
        captureResult.status,
        tenantId
      );
      
      // Update payment status based on capture result
      if (captureResult.status === 'COMPLETED') {
        // Store capture ID in metadata for potential refunds
        const captureId = captureResult.purchase_units[0].payments.captures[0].id;
        const metadata = payment.metadata || {};
        metadata.captureId = captureId;
        
        await paymentModel.updatePayment(
          payment.id,
          { metadata },
          tenantId
        );
        
        return await this.updatePaymentStatus(
          payment.id,
          PaymentStatus.COMPLETED,
          tenantId
        );
      } else {
        return await this.updatePaymentStatus(
          payment.id,
          PaymentStatus.PROCESSING,
          tenantId
        );
      }
    } catch (error) {
      // Update payment status to failed
      await this.updatePaymentStatus(
        payment.id,
        PaymentStatus.FAILED,
        tenantId,
        error.message
      );
      
      logger.error('Error confirming PayPal payment', { error, paymentId: payment.id });
      throw error;
    }
  }
  
  /**
   * Cancel a payment
   * @param id Payment ID
   * @param tenantId Tenant ID
   * @returns Updated payment
   */
  async cancelPayment(id: string, tenantId: string): Promise<Payment> {
    try {
      logger.info('Cancelling payment', { id, tenantId });
      
      // Get the payment
      const payment = await paymentModel.findById(id, tenantId);
      
      if (!payment) {
        throw new Error(`Payment with ID ${id} not found`);
      }
      
      // Only allow cancelling pending or processing payments
      if (
        payment.status !== PaymentStatus.PENDING && 
        payment.status !== PaymentStatus.PROCESSING
      ) {
        throw new Error(`Cannot cancel payment with status ${payment.status}`);
      }
      
      // Cancel with the appropriate provider
      if (payment.provider === PaymentProvider.STRIPE && payment.externalId) {
        await stripe.paymentIntents.cancel(payment.externalId);
      } else if (payment.provider === PaymentProvider.PAYPAL) {
        // PayPal doesn't have a direct cancel API for orders
        // The order will expire automatically if not captured
      }
      
      // Update payment status
      return await this.updatePaymentStatus(
        payment.id,
        PaymentStatus.CANCELLED,
        tenantId
      );
    } catch (error) {
      logger.error('Error cancelling payment', { error, id, tenantId });
      throw error;
    }
  }
  
  /**
   * Refund a payment
   * @param data Refund request data
   * @param tenantId Tenant ID
   * @returns Updated payment
   */
  async refundPayment(data: RefundPaymentRequest, tenantId: string): Promise<Payment> {
    try {
      logger.info('Refunding payment', { paymentId: data.paymentId, tenantId });
      
      // Get the payment
      const payment = await paymentModel.findById(data.paymentId, tenantId);
      
      if (!payment) {
        throw new Error(`Payment with ID ${data.paymentId} not found`);
      }
      
      // Only allow refunding completed payments
      if (payment.status !== PaymentStatus.COMPLETED) {
        throw new Error(`Cannot refund payment with status ${payment.status}`);
      }
      
      // Determine refund amount
      const refundAmount = data.amount || payment.amount;
      
      // Process refund with the appropriate provider
      if (payment.provider === PaymentProvider.STRIPE && payment.externalId) {
        await stripe.refunds.create({
          payment_intent: payment.externalId,
          amount: Math.round(refundAmount * 100), // Stripe uses cents
          reason: data.reason || 'requested_by_customer'
        });
      } else if (payment.provider === PaymentProvider.PAYPAL) {
        // Get capture ID from metadata
        const captureId = payment.metadata?.captureId;
        
        if (!captureId) {
          throw new Error('No capture ID found for PayPal payment');
        }
        
        await paypal.refunds.create(captureId, {
          amount: {
            value: refundAmount.toFixed(2),
            currency_code: payment.currency
          },
          note_to_payer: data.reason || 'Refund requested'
        });
      } else {
        throw new Error(`Unsupported payment provider: ${payment.provider}`);
      }
      
      // Update payment status and refunded amount
      const isFullRefund = refundAmount >= payment.amount;
      const newStatus = isFullRefund ? PaymentStatus.REFUNDED : PaymentStatus.PARTIALLY_REFUNDED;
      
      return await paymentModel.updatePayment(
        payment.id,
        {
          status: newStatus,
          refundedAmount: refundAmount
        },
        tenantId
      );
    } catch (error) {
      logger.error('Error refunding payment', { error, paymentId: data.paymentId, tenantId });
      throw error;
    }
  }
  
  /**
   * Create a payment method
   * @param data Payment method creation data
   * @returns Created payment method
   */
  async createPaymentMethod(data: CreatePaymentMethodRequest): Promise<PaymentMethod> {
    try {
      logger.info('Creating payment method', { 
        tenantId: data.tenantId,
        provider: data.provider,
        type: data.type
      });
      
      // Check if tenant has access to payment processing feature
      const hasAccess = await subscriptionService.validateFeatureAccess(
        data.tenantId,
        'orders'
      );
      
      if (!hasAccess) {
        throw new Error('Subscription does not include payment processing feature');
      }
      
      // Process with the appropriate provider
      if (data.provider === PaymentProvider.STRIPE) {
        return await this.createStripePaymentMethod(data);
      } else if (data.provider === PaymentProvider.PAYPAL) {
        return await this.createPayPalPaymentMethod(data);
      } else {
        throw new Error(`Unsupported payment provider: ${data.provider}`);
      }
    } catch (error) {
      logger.error('Error creating payment method', { error, data });
      throw error;
    }
  }
  
  /**
   * Create a Stripe payment method
   * @param data Payment method creation data
   * @returns Created payment method
   */
  private async createStripePaymentMethod(data: CreatePaymentMethodRequest): Promise<PaymentMethod> {
    try {
      // Create payment method with Stripe
      const stripePaymentMethod = await stripe.paymentMethods.create({
        type: data.type === PaymentMethodType.CREDIT_CARD ? 'card' : 'bank_account',
        card: { token: data.token } // In a real implementation, this would use proper card details
      });
      
      // If customer ID is provided, attach the payment method to the customer
      if (data.customerId) {
        // In a real implementation, we would store Stripe customer IDs
        // For this example, we'll create a new customer
        const customer = await stripe.customers.create({
          email: data.billingDetails?.email || 'customer@example.com',
          name: data.billingDetails?.name || 'Customer'
        });
        
        await stripe.paymentMethods.attach(stripePaymentMethod.id, {
          customer: customer.id
        });
      }
      
      // Create payment method in database
      return await paymentModel.createPaymentMethod(
        {
          customerId: data.customerId,
          provider: data.provider,
          type: data.type,
          isDefault: data.isDefault,
          lastFour: stripePaymentMethod.card?.last4,
          expiryMonth: stripePaymentMethod.card?.exp_month,
          expiryYear: stripePaymentMethod.card?.exp_year,
          cardBrand: stripePaymentMethod.card?.brand,
          billingDetails: data.billingDetails,
          metadata: data.metadata
        },
        stripePaymentMethod.id,
        data.tenantId
      );
    } catch (error) {
      logger.error('Error creating Stripe payment method', { error, data });
      throw error;
    }
  }
  
  /**
   * Create a PayPal payment method
   * @param data Payment method creation data
   * @returns Created payment method
   */
  private async createPayPalPaymentMethod(data: CreatePaymentMethodRequest): Promise<PaymentMethod> {
    try {
      // PayPal doesn't have a direct equivalent to payment methods
      // We'll store the token as the external ID
      if (!data.token) {
        throw new Error('Token is required for PayPal payment methods');
      }
      
      // Create payment method in database
      return await paymentModel.createPaymentMethod(
        {
          customerId: data.customerId,
          provider: data.provider,
          type: PaymentMethodType.PAYPAL,
          isDefault: data.isDefault,
          billingDetails: data.billingDetails,
          metadata: data.metadata
        },
        data.token,
        data.tenantId
      );
    } catch (error) {
      logger.error('Error creating PayPal payment method', { error, data });
      throw error;
    }
  }
  
  /**
   * Get payment methods for a tenant
   * @param tenantId Tenant ID
   * @param customerId Optional customer ID to filter by
   * @returns Array of payment methods
   */
  async getPaymentMethods(tenantId: string, customerId?: string): Promise<PaymentMethod[]> {
    try {
      logger.info('Getting payment methods', { tenantId, customerId });
      
      // Check if tenant has access to payment processing feature
      const hasAccess = await subscriptionService.validateFeatureAccess(
        tenantId,
        'orders'
      );
      
      if (!hasAccess) {
        throw new Error('Subscription does not include payment processing feature');
      }
      
      return await paymentModel.getPaymentMethods(tenantId, customerId);
    } catch (error) {
      logger.error('Error getting payment methods', { error, tenantId, customerId });
      throw error;
    }
  }
  
  /**
   * Delete a payment method
   * @param id Payment method ID
   * @param tenantId Tenant ID
   * @returns True if deleted, false if not found
   */
  async deletePaymentMethod(id: string, tenantId: string): Promise<boolean> {
    try {
      logger.info('Deleting payment method', { id, tenantId });
      
      // Check if tenant has access to payment processing feature
      const hasAccess = await subscriptionService.validateFeatureAccess(
        tenantId,
        'orders'
      );
      
      if (!hasAccess) {
        throw new Error('Subscription does not include payment processing feature');
      }
      
      // Get the payment method
      const methods = await paymentModel.getPaymentMethods(tenantId);
      const method = methods.find(m => m.id === id);
      
      if (!method) {
        return false;
      }
      
      // Delete with the appropriate provider
      if (method.provider === PaymentProvider.STRIPE) {
        await stripe.paymentMethods.detach(method.externalId);
      }
      
      // Delete from database
      return await paymentModel.deletePaymentMethod(id, tenantId);
    } catch (error) {
      logger.error('Error deleting payment method', { error, id, tenantId });
      throw error;
    }
  }
  
  /**
   * Set a payment method as default
   * @param id Payment method ID
   * @param tenantId Tenant ID
   * @returns Updated payment method
   */
  async setDefaultPaymentMethod(id: string, tenantId: string): Promise<PaymentMethod> {
    try {
      logger.info('Setting default payment method', { id, tenantId });
      
      // Check if tenant has access to payment processing feature
      const hasAccess = await subscriptionService.validateFeatureAccess(
        tenantId,
        'orders'
      );
      
      if (!hasAccess) {
        throw new Error('Subscription does not include payment processing feature');
      }
      
      return await paymentModel.setDefaultPaymentMethod(id, tenantId);
    } catch (error) {
      logger.error('Error setting default payment method', { error, id, tenantId });
      throw error;
    }
  }
  
  /**
   * Process a webhook event
   * @param data Webhook event data
   * @returns Processed webhook event
   */
  async processWebhook(data: ProcessWebhookRequest): Promise<PaymentWebhookEvent> {
    try {
      logger.info('Processing webhook', { 
        provider: data.provider,
        eventType: data.eventType
      });
      
      // Validate webhook signature if provided
      if (data.provider === PaymentProvider.STRIPE && data.signature) {
        try {
          // In a real implementation, this would validate the signature
          const event = stripe.webhooks.constructEvent(
            JSON.stringify(data.eventData),
            data.signature,
            paymentConfig.providers.stripe!.webhookSecret
          );
          
          // Use the validated event data
          data.eventData = event;
        } catch (error) {
          logger.error('Invalid Stripe webhook signature', { error });
          throw new Error('Invalid webhook signature');
        }
      }
      
      // Record the webhook event
      const webhookEvent = await paymentModel.recordWebhookEvent({
        provider: data.provider,
        eventType: data.eventType,
        eventData: data.eventData
      });
      
      // Process the webhook based on provider and event type
      try {
        if (data.provider === PaymentProvider.STRIPE) {
          await this.processStripeWebhook(data.eventType, data.eventData);
        } else if (data.provider === PaymentProvider.PAYPAL) {
          await this.processPayPalWebhook(data.eventType, data.eventData);
        }
        
        // Mark webhook as processed
        await paymentModel.markWebhookEventProcessed(webhookEvent.id);
      } catch (error) {
        // Mark webhook as processed with error
        await paymentModel.markWebhookEventProcessed(webhookEvent.id, error.message);
        throw error;
      }
      
      return webhookEvent;
    } catch (error) {
      logger.error('Error processing webhook', { error, data });
      throw error;
    }
  }
  
  /**
   * Process a Stripe webhook
   * @param eventType Event type
   * @param eventData Event data
   */
  private async processStripeWebhook(eventType: string, eventData: any): Promise<void> {
    try {
      // Extract payment intent ID and metadata
      const paymentIntentId = eventData.data?.object?.id;
      const metadata = eventData.data?.object?.metadata;
      
      if (!paymentIntentId || !metadata?.paymentId) {
        logger.warn('Missing payment intent ID or payment ID in webhook', { eventType, eventData });
        return;
      }
      
      // Find the payment in our database
      const payment = await paymentModel.findById(metadata.paymentId, metadata.tenantId);
      
      if (!payment) {
        logger.warn('Payment not found for webhook', { paymentId: metadata.paymentId });
        return;
      }
      
      // Update payment based on event type
      switch (eventType) {
        case 'payment_intent.succeeded':
          await this.updatePaymentStatus(
            payment.id,
            PaymentStatus.COMPLETED,
            payment.tenantId
          );
          break;
          
        case 'payment_intent.payment_failed':
          await this.updatePaymentStatus(
            payment.id,
            PaymentStatus.FAILED,
            payment.tenantId,
            eventData.data?.object?.last_payment_error?.message
          );
          
          // Schedule retry if appropriate
          await this.schedulePaymentRetry(payment);
          break;
          
        case 'payment_intent.canceled':
          await this.updatePaymentStatus(
            payment.id,
            PaymentStatus.CANCELLED,
            payment.tenantId
          );
          break;
          
        case 'charge.refunded':
          const isFullRefund = eventData.data?.object?.refunded;
          const refundedAmount = eventData.data?.object?.amount_refunded / 100; // Convert from cents
          
          await paymentModel.updatePayment(
            payment.id,
            {
              status: isFullRefund ? PaymentStatus.REFUNDED : PaymentStatus.PARTIALLY_REFUNDED,
              refundedAmount
            },
            payment.tenantId
          );
          break;
      }
    } catch (error) {
      logger.error('Error processing Stripe webhook', { error, eventType });
      throw error;
    }
  }
  
  /**
   * Process a PayPal webhook
   * @param eventType Event type
   * @param eventData Event data
   */
  private async processPayPalWebhook(eventType: string, eventData: any): Promise<void> {
    try {
      // Extract order ID and custom ID (which contains our payment ID)
      const orderId = eventData.resource?.id;
      const customId = eventData.resource?.purchase_units?.[0]?.custom_id;
      
      if (!orderId || !customId) {
        logger.warn('Missing order ID or custom ID in webhook', { eventType, eventData });
        return;
      }
      
      // Parse custom ID (format: tenantId|orderId|subscriptionId)
      const [tenantId] = customId.split('|');
      
      // Find the payment in our database by external ID
      const payments = await paymentModel.searchPayments({ tenantId });
      const payment = payments.data.find(p => p.externalId === orderId);
      
      if (!payment) {
        logger.warn('Payment not found for webhook', { orderId });
        return;
      }
      
      // Update payment based on event type
      switch (eventType) {
        case 'PAYMENT.CAPTURE.COMPLETED':
          await this.updatePaymentStatus(
            payment.id,
            PaymentStatus.COMPLETED,
            payment.tenantId
          );
          break;
          
        case 'PAYMENT.CAPTURE.DENIED':
        case 'PAYMENT.CAPTURE.DECLINED':
          await this.updatePaymentStatus(
            payment.id,
            PaymentStatus.FAILED,
            payment.tenantId,
            eventData.resource?.status_details?.reason
          );
          
          // Schedule retry if appropriate
          await this.schedulePaymentRetry(payment);
          break;
          
        case 'PAYMENT.CAPTURE.REFUNDED':
          const refundedAmount = parseFloat(eventData.resource?.amount?.value);
          const isFullRefund = refundedAmount >= payment.amount;
          
          await paymentModel.updatePayment(
            payment.id,
            {
              status: isFullRefund ? PaymentStatus.REFUNDED : PaymentStatus.PARTIALLY_REFUNDED,
              refundedAmount
            },
            payment.tenantId
          );
          break;
      }
    } catch (error) {
      logger.error('Error processing PayPal webhook', { error, eventType });
      throw error;
    }
  }
  
  /**
   * Update payment status
   * @param id Payment ID
   * @param status New status
   * @param tenantId Tenant ID
   * @param errorMessage Optional error message
   * @returns Updated payment
   */
  async updatePaymentStatus(
    id: string, 
    status: PaymentStatus, 
    tenantId: string,
    errorMessage?: string
  ): Promise<Payment> {
    try {
      logger.info('Updating payment status', { 
        id, 
        status, 
        tenantId,
        errorMessage
      });
      
      const updateData: UpdatePaymentRequest = { status };
      
      if (errorMessage) {
        updateData.errorMessage = errorMessage;
      }
      
      return await paymentModel.updatePayment(id, updateData, tenantId);
    } catch (error) {
      logger.error('Error updating payment status', { error, id, status, tenantId });
      throw error;
    }
  }
  
  /**
   * Schedule a payment retry
   * @param payment Failed payment
   * @returns Updated payment with retry info
   */
  async schedulePaymentRetry(payment: Payment): Promise<Payment> {
    try {
      // Only retry failed payments
      if (payment.status !== PaymentStatus.FAILED) {
        return payment;
      }
      
      // Check if we've reached the maximum retry attempts
      const retryCount = (payment.retryCount || 0) + 1;
      
      if (retryCount > paymentConfig.maxRetryAttempts) {
        logger.info('Maximum retry attempts reached', { paymentId: payment.id });
        return payment;
      }
      
      // Calculate next retry time
      const retryDelayHours = paymentConfig.paymentRetrySchedule[retryCount - 1] || 24;
      const nextRetryAt = new Date();
      nextRetryAt.setHours(nextRetryAt.getHours() + retryDelayHours);
      
      // Update payment with retry information
      return await paymentModel.updatePaymentRetryInfo(
        payment.id,
        retryCount,
        nextRetryAt,
        payment.tenantId
      );
    } catch (error) {
      logger.error('Error scheduling payment retry', { error, paymentId: payment.id });
      throw error;
    }
  }
  
  /**
   * Process payments that need to be retried
   * @returns Number of payments processed
   */
  async processPaymentRetries(): Promise<number> {
    try {
      logger.info('Processing payment retries');
      
      // Get payments that need to be retried
      const paymentsToRetry = await paymentModel.getPaymentsToRetry();
      
      if (paymentsToRetry.length === 0) {
        return 0;
      }
      
      logger.info(`Found ${paymentsToRetry.length} payments to retry`);
      
      // Process each payment
      let successCount = 0;
      
      for (const payment of paymentsToRetry) {
        try {
          // Update status to processing
          await this.updatePaymentStatus(
            payment.id,
            PaymentStatus.PROCESSING,
            payment.tenantId
          );
          
          // Retry based on provider
          if (payment.provider === PaymentProvider.STRIPE && payment.externalId) {
            // Retry Stripe payment
            const paymentIntent = await stripe.paymentIntents.retrieve(payment.externalId);
            
            if (paymentIntent.status === 'requires_payment_method') {
              // Cannot retry without a new payment method
              await this.updatePaymentStatus(
                payment.id,
                PaymentStatus.FAILED,
                payment.tenantId,
                'Payment method failed and requires a new payment method'
              );
            } else {
              // Try to confirm the payment again
              const result = await stripe.paymentIntents.confirm(payment.externalId);
              
              if (result.status === 'succeeded') {
                await this.updatePaymentStatus(
                  payment.id,
                  PaymentStatus.COMPLETED,
                  payment.tenantId
                );
                successCount++;
              } else {
                await this.updatePaymentStatus(
                  payment.id,
                  PaymentStatus.FAILED,
                  payment.tenantId,
                  `Payment retry failed with status: ${result.status}`
                );
              }
            }
          } else if (payment.provider === PaymentProvider.PAYPAL && payment.externalId) {
            // PayPal doesn't support direct retries
            // We would need to create a new order
            await this.updatePaymentStatus(
              payment.id,
              PaymentStatus.FAILED,
              payment.tenantId,
              'PayPal payments cannot be automatically retried'
            );
          }
        } catch (error) {
          logger.error('Error retrying payment', { error, paymentId: payment.id });
          
          // Update status back to failed and schedule next retry
          await this.updatePaymentStatus(
            payment.id,
            PaymentStatus.FAILED,
            payment.tenantId,
            error.message
          );
          
          await this.schedulePaymentRetry(payment);
        }
      }
      
      return successCount;
    } catch (error) {
      logger.error('Error processing payment retries', { error });
      throw error;
    }
  }
  
  /**
   * Search for payments
   * @param params Search parameters
   * @returns Paginated payment results
   */
  async searchPayments(params: PaymentSearchParams): Promise<PaginatedResponse<Payment>> {
    try {
      logger.info('Searching payments', { params });
      
      // Check if tenant has access to payment processing feature
      const hasAccess = await subscriptionService.validateFeatureAccess(
        params.tenantId,
        'orders'
      );
      
      if (!hasAccess) {
        throw new Error('Subscription does not include payment processing feature');
      }
      
      return await paymentModel.searchPayments(params);
    } catch (error) {
      logger.error('Error searching payments', { error, params });
      throw error;
    }
  }
  
  /**
   * Get payment configuration
   * @returns Payment configuration
   */
  getPaymentConfig(): Partial<PaymentConfig> {
    // Return a sanitized version of the config (without secrets)
    return {
      providers: {
        stripe: paymentConfig.providers.stripe ? {
          publishableKey: paymentConfig.providers.stripe.publishableKey
        } : undefined,
        paypal: paymentConfig.providers.paypal ? {
          clientId: paymentConfig.providers.paypal.clientId,
          environment: paymentConfig.providers.paypal.environment
        } : undefined
      },
      defaultCurrency: paymentConfig.defaultCurrency
    };
  }
}

// Export singleton instance
export default new PaymentService();