import { Pool } from 'pg';
import { SubscriptionPlan } from '@bakery-crm-erp/shared';
import { BaseModel } from './base.model';
import { createLogger } from '../utils/logger';

const logger = createLogger('SubscriptionPlanModel');

/**
 * Subscription plan model for managing available subscription tiers
 */
export class SubscriptionPlanModel extends BaseModel<SubscriptionPlan> {
  constructor(pool: Pool) {
    super('subscription_plans', pool);
  }
  
  /**
   * Find all active subscription plans
   * @returns Array of active subscription plans
   */
  async findActivePlans(): Promise<SubscriptionPlan[]> {
    try {
      const result = await this.pool.query(
        'SELECT * FROM subscription_plans WHERE is_active = true ORDER BY price ASC'
      );
      
      return result.rows.map(row => this.mapRowToEntity(row));
    } catch (error) {
      logger.error('Error finding active subscription plans', { error });
      throw error;
    }
  }
  
  /**
   * Find a subscription plan by ID
   * @param id Plan ID
   * @returns Subscription plan or null if not found
   */
  async findPlanById(id: string): Promise<SubscriptionPlan | null> {
    try {
      const result = await this.pool.query(
        'SELECT * FROM subscription_plans WHERE id = $1',
        [id]
      );
      
      return result.rows.length > 0 ? this.mapRowToEntity(result.rows[0]) : null;
    } catch (error) {
      logger.error('Error finding subscription plan by ID', { error, id });
      throw error;
    }
  }
  
  /**
   * Create a new subscription plan
   * @param plan Subscription plan data
   * @returns Created subscription plan
   */
  async createPlan(plan: Partial<SubscriptionPlan>): Promise<SubscriptionPlan> {
    try {
      return await this.create(plan);
    } catch (error) {
      logger.error('Error creating subscription plan', { error, plan });
      throw error;
    }
  }
  
  /**
   * Update a subscription plan
   * @param id Plan ID
   * @param data Updated plan data
   * @returns Updated subscription plan
   */
  async updatePlan(id: string, data: Partial<SubscriptionPlan>): Promise<SubscriptionPlan> {
    try {
      return await this.update(id, data);
    } catch (error) {
      logger.error('Error updating subscription plan', { error, id, data });
      throw error;
    }
  }
  
  /**
   * Map a database row to a SubscriptionPlan entity
   * @param row Database row
   * @returns SubscriptionPlan entity
   */
  protected mapRowToEntity(row: any): SubscriptionPlan {
    return {
      id: row.id,
      name: row.name,
      tier: row.tier,
      description: row.description,
      features: row.features,
      limits: row.limits,
      price: parseFloat(row.price),
      billingCycle: row.billing_cycle,
      isActive: row.is_active,
      createdAt: row.created_at,
      updatedAt: row.updated_at
    };
  }
}