import { Pool } from 'pg';
import { 
  SubscriptionPlan, 
  Subscription, 
  CreateSubscriptionRequest,
  UpdateSubscriptionRequest,
  UsageMetrics,
  QuotaCheckResult,
  SubscriptionFeature
} from '@bakery-crm-erp/shared';
import { SubscriptionPlanModel } from '../models/subscription-plan.model';
import { SubscriptionModel } from '../models/subscription.model';
import { TenantModel } from '../models/tenant.model';
import { createLogger } from '../utils/logger';

const logger = createLogger('SubscriptionService');

/**
 * Service for managing subscriptions and feature access
 */
export class SubscriptionService {
  private subscriptionPlanModel: SubscriptionPlanModel;
  private subscriptionModel: SubscriptionModel;
  private tenantModel: TenantModel;
  
  constructor(pool: Pool) {
    this.subscriptionPlanModel = new SubscriptionPlanModel(pool);
    this.subscriptionModel = new SubscriptionModel(pool);
    this.tenantModel = new TenantModel(pool);
  }
  
  /**
   * Get all available subscription plans
   * @returns Array of subscription plans
   */
  async getAvailablePlans(): Promise<SubscriptionPlan[]> {
    try {
      return await this.subscriptionPlanModel.findActivePlans();
    } catch (error) {
      logger.error('Error getting available plans', { error });
      throw error;
    }
  }
  
  /**
   * Get a subscription plan by ID
   * @param planId Plan ID
   * @returns Subscription plan
   */
  async getPlanById(planId: string): Promise<SubscriptionPlan> {
    try {
      const plan = await this.subscriptionPlanModel.findPlanById(planId);
      
      if (!plan) {
        throw new Error(`Subscription plan with ID ${planId} not found`);
      }
      
      return plan;
    } catch (error) {
      logger.error('Error getting plan by ID', { error, planId });
      throw error;
    }
  }
  
  /**
   * Get a tenant's current subscription
   * @param tenantId Tenant ID
   * @returns Subscription with plan details
   */
  async getTenantSubscription(tenantId: string): Promise<{ subscription: Subscription; plan: SubscriptionPlan }> {
    try {
      const subscription = await this.subscriptionModel.findByTenantId(tenantId);
      
      if (!subscription) {
        throw new Error(`No subscription found for tenant ${tenantId}`);
      }
      
      const plan = await this.getPlanById(subscription.planId);
      
      return { subscription, plan };
    } catch (error) {
      logger.error('Error getting tenant subscription', { error, tenantId });
      throw error;
    }
  }
  
  /**
   * Create a new subscription for a tenant
   * @param data Subscription creation data
   * @returns Created subscription with plan details
   */
  async createSubscription(data: CreateSubscriptionRequest): Promise<{ subscription: Subscription; plan: SubscriptionPlan }> {
    try {
      // Verify plan exists
      const plan = await this.getPlanById(data.planId);
      
      // Create subscription
      const subscription = await this.subscriptionModel.createSubscription(data);
      
      // Update tenant settings with features from plan
      await this.updateTenantFeatures(data.tenantId, plan.features);
      
      return { subscription, plan };
    } catch (error) {
      logger.error('Error creating subscription', { error, data });
      throw error;
    }
  }
  
  /**
   * Update a tenant's subscription
   * @param subscriptionId Subscription ID
   * @param data Update data
   * @param tenantId Tenant ID for security
   * @returns Updated subscription with plan details
   */
  async updateSubscription(
    subscriptionId: string,
    data: UpdateSubscriptionRequest,
    tenantId: string
  ): Promise<{ subscription: Subscription; plan: SubscriptionPlan }> {
    try {
      // If plan is changing, verify new plan exists
      if (data.planId) {
        await this.getPlanById(data.planId);
      }
      
      // Update subscription
      const subscription = await this.subscriptionModel.updateSubscription(
        subscriptionId,
        data,
        tenantId
      );
      
      // If plan changed, update tenant features
      if (data.planId) {
        const plan = await this.getPlanById(data.planId);
        await this.updateTenantFeatures(tenantId, plan.features);
      }
      
      // Get updated plan
      const plan = await this.getPlanById(subscription.planId);
      
      return { subscription, plan };
    } catch (error) {
      logger.error('Error updating subscription', { error, subscriptionId, data, tenantId });
      throw error;
    }
  }
  
  /**
   * Cancel a tenant's subscription at the end of the current period
   * @param subscriptionId Subscription ID
   * @param tenantId Tenant ID for security
   * @returns Updated subscription with plan details
   */
  async cancelSubscription(subscriptionId: string, tenantId: string): Promise<{ subscription: Subscription; plan: SubscriptionPlan }> {
    try {
      const subscription = await this.subscriptionModel.cancelSubscription(subscriptionId, tenantId);
      const plan = await this.getPlanById(subscription.planId);
      
      return { subscription, plan };
    } catch (error) {
      logger.error('Error canceling subscription', { error, subscriptionId, tenantId });
      throw error;
    }
  }
  
  /**
   * Check if a tenant has access to a specific feature
   * @param tenantId Tenant ID
   * @param feature Feature to check
   * @returns True if tenant has access to the feature
   */
  async validateFeatureAccess(tenantId: string, feature: SubscriptionFeature): Promise<boolean> {
    try {
      const { plan } = await this.getTenantSubscription(tenantId);
      return plan.features.includes(feature);
    } catch (error) {
      logger.error('Error validating feature access', { error, tenantId, feature });
      return false; // Default to no access on error
    }
  }
  
  /**
   * Check if a tenant has sufficient quota for a resource
   * @param tenantId Tenant ID
   * @param resource Resource to check
   * @param requiredAmount Amount needed (default: 1)
   * @returns Quota check result
   */
  async checkQuota(tenantId: string, resource: string, requiredAmount = 1): Promise<QuotaCheckResult> {
    try {
      // Get tenant's subscription and plan
      const { plan } = await this.getTenantSubscription(tenantId);
      
      // Find resource limit in plan
      const resourceLimit = plan.limits.find(limit => limit.resource === resource);
      
      if (!resourceLimit) {
        // No limit defined for this resource
        return {
          allowed: true,
          resource,
          currentUsage: 0,
          limit: -1,
          percentage: 0
        };
      }
      
      // Get current usage
      const usageMetrics = await this.subscriptionModel.getUsageMetrics(tenantId);
      const resourceMetric = usageMetrics.metrics[resource];
      
      if (!resourceMetric) {
        // No usage recorded yet
        return {
          allowed: true,
          resource,
          currentUsage: 0,
          limit: resourceLimit.limit,
          percentage: 0
        };
      }
      
      // Check if adding requiredAmount would exceed limit
      const wouldExceedLimit = resourceMetric.current + requiredAmount > resourceLimit.limit;
      
      return {
        allowed: !wouldExceedLimit,
        resource,
        currentUsage: resourceMetric.current,
        limit: resourceLimit.limit,
        percentage: resourceMetric.percentage
      };
    } catch (error) {
      logger.error('Error checking quota', { error, tenantId, resource, requiredAmount });
      
      // Default to allowed on error, but log the issue
      return {
        allowed: true,
        resource,
        currentUsage: 0,
        limit: 0,
        percentage: 0
      };
    }
  }
  
  /**
   * Track resource usage for a tenant
   * @param tenantId Tenant ID
   * @param resource Resource name
   * @param amount Amount to increment (default: 1)
   * @returns Updated usage count
   */
  async trackResourceUsage(tenantId: string, resource: string, amount = 1): Promise<number> {
    try {
      return await this.subscriptionModel.incrementUsageMetric(tenantId, resource, amount);
    } catch (error) {
      logger.error('Error tracking resource usage', { error, tenantId, resource, amount });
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
      return await this.subscriptionModel.getUsageMetrics(tenantId);
    } catch (error) {
      logger.error('Error getting usage metrics', { error, tenantId });
      throw error;
    }
  }
  
  /**
   * Update tenant settings with features from subscription plan
   * @param tenantId Tenant ID
   * @param features Features from subscription plan
   * @returns True if successful
   */
  private async updateTenantFeatures(tenantId: string, features: SubscriptionFeature[]): Promise<boolean> {
    try {
      // Get current tenant
      const tenant = await this.tenantModel.findById(tenantId);
      
      if (!tenant) {
        throw new Error(`Tenant with ID ${tenantId} not found`);
      }
      
      // Create feature map
      const featureMap: Record<string, boolean> = {};
      
      // Set all features to false by default
      const allFeatures: SubscriptionFeature[] = [
        'crm', 'inventory', 'recipes', 'orders', 'financials', 
        'production', 'ai', 'advanced_reporting', 'multi_location'
      ];
      
      allFeatures.forEach(feature => {
        featureMap[feature] = features.includes(feature);
      });
      
      // Update tenant settings
      const updatedSettings = {
        ...tenant.settings,
        features: featureMap
      };
      
      await this.tenantModel.updateTenant(tenantId, { settings: updatedSettings });
      
      return true;
    } catch (error) {
      logger.error('Error updating tenant features', { error, tenantId, features });
      throw error;
    }
  }
}