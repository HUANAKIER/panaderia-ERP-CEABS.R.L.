import { Pool } from 'pg';
import { SubscriptionService } from '../services/subscription.service';
import { SubscriptionPlanModel } from '../models/subscription-plan.model';
import { SubscriptionModel } from '../models/subscription.model';
import { TenantModel } from '../models/tenant.model';
import { 
  SubscriptionPlan, 
  Subscription, 
  CreateSubscriptionRequest,
  UpdateSubscriptionRequest
} from '@bakery-crm-erp/shared';

// Mock the database models
jest.mock('../models/subscription-plan.model');
jest.mock('../models/subscription.model');
jest.mock('../models/tenant.model');

describe('SubscriptionService', () => {
  let subscriptionService: SubscriptionService;
  let mockPool: Pool;
  
  // Sample data for tests
  const samplePlan: SubscriptionPlan = {
    id: 'plan_basic_001',
    name: 'Basic Plan',
    tier: 'basic',
    description: 'Essential features for growing bakeries',
    features: ['crm', 'recipes', 'orders', 'inventory'],
    limits: [
      { resource: 'customers', limit: 500 },
      { resource: 'recipes', limit: 100 },
      { resource: 'orders_per_month', limit: 500 },
      { resource: 'inventory_items', limit: 200 }
    ],
    price: 29.99,
    billingCycle: 'monthly',
    isActive: true,
    createdAt: new Date(),
    updatedAt: new Date()
  };
  
  const sampleSubscription: Subscription = {
    id: 'sub_001',
    tenantId: 'tenant_001',
    planId: 'plan_basic_001',
    status: 'active',
    startDate: new Date(),
    endDate: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000),
    currentPeriodStart: new Date(),
    currentPeriodEnd: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
    cancelAtPeriodEnd: false,
    createdAt: new Date(),
    updatedAt: new Date()
  };
  
  const sampleTenant = {
    id: 'tenant_001',
    name: 'Test Bakery',
    subdomain: 'test-bakery',
    isActive: true,
    subscriptionId: 'plan_basic_001',
    settings: {
      timezone: 'UTC',
      dateFormat: 'MM/dd/yyyy',
      currencyCode: 'USD',
      language: 'en-US',
      theme: 'light',
      features: {}
    },
    contactEmail: 'test@example.com',
    createdAt: new Date(),
    updatedAt: new Date()
  };
  
  const sampleUsageMetrics = {
    tenantId: 'tenant_001',
    period: {
      start: new Date(),
      end: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000)
    },
    metrics: {
      customers: { current: 50, limit: 500, percentage: 10 },
      recipes: { current: 20, limit: 100, percentage: 20 },
      orders_per_month: { current: 30, limit: 500, percentage: 6 },
      inventory_items: { current: 40, limit: 200, percentage: 20 }
    }
  };
  
  beforeEach(() => {
    mockPool = {} as Pool;
    subscriptionService = new SubscriptionService(mockPool);
    
    // Reset all mocks
    jest.clearAllMocks();
  });
  
  describe('getAvailablePlans', () => {
    it('should return all active subscription plans', async () => {
      // Arrange
      const mockPlans = [samplePlan];
      (SubscriptionPlanModel.prototype.findActivePlans as jest.Mock).mockResolvedValue(mockPlans);
      
      // Act
      const result = await subscriptionService.getAvailablePlans();
      
      // Assert
      expect(result).toEqual(mockPlans);
      expect(SubscriptionPlanModel.prototype.findActivePlans).toHaveBeenCalledTimes(1);
    });
    
    it('should throw an error if finding plans fails', async () => {
      // Arrange
      const mockError = new Error('Database error');
      (SubscriptionPlanModel.prototype.findActivePlans as jest.Mock).mockRejectedValue(mockError);
      
      // Act & Assert
      await expect(subscriptionService.getAvailablePlans()).rejects.toThrow(mockError);
    });
  });
  
  describe('getPlanById', () => {
    it('should return a subscription plan by ID', async () => {
      // Arrange
      (SubscriptionPlanModel.prototype.findPlanById as jest.Mock).mockResolvedValue(samplePlan);
      
      // Act
      const result = await subscriptionService.getPlanById('plan_basic_001');
      
      // Assert
      expect(result).toEqual(samplePlan);
      expect(SubscriptionPlanModel.prototype.findPlanById).toHaveBeenCalledWith('plan_basic_001');
    });
    
    it('should throw an error if plan is not found', async () => {
      // Arrange
      (SubscriptionPlanModel.prototype.findPlanById as jest.Mock).mockResolvedValue(null);
      
      // Act & Assert
      await expect(subscriptionService.getPlanById('non_existent_plan')).rejects.toThrow(
        'Subscription plan with ID non_existent_plan not found'
      );
    });
  });
  
  describe('getTenantSubscription', () => {
    it('should return a tenant\'s subscription with plan details', async () => {
      // Arrange
      (SubscriptionModel.prototype.findByTenantId as jest.Mock).mockResolvedValue(sampleSubscription);
      (SubscriptionPlanModel.prototype.findPlanById as jest.Mock).mockResolvedValue(samplePlan);
      
      // Act
      const result = await subscriptionService.getTenantSubscription('tenant_001');
      
      // Assert
      expect(result).toEqual({ subscription: sampleSubscription, plan: samplePlan });
      expect(SubscriptionModel.prototype.findByTenantId).toHaveBeenCalledWith('tenant_001');
      expect(SubscriptionPlanModel.prototype.findPlanById).toHaveBeenCalledWith('plan_basic_001');
    });
    
    it('should throw an error if subscription is not found', async () => {
      // Arrange
      (SubscriptionModel.prototype.findByTenantId as jest.Mock).mockResolvedValue(null);
      
      // Act & Assert
      await expect(subscriptionService.getTenantSubscription('tenant_001')).rejects.toThrow(
        'No subscription found for tenant tenant_001'
      );
    });
  });
  
  describe('createSubscription', () => {
    it('should create a new subscription and update tenant features', async () => {
      // Arrange
      const createRequest: CreateSubscriptionRequest = {
        tenantId: 'tenant_001',
        planId: 'plan_basic_001'
      };
      
      (SubscriptionPlanModel.prototype.findPlanById as jest.Mock).mockResolvedValue(samplePlan);
      (SubscriptionModel.prototype.createSubscription as jest.Mock).mockResolvedValue(sampleSubscription);
      (TenantModel.prototype.findById as jest.Mock).mockResolvedValue(sampleTenant);
      (TenantModel.prototype.updateTenant as jest.Mock).mockResolvedValue({ ...sampleTenant });
      
      // Act
      const result = await subscriptionService.createSubscription(createRequest);
      
      // Assert
      expect(result).toEqual({ subscription: sampleSubscription, plan: samplePlan });
      expect(SubscriptionPlanModel.prototype.findPlanById).toHaveBeenCalledWith('plan_basic_001');
      expect(SubscriptionModel.prototype.createSubscription).toHaveBeenCalledWith(createRequest);
      expect(TenantModel.prototype.findById).toHaveBeenCalledWith('tenant_001');
      expect(TenantModel.prototype.updateTenant).toHaveBeenCalled();
    });
  });
  
  describe('updateSubscription', () => {
    it('should update a subscription and update tenant features if plan changes', async () => {
      // Arrange
      const updateRequest: UpdateSubscriptionRequest = {
        planId: 'plan_premium_001'
      };
      
      const updatedSubscription = { ...sampleSubscription, planId: 'plan_premium_001' };
      const premiumPlan = { ...samplePlan, id: 'plan_premium_001', tier: 'premium' };
      
      (SubscriptionPlanModel.prototype.findPlanById as jest.Mock)
        .mockResolvedValueOnce(premiumPlan)
        .mockResolvedValueOnce(premiumPlan);
      (SubscriptionModel.prototype.updateSubscription as jest.Mock).mockResolvedValue(updatedSubscription);
      (TenantModel.prototype.findById as jest.Mock).mockResolvedValue(sampleTenant);
      (TenantModel.prototype.updateTenant as jest.Mock).mockResolvedValue({ ...sampleTenant });
      
      // Act
      const result = await subscriptionService.updateSubscription(
        'sub_001',
        updateRequest,
        'tenant_001'
      );
      
      // Assert
      expect(result).toEqual({ subscription: updatedSubscription, plan: premiumPlan });
      expect(SubscriptionPlanModel.prototype.findPlanById).toHaveBeenCalledWith('plan_premium_001');
      expect(SubscriptionModel.prototype.updateSubscription).toHaveBeenCalledWith(
        'sub_001',
        updateRequest,
        'tenant_001'
      );
      expect(TenantModel.prototype.findById).toHaveBeenCalledWith('tenant_001');
      expect(TenantModel.prototype.updateTenant).toHaveBeenCalled();
    });
    
    it('should update a subscription without updating tenant features if plan does not change', async () => {
      // Arrange
      const updateRequest: UpdateSubscriptionRequest = {
        cancelAtPeriodEnd: true
      };
      
      const updatedSubscription = { ...sampleSubscription, cancelAtPeriodEnd: true };
      
      (SubscriptionModel.prototype.updateSubscription as jest.Mock).mockResolvedValue(updatedSubscription);
      (SubscriptionPlanModel.prototype.findPlanById as jest.Mock).mockResolvedValue(samplePlan);
      
      // Act
      const result = await subscriptionService.updateSubscription(
        'sub_001',
        updateRequest,
        'tenant_001'
      );
      
      // Assert
      expect(result).toEqual({ subscription: updatedSubscription, plan: samplePlan });
      expect(SubscriptionModel.prototype.updateSubscription).toHaveBeenCalledWith(
        'sub_001',
        updateRequest,
        'tenant_001'
      );
      expect(TenantModel.prototype.findById).not.toHaveBeenCalled();
      expect(TenantModel.prototype.updateTenant).not.toHaveBeenCalled();
    });
  });
  
  describe('cancelSubscription', () => {
    it('should cancel a subscription at the end of the current period', async () => {
      // Arrange
      const canceledSubscription = { ...sampleSubscription, cancelAtPeriodEnd: true };
      
      (SubscriptionModel.prototype.cancelSubscription as jest.Mock).mockResolvedValue(canceledSubscription);
      (SubscriptionPlanModel.prototype.findPlanById as jest.Mock).mockResolvedValue(samplePlan);
      
      // Act
      const result = await subscriptionService.cancelSubscription('sub_001', 'tenant_001');
      
      // Assert
      expect(result).toEqual({ subscription: canceledSubscription, plan: samplePlan });
      expect(SubscriptionModel.prototype.cancelSubscription).toHaveBeenCalledWith('sub_001', 'tenant_001');
      expect(SubscriptionPlanModel.prototype.findPlanById).toHaveBeenCalledWith('plan_basic_001');
    });
  });
  
  describe('validateFeatureAccess', () => {
    it('should return true if tenant has access to the feature', async () => {
      // Arrange
      (SubscriptionModel.prototype.findByTenantId as jest.Mock).mockResolvedValue(sampleSubscription);
      (SubscriptionPlanModel.prototype.findPlanById as jest.Mock).mockResolvedValue(samplePlan);
      
      // Act
      const result = await subscriptionService.validateFeatureAccess('tenant_001', 'inventory');
      
      // Assert
      expect(result).toBe(true);
    });
    
    it('should return false if tenant does not have access to the feature', async () => {
      // Arrange
      (SubscriptionModel.prototype.findByTenantId as jest.Mock).mockResolvedValue(sampleSubscription);
      (SubscriptionPlanModel.prototype.findPlanById as jest.Mock).mockResolvedValue(samplePlan);
      
      // Act
      const result = await subscriptionService.validateFeatureAccess('tenant_001', 'ai');
      
      // Assert
      expect(result).toBe(false);
    });
    
    it('should return false on error', async () => {
      // Arrange
      (SubscriptionModel.prototype.findByTenantId as jest.Mock).mockRejectedValue(new Error('Database error'));
      
      // Act
      const result = await subscriptionService.validateFeatureAccess('tenant_001', 'inventory');
      
      // Assert
      expect(result).toBe(false);
    });
  });
  
  describe('checkQuota', () => {
    it('should return allowed=true if usage is below limit', async () => {
      // Arrange
      (SubscriptionModel.prototype.findByTenantId as jest.Mock).mockResolvedValue(sampleSubscription);
      (SubscriptionPlanModel.prototype.findPlanById as jest.Mock).mockResolvedValue(samplePlan);
      (SubscriptionModel.prototype.getUsageMetrics as jest.Mock).mockResolvedValue(sampleUsageMetrics);
      
      // Act
      const result = await subscriptionService.checkQuota('tenant_001', 'customers', 10);
      
      // Assert
      expect(result).toEqual({
        allowed: true,
        resource: 'customers',
        currentUsage: 50,
        limit: 500,
        percentage: 10
      });
    });
    
    it('should return allowed=false if usage would exceed limit', async () => {
      // Arrange
      (SubscriptionModel.prototype.findByTenantId as jest.Mock).mockResolvedValue(sampleSubscription);
      (SubscriptionPlanModel.prototype.findPlanById as jest.Mock).mockResolvedValue(samplePlan);
      (SubscriptionModel.prototype.getUsageMetrics as jest.Mock).mockResolvedValue(sampleUsageMetrics);
      
      // Act
      const result = await subscriptionService.checkQuota('tenant_001', 'customers', 451);
      
      // Assert
      expect(result).toEqual({
        allowed: false,
        resource: 'customers',
        currentUsage: 50,
        limit: 500,
        percentage: 10
      });
    });
    
    it('should return allowed=true if resource has no limit', async () => {
      // Arrange
      (SubscriptionModel.prototype.findByTenantId as jest.Mock).mockResolvedValue(sampleSubscription);
      (SubscriptionPlanModel.prototype.findPlanById as jest.Mock).mockResolvedValue(samplePlan);
      (SubscriptionModel.prototype.getUsageMetrics as jest.Mock).mockResolvedValue(sampleUsageMetrics);
      
      // Act
      const result = await subscriptionService.checkQuota('tenant_001', 'unknown_resource', 1000);
      
      // Assert
      expect(result).toEqual({
        allowed: true,
        resource: 'unknown_resource',
        currentUsage: 0,
        limit: -1,
        percentage: 0
      });
    });
  });
  
  describe('trackResourceUsage', () => {
    it('should increment usage for a resource', async () => {
      // Arrange
      (SubscriptionModel.prototype.incrementUsageMetric as jest.Mock).mockResolvedValue(51);
      
      // Act
      const result = await subscriptionService.trackResourceUsage('tenant_001', 'customers', 1);
      
      // Assert
      expect(result).toBe(51);
      expect(SubscriptionModel.prototype.incrementUsageMetric).toHaveBeenCalledWith(
        'tenant_001',
        'customers',
        1
      );
    });
  });
  
  describe('getUsageMetrics', () => {
    it('should return usage metrics for a tenant', async () => {
      // Arrange
      (SubscriptionModel.prototype.getUsageMetrics as jest.Mock).mockResolvedValue(sampleUsageMetrics);
      
      // Act
      const result = await subscriptionService.getUsageMetrics('tenant_001');
      
      // Assert
      expect(result).toEqual(sampleUsageMetrics);
      expect(SubscriptionModel.prototype.getUsageMetrics).toHaveBeenCalledWith('tenant_001');
    });
  });
});