import { BaseEntity } from './common';

/**
 * Subscription plan types and interfaces
 */

export type SubscriptionFeature = 
  | 'crm'
  | 'inventory'
  | 'recipes'
  | 'orders'
  | 'financials'
  | 'production'
  | 'ai'
  | 'advanced_reporting'
  | 'multi_location';

export type SubscriptionPlanTier = 'free' | 'basic' | 'standard' | 'premium';

export interface ResourceLimit {
  resource: string;
  limit: number;
}

export interface SubscriptionPlan extends BaseEntity {
  name: string;
  tier: SubscriptionPlanTier;
  description: string;
  features: SubscriptionFeature[];
  limits: ResourceLimit[];
  price: number;
  billingCycle: 'monthly' | 'yearly';
  isActive: boolean;
}

export interface Subscription extends BaseEntity {
  tenantId: string;
  planId: string;
  status: 'active' | 'past_due' | 'canceled' | 'trial';
  startDate: Date;
  endDate: Date;
  trialEndsAt?: Date;
  currentPeriodStart: Date;
  currentPeriodEnd: Date;
  cancelAtPeriodEnd: boolean;
  paymentMethod?: string;
  lastPaymentDate?: Date;
  nextPaymentDate?: Date;
}

export interface UsageMetrics {
  tenantId: string;
  period: {
    start: Date;
    end: Date;
  };
  metrics: {
    [resource: string]: {
      current: number;
      limit: number;
      percentage: number;
    };
  };
}

export interface CreateSubscriptionRequest {
  tenantId: string;
  planId: string;
  paymentMethod?: string;
  startTrial?: boolean;
}

export interface UpdateSubscriptionRequest {
  planId?: string;
  status?: 'active' | 'past_due' | 'canceled' | 'trial';
  cancelAtPeriodEnd?: boolean;
  paymentMethod?: string;
}

export interface QuotaCheckResult {
  allowed: boolean;
  resource: string;
  currentUsage: number;
  limit: number;
  percentage: number;
}