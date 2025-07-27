import { Pool } from 'pg';
import { 
  Subscription, 
  CreateSubscriptionRequest, 
  UpdateSubscriptionRequest,
  UsageMetrics
} from '@bakery-crm-erp/shared';
import { BaseModel } from './base.model';
import { createLogger } from '../utils/logger';

const logger = createLogger('SubscriptionModel');

/**
 * Subscription model for managing tenant subscriptions
 */
export class SubscriptionModel extends BaseModel<Subscription> {
  constructor(pool: Pool) {
    super('subscriptions', pool);
  }
  
  /**
   * Find a tenant's active subscription
   * @param tenantId Tenant ID
   * @returns Active subscription or null if not found
   */
  async findByTenantId(tenantId: string): Promise<Subscription | null> {
    try {
      const result = await this.pool.query(
        'SELECT * FROM subscriptions WHERE tenant_id = $1 ORDER BY created_at DESC LIMIT 1',
        [tenantId]
      );
      
      return result.rows.length > 0 ? this.mapRowToEntity(result.rows[0]) : null;
    } catch (error) {
      logger.error('Error finding subscription by tenant ID', { error, tenantId });
      throw error;
    }
  }
  
  /**
   * Create a new subscription
   * @param data Subscription creation data
   * @returns Created subscription
   */
  async createSubscription(data: CreateSubscriptionRequest): Promise<Subscription> {
    try {
      const client = await this.pool.connect();
      
      try {
        await client.query('BEGIN');
        
        // Set tenant context
        await client.query('SET LOCAL app.current_tenant_id TO $1', [data.tenantId]);
        
        // Calculate dates
        const now = new Date();
        const startDate = now;
        const endDate = new Date(now);
        endDate.setFullYear(endDate.getFullYear() + 1); // Default to 1 year
        
        const currentPeriodStart = now;
        const currentPeriodEnd = new Date(now);
        currentPeriodEnd.setMonth(currentPeriodEnd.getMonth() + 1); // Default to 1 month billing period
        
        // Determine if trial
        const status = data.startTrial ? 'trial' : 'active';
        let trialEndsAt = null;
        
        if (data.startTrial) {
          trialEndsAt = new Date(now);
          trialEndsAt.setDate(trialEndsAt.getDate() + 14); // 14-day trial
        }
        
        // Create subscription
        const subscriptionData: Partial<Subscription> = {
          tenantId: data.tenantId,
          planId: data.planId,
          status,
          startDate,
          endDate,
          trialEndsAt,
          currentPeriodStart,
          currentPeriodEnd,
          cancelAtPeriodEnd: false,
          paymentMethod: data.paymentMethod
        };
        
        const result = await client.query(
          `INSERT INTO subscriptions (
            tenant_id, plan_id, status, start_date, end_date, trial_ends_at,
            current_period_start, current_period_end, cancel_at_period_end, payment_method
          ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) RETURNING *`,
          [
            subscriptionData.tenantId,
            subscriptionData.planId,
            subscriptionData.status,
            subscriptionData.startDate,
            subscriptionData.endDate,
            subscriptionData.trialEndsAt,
            subscriptionData.currentPeriodStart,
            subscriptionData.currentPeriodEnd,
            subscriptionData.cancelAtPeriodEnd,
            subscriptionData.paymentMethod
          ]
        );
        
        const subscription = this.mapRowToEntity(result.rows[0]);
        
        // Update tenant with subscription reference
        await client.query(
          'UPDATE tenants SET subscription_id = $1 WHERE id = $2',
          [data.planId, data.tenantId]
        );
        
        // Log subscription event
        await client.query(
          `INSERT INTO subscription_events (
            tenant_id, subscription_id, event_type, new_plan_id, metadata
          ) VALUES ($1, $2, $3, $4, $5)`,
          [
            data.tenantId,
            subscription.id,
            'subscription_created',
            data.planId,
            JSON.stringify({ startTrial: data.startTrial })
          ]
        );
        
        await client.query('COMMIT');
        
        return subscription;
      } catch (error) {
        await client.query('ROLLBACK');
        throw error;
      } finally {
        client.release();
      }
    } catch (error) {
      logger.error('Error creating subscription', { error, data });
      throw error;
    }
  }
  
  /**
   * Update a subscription
   * @param id Subscription ID
   * @param data Updated subscription data
   * @param tenantId Tenant ID for security
   * @returns Updated subscription
   */
  async updateSubscription(
    id: string, 
    data: UpdateSubscriptionRequest, 
    tenantId: string
  ): Promise<Subscription> {
    try {
      const client = await this.pool.connect();
      
      try {
        await client.query('BEGIN');
        
        // Set tenant context
        await client.query('SET LOCAL app.current_tenant_id TO $1', [tenantId]);
        
        // Get current subscription
        const currentResult = await client.query(
          'SELECT * FROM subscriptions WHERE id = $1 AND tenant_id = $2',
          [id, tenantId]
        );
        
        if (currentResult.rows.length === 0) {
          throw new Error(`Subscription with ID ${id} not found for tenant ${tenantId}`);
        }
        
        const currentSubscription = this.mapRowToEntity(currentResult.rows[0]);
        
        // Build update data
        const updateData: Partial<Subscription> = {};
        
        if (data.planId) {
          updateData.planId = data.planId;
        }
        
        if (data.status) {
          updateData.status = data.status;
        }
        
        if (data.cancelAtPeriodEnd !== undefined) {
          updateData.cancelAtPeriodEnd = data.cancelAtPeriodEnd;
        }
        
        if (data.paymentMethod) {
          updateData.paymentMethod = data.paymentMethod;
        }
        
        // Build SQL update
        const updateFields: string[] = [];
        const updateValues: any[] = [];
        let paramIndex = 1;
        
        Object.entries(updateData).forEach(([key, value]) => {
          // Convert camelCase to snake_case
          const snakeKey = key.replace(/[A-Z]/g, letter => `_${letter.toLowerCase()}`);
          updateFields.push(`${snakeKey} = $${paramIndex}`);
          updateValues.push(value);
          paramIndex++;
        });
        
        if (updateFields.length === 0) {
          return currentSubscription; // Nothing to update
        }
        
        // Add tenant_id and subscription_id to values
        updateValues.push(tenantId);
        updateValues.push(id);
        
        const updateResult = await client.query(
          `UPDATE subscriptions 
           SET ${updateFields.join(', ')} 
           WHERE tenant_id = $${paramIndex} AND id = $${paramIndex + 1}
           RETURNING *`,
          updateValues
        );
        
        const updatedSubscription = this.mapRowToEntity(updateResult.rows[0]);
        
        // If plan changed, update tenant reference and log event
        if (data.planId && data.planId !== currentSubscription.planId) {
          await client.query(
            'UPDATE tenants SET subscription_id = $1 WHERE id = $2',
            [data.planId, tenantId]
          );
          
          // Log subscription event
          await client.query(
            `INSERT INTO subscription_events (
              tenant_id, subscription_id, event_type, previous_plan_id, new_plan_id
            ) VALUES ($1, $2, $3, $4, $5)`,
            [
              tenantId,
              id,
              'plan_changed',
              currentSubscription.planId,
              data.planId
            ]
          );
        }
        
        // If status changed, log event
        if (data.status && data.status !== currentSubscription.status) {
          await client.query(
            `INSERT INTO subscription_events (
              tenant_id, subscription_id, event_type, metadata
            ) VALUES ($1, $2, $3, $4)`,
            [
              tenantId,
              id,
              `status_changed_to_${data.status}`,
              JSON.stringify({ previousStatus: currentSubscription.status })
            ]
          );
        }
        
        await client.query('COMMIT');
        
        return updatedSubscription;
      } catch (error) {
        await client.query('ROLLBACK');
        throw error;
      } finally {
        client.release();
      }
    } catch (error) {
      logger.error('Error updating subscription', { error, id, data, tenantId });
      throw error;
    }
  }
  
  /**
   * Cancel a subscription at the end of the current period
   * @param id Subscription ID
   * @param tenantId Tenant ID for security
   * @returns Updated subscription
   */
  async cancelSubscription(id: string, tenantId: string): Promise<Subscription> {
    try {
      return await this.updateSubscription(
        id,
        { cancelAtPeriodEnd: true },
        tenantId
      );
    } catch (error) {
      logger.error('Error canceling subscription', { error, id, tenantId });
      throw error;
    }
  }
  
  /**
   * Get usage metrics for a tenant
   * @param tenantId Tenant ID
   * @returns Usage metrics
   */
  async getUsageMetrics(tenantId: string): Promise<UsageMetrics> {
    try {
      const client = await this.pool.connect();
      
      try {
        // Set tenant context
        await client.query('SET LOCAL app.current_tenant_id TO $1', [tenantId]);
        
        // Get subscription and plan
        const subscriptionResult = await client.query(
          `SELECT s.*, p.limits
           FROM subscriptions s
           JOIN subscription_plans p ON s.plan_id = p.id
           WHERE s.tenant_id = $1
           ORDER BY s.created_at DESC
           LIMIT 1`,
          [tenantId]
        );
        
        if (subscriptionResult.rows.length === 0) {
          throw new Error(`No active subscription found for tenant ${tenantId}`);
        }
        
        const subscription = subscriptionResult.rows[0];
        const limits = subscription.limits;
        
        // Get usage metrics
        const metricsResult = await client.query(
          'SELECT resource, current_usage FROM usage_metrics WHERE tenant_id = $1',
          [tenantId]
        );
        
        const metrics: Record<string, { current: number; limit: number; percentage: number }> = {};
        
        // Initialize metrics with limits from plan
        for (const limit of limits) {
          metrics[limit.resource] = {
            current: 0,
            limit: limit.limit,
            percentage: 0
          };
        }
        
        // Update with actual usage
        for (const row of metricsResult.rows) {
          const resource = row.resource;
          const currentUsage = row.current_usage;
          
          if (metrics[resource]) {
            metrics[resource].current = currentUsage;
            metrics[resource].percentage = (currentUsage / metrics[resource].limit) * 100;
          } else {
            // Resource not in plan limits, but we still track usage
            metrics[resource] = {
              current: currentUsage,
              limit: -1, // No limit defined
              percentage: 0
            };
          }
        }
        
        return {
          tenantId,
          period: {
            start: subscription.current_period_start,
            end: subscription.current_period_end
          },
          metrics
        };
      } finally {
        client.release();
      }
    } catch (error) {
      logger.error('Error getting usage metrics', { error, tenantId });
      throw error;
    }
  }
  
  /**
   * Update usage metric for a resource
   * @param tenantId Tenant ID
   * @param resource Resource name
   * @param usage Current usage count
   * @returns True if successful
   */
  async updateUsageMetric(tenantId: string, resource: string, usage: number): Promise<boolean> {
    try {
      const client = await this.pool.connect();
      
      try {
        // Set tenant context
        await client.query('SET LOCAL app.current_tenant_id TO $1', [tenantId]);
        
        // Upsert usage metric
        await client.query(
          `INSERT INTO usage_metrics (tenant_id, resource, current_usage)
           VALUES ($1, $2, $3)
           ON CONFLICT (tenant_id, resource)
           DO UPDATE SET current_usage = $3, last_updated = NOW()`,
          [tenantId, resource, usage]
        );
        
        return true;
      } finally {
        client.release();
      }
    } catch (error) {
      logger.error('Error updating usage metric', { error, tenantId, resource, usage });
      throw error;
    }
  }
  
  /**
   * Increment usage metric for a resource
   * @param tenantId Tenant ID
   * @param resource Resource name
   * @param increment Amount to increment (default: 1)
   * @returns New usage count
   */
  async incrementUsageMetric(tenantId: string, resource: string, increment = 1): Promise<number> {
    try {
      const client = await this.pool.connect();
      
      try {
        // Set tenant context
        await client.query('SET LOCAL app.current_tenant_id TO $1', [tenantId]);
        
        // Upsert and increment usage metric
        const result = await client.query(
          `INSERT INTO usage_metrics (tenant_id, resource, current_usage)
           VALUES ($1, $2, $3)
           ON CONFLICT (tenant_id, resource)
           DO UPDATE SET current_usage = usage_metrics.current_usage + $3, last_updated = NOW()
           RETURNING current_usage`,
          [tenantId, resource, increment]
        );
        
        return result.rows[0].current_usage;
      } finally {
        client.release();
      }
    } catch (error) {
      logger.error('Error incrementing usage metric', { error, tenantId, resource, increment });
      throw error;
    }
  }
  
  /**
   * Map a database row to a Subscription entity
   * @param row Database row
   * @returns Subscription entity
   */
  protected mapRowToEntity(row: any): Subscription {
    return {
      id: row.id,
      tenantId: row.tenant_id,
      planId: row.plan_id,
      status: row.status,
      startDate: row.start_date,
      endDate: row.end_date,
      trialEndsAt: row.trial_ends_at,
      currentPeriodStart: row.current_period_start,
      currentPeriodEnd: row.current_period_end,
      cancelAtPeriodEnd: row.cancel_at_period_end,
      paymentMethod: row.payment_method,
      lastPaymentDate: row.last_payment_date,
      nextPaymentDate: row.next_payment_date,
      createdAt: row.created_at,
      updatedAt: row.updated_at
    };
  }
}