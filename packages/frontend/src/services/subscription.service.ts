import { apiService } from './api';
import {
  Subscription,
  SubscriptionPlan,
  CreateSubscriptionRequest,
  UpdateSubscriptionRequest,
  UsageMetrics,
  SubscriptionFeature
} from '@shared/types/subscription';

export class SubscriptionService {
  private readonly basePath = '/subscriptions';

  // Subscription management
  async getCurrentSubscription(): Promise<Subscription> {
    return apiService.get<Subscription>(`${this.basePath}/current`);
  }

  async getSubscription(id: string): Promise<Subscription> {
    return apiService.get<Subscription>(`${this.basePath}/${id}`);
  }

  async createSubscription(subscriptionData: CreateSubscriptionRequest): Promise<Subscription> {
    return apiService.post<Subscription>(this.basePath, subscriptionData);
  }

  async updateSubscription(id: string, updates: UpdateSubscriptionRequest): Promise<Subscription> {
    return apiService.put<Subscription>(`${this.basePath}/${id}`, updates);
  }

  async cancelSubscription(id: string, reason?: string): Promise<Subscription> {
    return apiService.post<Subscription>(`${this.basePath}/${id}/cancel`, { reason });
  }

  async reactivateSubscription(id: string): Promise<Subscription> {
    return apiService.post<Subscription>(`${this.basePath}/${id}/reactivate`);
  }

  // Subscription plans
  async getAvailablePlans(): Promise<SubscriptionPlan[]> {
    return apiService.get<SubscriptionPlan[]>(`${this.basePath}/plans`);
  }

  async getPlan(id: string): Promise<SubscriptionPlan> {
    return apiService.get<SubscriptionPlan>(`${this.basePath}/plans/${id}`);
  }

  // Plan upgrades/downgrades
  async upgradePlan(subscriptionId: string, newPlanId: string): Promise<Subscription> {
    return apiService.post<Subscription>(`${this.basePath}/${subscriptionId}/upgrade`, {
      newPlanId
    });
  }

  async downgradePlan(subscriptionId: string, newPlanId: string): Promise<Subscription> {
    return apiService.post<Subscription>(`${this.basePath}/${subscriptionId}/downgrade`, {
      newPlanId
    });
  }

  // Usage tracking
  async getUsage(subscriptionId?: string): Promise<UsageMetrics> {
    const id = subscriptionId || 'current';
    return apiService.get<UsageMetrics>(`${this.basePath}/${id}/usage`);
  }

  async getUsageHistory(subscriptionId?: string, months: number = 12): Promise<UsageMetrics[]> {
    const id = subscriptionId || 'current';
    const queryParams = new URLSearchParams({ months: months.toString() });
    return apiService.get<UsageMetrics[]>(`${this.basePath}/${id}/usage/history?${queryParams}`);
  }

  // Feature access
  async checkFeatureAccess(feature: SubscriptionFeature): Promise<boolean> {
    return apiService.get<boolean>(`${this.basePath}/features/${feature}/access`);
  }

  async getAvailableFeatures(): Promise<SubscriptionFeature[]> {
    return apiService.get<SubscriptionFeature[]>(`${this.basePath}/features`);
  }

  // Billing
  async getBillingHistory(subscriptionId?: string): Promise<any[]> {
    const id = subscriptionId || 'current';
    return apiService.get<any[]>(`${this.basePath}/${id}/billing/history`);
  }

  async getUpcomingInvoice(subscriptionId?: string): Promise<any> {
    const id = subscriptionId || 'current';
    return apiService.get<any>(`${this.basePath}/${id}/billing/upcoming`);
  }

  async updatePaymentMethod(subscriptionId: string, paymentMethodId: string): Promise<Subscription> {
    return apiService.put<Subscription>(`${this.basePath}/${subscriptionId}/payment-method`, {
      paymentMethodId
    });
  }

  // Subscription analytics
  async getSubscriptionAnalytics(): Promise<{
    currentPlan: SubscriptionPlan;
    usage: UsageMetrics;
    utilizationRate: number;
    recommendedPlan?: SubscriptionPlan;
    costSavings?: number;
    upgradeRecommendations?: string[];
  }> {
    return apiService.get<any>(`${this.basePath}/analytics`);
  }

  // Utility methods
  async canAccessFeature(feature: SubscriptionFeature): Promise<boolean> {
    try {
      return await this.checkFeatureAccess(feature);
    } catch (error) {
      console.error('Error checking feature access:', error);
      return false;
    }
  }

  async isSubscriptionActive(): Promise<boolean> {
    try {
      const subscription = await this.getCurrentSubscription();
      return subscription.status === 'active';
    } catch (error) {
      console.error('Error checking subscription status:', error);
      return false;
    }
  }

  async getSubscriptionStatus(): Promise<'active' | 'past_due' | 'canceled' | 'trial' | 'unknown'> {
    try {
      const subscription = await this.getCurrentSubscription();
      return subscription.status;
    } catch (error) {
      console.error('Error getting subscription status:', error);
      return 'unknown';
    }
  }
}

export const subscriptionService = new SubscriptionService();