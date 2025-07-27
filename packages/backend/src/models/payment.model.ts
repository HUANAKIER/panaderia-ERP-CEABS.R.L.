import { Pool } from 'pg';
import { 
  Payment, 
  PaymentMethod,
  PaymentWebhookEvent,
  CreatePaymentRequest,
  UpdatePaymentRequest,
  PaymentSearchParams,
  PaymentStatus,
  PaymentProvider,
  PaymentMethodType,
  PaginatedResponse
} from '@bakery-crm-erp/shared';
import { BaseModel } from './base.model';
import { createLogger } from '../utils/logger';

const logger = createLogger('PaymentModel');

/**
 * Payment model for payment processing functionality
 */
export class PaymentModel extends BaseModel<Payment> {
  constructor(pool: Pool) {
    super('payments', pool);
  }
  
  /**
   * Create a new payment
   * @param data Payment creation data
   * @returns Created payment
   */
  async createPayment(data: CreatePaymentRequest): Promise<Payment> {
    try {
      return await this.transaction(async (client) => {
        // Insert payment
        const paymentResult = await client.query(
          `INSERT INTO payments (
            tenant_id, order_id, subscription_id, amount, 
            currency, provider, status, payment_method_id,
            payment_method_type, metadata
          ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
          RETURNING *`,
          [
            data.tenantId,
            data.orderId || null,
            data.subscriptionId || null,
            data.amount,
            data.currency,
            data.provider,
            PaymentStatus.PENDING,
            data.paymentMethodId || null,
            null, // Will be updated when payment method is processed
            data.metadata ? JSON.stringify(data.metadata) : null
          ]
        );
        
        // If payment method ID is provided, get its details
        if (data.paymentMethodId) {
          const methodResult = await client.query(
            'SELECT * FROM payment_methods WHERE id = $1',
            [data.paymentMethodId]
          );
          
          if (methodResult.rows.length > 0) {
            // Update payment with payment method type
            await client.query(
              'UPDATE payments SET payment_method_type = $1 WHERE id = $2',
              [methodResult.rows[0].type, paymentResult.rows[0].id]
            );
            
            paymentResult.rows[0].payment_method_type = methodResult.rows[0].type;
          }
        }
        
        return this.mapRowToEntity(paymentResult.rows[0]);
      }, data.tenantId);
    } catch (error) {
      logger.error('Error creating payment', { error, data });
      throw error;
    }
  }
  
  /**
   * Update a payment
   * @param id Payment ID
   * @param data Update data
   * @param tenantId Tenant ID
   * @returns Updated payment
   */
  async updatePayment(id: string, data: UpdatePaymentRequest, tenantId: string): Promise<Payment> {
    try {
      return await this.transaction(async (client) => {
        // Build update query
        const updateFields: string[] = [];
        const updateValues: any[] = [];
        let paramIndex = 1;
        
        if (data.status !== undefined) {
          updateFields.push(`status = $${paramIndex}`);
          updateValues.push(data.status);
          paramIndex++;
        }
        
        if (data.metadata !== undefined) {
          updateFields.push(`metadata = $${paramIndex}`);
          updateValues.push(JSON.stringify(data.metadata));
          paramIndex++;
        }
        
        if (data.errorMessage !== undefined) {
          updateFields.push(`error_message = $${paramIndex}`);
          updateValues.push(data.errorMessage);
          paramIndex++;
        }
        
        if (data.refundedAmount !== undefined) {
          updateFields.push(`refunded_amount = $${paramIndex}`);
          updateValues.push(data.refundedAmount);
          paramIndex++;
        }
        
        if (data.receiptUrl !== undefined) {
          updateFields.push(`receipt_url = $${paramIndex}`);
          updateValues.push(data.receiptUrl);
          paramIndex++;
        }
        
        if (updateFields.length === 0) {
          // No updates to make, return current payment
          const currentPayment = await this.findById(id, tenantId);
          if (!currentPayment) {
            throw new Error(`Payment with ID ${id} not found`);
          }
          return currentPayment;
        }
        
        // Add ID and tenant ID to values
        updateValues.push(id);
        
        const result = await client.query(
          `UPDATE payments 
           SET ${updateFields.join(', ')} 
           WHERE id = $${paramIndex}
           RETURNING *`,
          updateValues
        );
        
        if (result.rows.length === 0) {
          throw new Error(`Payment with ID ${id} not found`);
        }
        
        return this.mapRowToEntity(result.rows[0]);
      }, tenantId);
    } catch (error) {
      logger.error('Error updating payment', { error, id, data, tenantId });
      throw error;
    }
  }
  
  /**
   * Update payment external details
   * @param id Payment ID
   * @param externalId External payment ID
   * @param externalStatus External payment status
   * @param tenantId Tenant ID
   * @returns Updated payment
   */
  async updatePaymentExternalDetails(
    id: string, 
    externalId: string, 
    externalStatus: string,
    tenantId: string
  ): Promise<Payment> {
    try {
      return await this.transaction(async (client) => {
        const result = await client.query(
          `UPDATE payments 
           SET external_id = $1, external_status = $2 
           WHERE id = $3
           RETURNING *`,
          [externalId, externalStatus, id]
        );
        
        if (result.rows.length === 0) {
          throw new Error(`Payment with ID ${id} not found`);
        }
        
        return this.mapRowToEntity(result.rows[0]);
      }, tenantId);
    } catch (error) {
      logger.error('Error updating payment external details', { 
        error, id, externalId, externalStatus, tenantId 
      });
      throw error;
    }
  }
  
  /**
   * Update payment retry information
   * @param id Payment ID
   * @param retryCount New retry count
   * @param nextRetryAt Next retry timestamp
   * @param tenantId Tenant ID
   * @returns Updated payment
   */
  async updatePaymentRetryInfo(
    id: string,
    retryCount: number,
    nextRetryAt: Date | null,
    tenantId: string
  ): Promise<Payment> {
    try {
      return await this.transaction(async (client) => {
        const result = await client.query(
          `UPDATE payments 
           SET retry_count = $1, next_retry_at = $2 
           WHERE id = $3
           RETURNING *`,
          [retryCount, nextRetryAt, id]
        );
        
        if (result.rows.length === 0) {
          throw new Error(`Payment with ID ${id} not found`);
        }
        
        return this.mapRowToEntity(result.rows[0]);
      }, tenantId);
    } catch (error) {
      logger.error('Error updating payment retry info', { 
        error, id, retryCount, nextRetryAt, tenantId 
      });
      throw error;
    }
  }
  
  /**
   * Get payments that need retry processing
   * @returns Array of payments to retry
   */
  async getPaymentsToRetry(): Promise<Payment[]> {
    try {
      const client = await this.pool.connect();
      
      try {
        const result = await client.query(
          `SELECT * FROM payments 
           WHERE status = $1 
           AND next_retry_at IS NOT NULL 
           AND next_retry_at <= NOW()`,
          [PaymentStatus.FAILED]
        );
        
        return result.rows.map(row => this.mapRowToEntity(row));
      } finally {
        client.release();
      }
    } catch (error) {
      logger.error('Error getting payments to retry', { error });
      throw error;
    }
  }
  
  /**
   * Create a payment method
   * @param data Payment method data
   * @param externalId External payment method ID
   * @param tenantId Tenant ID
   * @returns Created payment method
   */
  async createPaymentMethod(
    data: {
      customerId?: string;
      provider: PaymentProvider;
      type: PaymentMethodType;
      isDefault?: boolean;
      lastFour?: string;
      expiryMonth?: number;
      expiryYear?: number;
      cardBrand?: string;
      billingDetails?: Record<string, any>;
      metadata?: Record<string, any>;
    },
    externalId: string,
    tenantId: string
  ): Promise<PaymentMethod> {
    try {
      return await this.transaction(async (client) => {
        // If this is the default payment method, unset any existing defaults
        if (data.isDefault) {
          await client.query(
            'UPDATE payment_methods SET is_default = FALSE WHERE tenant_id = $1',
            [tenantId]
          );
        }
        
        const result = await client.query(
          `INSERT INTO payment_methods (
            tenant_id, customer_id, provider, type, external_id,
            is_default, last_four, expiry_month, expiry_year,
            card_brand, billing_details, metadata
          ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
          RETURNING *`,
          [
            tenantId,
            data.customerId || null,
            data.provider,
            data.type,
            externalId,
            data.isDefault || false,
            data.lastFour || null,
            data.expiryMonth || null,
            data.expiryYear || null,
            data.cardBrand || null,
            data.billingDetails ? JSON.stringify(data.billingDetails) : null,
            data.metadata ? JSON.stringify(data.metadata) : null
          ]
        );
        
        return {
          id: result.rows[0].id,
          tenantId: result.rows[0].tenant_id,
          customerId: result.rows[0].customer_id,
          provider: result.rows[0].provider,
          type: result.rows[0].type,
          externalId: result.rows[0].external_id,
          isDefault: result.rows[0].is_default,
          lastFour: result.rows[0].last_four,
          expiryMonth: result.rows[0].expiry_month,
          expiryYear: result.rows[0].expiry_year,
          cardBrand: result.rows[0].card_brand,
          billingDetails: result.rows[0].billing_details,
          metadata: result.rows[0].metadata,
          createdAt: result.rows[0].created_at,
          updatedAt: result.rows[0].updated_at
        };
      }, tenantId);
    } catch (error) {
      logger.error('Error creating payment method', { error, tenantId });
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
      const client = await this.pool.connect();
      
      try {
        // Set tenant context
        await client.query('SET LOCAL app.current_tenant_id TO $1', [tenantId]);
        
        let query = 'SELECT * FROM payment_methods WHERE tenant_id = $1';
        const params: any[] = [tenantId];
        
        if (customerId) {
          query += ' AND customer_id = $2';
          params.push(customerId);
        }
        
        query += ' ORDER BY is_default DESC, created_at DESC';
        
        const result = await client.query(query, params);
        
        return result.rows.map(row => ({
          id: row.id,
          tenantId: row.tenant_id,
          customerId: row.customer_id,
          provider: row.provider,
          type: row.type,
          externalId: row.external_id,
          isDefault: row.is_default,
          lastFour: row.last_four,
          expiryMonth: row.expiry_month,
          expiryYear: row.expiry_year,
          cardBrand: row.card_brand,
          billingDetails: row.billing_details,
          metadata: row.metadata,
          createdAt: row.created_at,
          updatedAt: row.updated_at
        }));
      } finally {
        client.release();
      }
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
      const client = await this.pool.connect();
      
      try {
        // Set tenant context
        await client.query('SET LOCAL app.current_tenant_id TO $1', [tenantId]);
        
        const result = await client.query(
          'DELETE FROM payment_methods WHERE id = $1 RETURNING id',
          [id]
        );
        
        return result.rows.length > 0;
      } finally {
        client.release();
      }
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
      return await this.transaction(async (client) => {
        // Unset any existing defaults
        await client.query(
          'UPDATE payment_methods SET is_default = FALSE WHERE tenant_id = $1',
          [tenantId]
        );
        
        // Set the new default
        const result = await client.query(
          'UPDATE payment_methods SET is_default = TRUE WHERE id = $1 RETURNING *',
          [id]
        );
        
        if (result.rows.length === 0) {
          throw new Error(`Payment method with ID ${id} not found`);
        }
        
        return {
          id: result.rows[0].id,
          tenantId: result.rows[0].tenant_id,
          customerId: result.rows[0].customer_id,
          provider: result.rows[0].provider,
          type: result.rows[0].type,
          externalId: result.rows[0].external_id,
          isDefault: result.rows[0].is_default,
          lastFour: result.rows[0].last_four,
          expiryMonth: result.rows[0].expiry_month,
          expiryYear: result.rows[0].expiry_year,
          cardBrand: result.rows[0].card_brand,
          billingDetails: result.rows[0].billing_details,
          metadata: result.rows[0].metadata,
          createdAt: result.rows[0].created_at,
          updatedAt: result.rows[0].updated_at
        };
      }, tenantId);
    } catch (error) {
      logger.error('Error setting default payment method', { error, id, tenantId });
      throw error;
    }
  }
  
  /**
   * Record a webhook event
   * @param data Webhook event data
   * @returns Created webhook event
   */
  async recordWebhookEvent(data: {
    paymentId?: string;
    provider: PaymentProvider;
    eventType: string;
    eventData: Record<string, any>;
  }): Promise<PaymentWebhookEvent> {
    try {
      const client = await this.pool.connect();
      
      try {
        const result = await client.query(
          `INSERT INTO payment_webhook_events (
            payment_id, provider, event_type, event_data
          ) VALUES ($1, $2, $3, $4)
          RETURNING *`,
          [
            data.paymentId || null,
            data.provider,
            data.eventType,
            JSON.stringify(data.eventData)
          ]
        );
        
        return {
          id: result.rows[0].id,
          paymentId: result.rows[0].payment_id,
          provider: result.rows[0].provider,
          eventType: result.rows[0].event_type,
          eventData: result.rows[0].event_data,
          processedAt: result.rows[0].processed_at,
          isProcessed: result.rows[0].is_processed,
          processingError: result.rows[0].processing_error
        };
      } finally {
        client.release();
      }
    } catch (error) {
      logger.error('Error recording webhook event', { error, data });
      throw error;
    }
  }
  
  /**
   * Mark a webhook event as processed
   * @param id Webhook event ID
   * @param error Optional processing error
   * @returns Updated webhook event
   */
  async markWebhookEventProcessed(id: string, error?: string): Promise<PaymentWebhookEvent> {
    try {
      const client = await this.pool.connect();
      
      try {
        const result = await client.query(
          `UPDATE payment_webhook_events 
           SET is_processed = TRUE, processed_at = NOW(), processing_error = $1 
           WHERE id = $2
           RETURNING *`,
          [error || null, id]
        );
        
        if (result.rows.length === 0) {
          throw new Error(`Webhook event with ID ${id} not found`);
        }
        
        return {
          id: result.rows[0].id,
          paymentId: result.rows[0].payment_id,
          provider: result.rows[0].provider,
          eventType: result.rows[0].event_type,
          eventData: result.rows[0].event_data,
          processedAt: result.rows[0].processed_at,
          isProcessed: result.rows[0].is_processed,
          processingError: result.rows[0].processing_error
        };
      } finally {
        client.release();
      }
    } catch (error) {
      logger.error('Error marking webhook event as processed', { error, id });
      throw error;
    }
  }
  
  /**
   * Get unprocessed webhook events
   * @returns Array of unprocessed webhook events
   */
  async getUnprocessedWebhookEvents(): Promise<PaymentWebhookEvent[]> {
    try {
      const client = await this.pool.connect();
      
      try {
        const result = await client.query(
          'SELECT * FROM payment_webhook_events WHERE is_processed = FALSE ORDER BY created_at ASC'
        );
        
        return result.rows.map(row => ({
          id: row.id,
          paymentId: row.payment_id,
          provider: row.provider,
          eventType: row.event_type,
          eventData: row.event_data,
          processedAt: row.processed_at,
          isProcessed: row.is_processed,
          processingError: row.processing_error
        }));
      } finally {
        client.release();
      }
    } catch (error) {
      logger.error('Error getting unprocessed webhook events', { error });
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
      const client = await this.pool.connect();
      
      try {
        // Set tenant context
        await client.query('SET LOCAL app.current_tenant_id TO $1', [params.tenantId]);
        
        // Build query
        let whereConditions: string[] = ['tenant_id = $1'];
        const queryParams: any[] = [params.tenantId];
        let paramIndex = 2;
        
        if (params.orderId) {
          whereConditions.push(`order_id = $${paramIndex}`);
          queryParams.push(params.orderId);
          paramIndex++;
        }
        
        if (params.subscriptionId) {
          whereConditions.push(`subscription_id = $${paramIndex}`);
          queryParams.push(params.subscriptionId);
          paramIndex++;
        }
        
        if (params.status) {
          whereConditions.push(`status = $${paramIndex}`);
          queryParams.push(params.status);
          paramIndex++;
        }
        
        if (params.provider) {
          whereConditions.push(`provider = $${paramIndex}`);
          queryParams.push(params.provider);
          paramIndex++;
        }
        
        if (params.dateRange) {
          whereConditions.push(`created_at BETWEEN $${paramIndex} AND $${paramIndex + 1}`);
          queryParams.push(params.dateRange.start, params.dateRange.end);
          paramIndex += 2;
        }
        
        if (params.minAmount !== undefined) {
          whereConditions.push(`amount >= $${paramIndex}`);
          queryParams.push(params.minAmount);
          paramIndex++;
        }
        
        if (params.maxAmount !== undefined) {
          whereConditions.push(`amount <= $${paramIndex}`);
          queryParams.push(params.maxAmount);
          paramIndex++;
        }
        
        if (params.customerId) {
          whereConditions.push(`payment_method_id IN (
            SELECT id FROM payment_methods WHERE customer_id = $${paramIndex}
          )`);
          queryParams.push(params.customerId);
          paramIndex++;
        }
        
        // Count total results
        const countQuery = `
          SELECT COUNT(*) 
          FROM payments 
          WHERE ${whereConditions.join(' AND ')}
        `;
        
        const countResult = await client.query(countQuery, queryParams);
        const total = parseInt(countResult.rows[0].count, 10);
        
        // Get paginated results
        const page = 1;
        const limit = 20;
        const offset = (page - 1) * limit;
        
        const paymentsQuery = `
          SELECT * 
          FROM payments 
          WHERE ${whereConditions.join(' AND ')}
          ORDER BY created_at DESC
          LIMIT ${limit} OFFSET ${offset}
        `;
        
        const paymentsResult = await client.query(paymentsQuery, queryParams);
        
        const payments = paymentsResult.rows.map(row => this.mapRowToEntity(row));
        
        return {
          data: payments,
          total,
          page,
          limit,
          totalPages: Math.ceil(total / limit)
        };
      } finally {
        client.release();
      }
    } catch (error) {
      logger.error('Error searching payments', { error, params });
      throw error;
    }
  }
  
  /**
   * Map a database row to a Payment entity
   * @param row Database row
   * @returns Payment entity
   */
  protected mapRowToEntity(row: any): Payment {
    return {
      id: row.id,
      tenantId: row.tenant_id,
      orderId: row.order_id,
      subscriptionId: row.subscription_id,
      amount: parseFloat(row.amount),
      currency: row.currency,
      provider: row.provider,
      status: row.status,
      paymentMethodId: row.payment_method_id,
      paymentMethodType: row.payment_method_type,
      externalId: row.external_id,
      externalStatus: row.external_status,
      metadata: row.metadata,
      errorMessage: row.error_message,
      refundedAmount: row.refunded_amount ? parseFloat(row.refunded_amount) : undefined,
      receiptUrl: row.receipt_url,
      retryCount: row.retry_count,
      nextRetryAt: row.next_retry_at,
      createdAt: row.created_at,
      updatedAt: row.updated_at
    };
  }
}