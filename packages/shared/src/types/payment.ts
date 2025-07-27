import { BaseEntity, TenantScoped, PaymentStatus } from './common';

/**
 * Payment provider enum
 */
export enum PaymentProvider {
  STRIPE = 'stripe',
  PAYPAL = 'paypal'
}

/**
 * Payment method type enum
 */
export enum PaymentMethodType {
  CREDIT_CARD = 'credit_card',
  BANK_ACCOUNT = 'bank_account',
  PAYPAL = 'paypal',
  OTHER = 'other'
}

/**
 * Payment entity
 */
export interface Payment extends BaseEntity, TenantScoped {
  orderId?: string;
  subscriptionId?: string;
  amount: number;
  currency: string;
  provider: PaymentProvider;
  status: PaymentStatus;
  paymentMethodId?: string;
  paymentMethodType?: PaymentMethodType;
  externalId?: string;
  externalStatus?: string;
  metadata?: Record<string, any>;
  errorMessage?: string;
  refundedAmount?: number;
  receiptUrl?: string;
  webhookEvents?: PaymentWebhookEvent[];
  retryCount?: number;
  nextRetryAt?: Date;
}

/**
 * Payment method entity
 */
export interface PaymentMethod extends BaseEntity, TenantScoped {
  customerId?: string;
  provider: PaymentProvider;
  type: PaymentMethodType;
  externalId: string;
  isDefault: boolean;
  lastFour?: string;
  expiryMonth?: number;
  expiryYear?: number;
  cardBrand?: string;
  billingDetails?: {
    name?: string;
    email?: string;
    phone?: string;
    address?: {
      line1?: string;
      line2?: string;
      city?: string;
      state?: string;
      postalCode?: string;
      country?: string;
    };
  };
  metadata?: Record<string, any>;
}

/**
 * Payment webhook event
 */
export interface PaymentWebhookEvent {
  id: string;
  paymentId: string;
  provider: PaymentProvider;
  eventType: string;
  eventData: Record<string, any>;
  processedAt: Date;
  isProcessed: boolean;
  processingError?: string;
}

/**
 * Create payment request
 */
export interface CreatePaymentRequest {
  tenantId: string;
  orderId?: string;
  subscriptionId?: string;
  amount: number;
  currency: string;
  provider: PaymentProvider;
  paymentMethodId?: string;
  metadata?: Record<string, any>;
  returnUrl?: string;
  cancelUrl?: string;
}

/**
 * Create payment response
 */
export interface CreatePaymentResponse {
  payment: Payment;
  clientSecret?: string;
  redirectUrl?: string;
  requiresAction: boolean;
}

/**
 * Create payment method request
 */
export interface CreatePaymentMethodRequest {
  tenantId: string;
  customerId?: string;
  provider: PaymentProvider;
  type: PaymentMethodType;
  token?: string;
  isDefault?: boolean;
  billingDetails?: {
    name?: string;
    email?: string;
    phone?: string;
    address?: {
      line1?: string;
      line2?: string;
      city?: string;
      state?: string;
      postalCode?: string;
      country?: string;
    };
  };
  metadata?: Record<string, any>;
}

/**
 * Update payment request
 */
export interface UpdatePaymentRequest {
  status?: PaymentStatus;
  metadata?: Record<string, any>;
  errorMessage?: string;
  refundedAmount?: number;
  receiptUrl?: string;
}

/**
 * Process webhook request
 */
export interface ProcessWebhookRequest {
  provider: PaymentProvider;
  eventType: string;
  eventData: Record<string, any>;
  signature?: string;
  headers?: Record<string, string>;
}

/**
 * Refund payment request
 */
export interface RefundPaymentRequest {
  paymentId: string;
  amount?: number;
  reason?: string;
}

/**
 * Payment search params
 */
export interface PaymentSearchParams {
  tenantId: string;
  orderId?: string;
  subscriptionId?: string;
  status?: PaymentStatus;
  provider?: PaymentProvider;
  dateRange?: {
    start: Date;
    end: Date;
  };
  minAmount?: number;
  maxAmount?: number;
  customerId?: string;
}

/**
 * Payment configuration
 */
export interface PaymentConfig {
  providers: {
    stripe?: {
      secretKey: string;
      publishableKey: string;
      webhookSecret: string;
    };
    paypal?: {
      clientId: string;
      clientSecret: string;
      webhookId: string;
      environment: 'sandbox' | 'production';
    };
  };
  defaultCurrency: string;
  paymentRetrySchedule: number[]; // Array of hours to wait before retry
  maxRetryAttempts: number;
}