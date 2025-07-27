import React, { useState, useEffect } from 'react';
import { Subscription, SubscriptionPlan, UsageMetrics, SubscriptionFeature } from '@shared/types/subscription';
import { subscriptionService } from '../services/subscription.service';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { LoadingSpinner } from '../components/ui/LoadingSpinner';
import { Modal } from '../components/ui/Modal';

// Mock subscription data for display
interface MockSubscription extends Subscription {
  planName: string;
  amount: number;
  billingCycle: string;
  nextBillingDate: Date;
  features: SubscriptionFeature[];
}

interface MockUsage {
  ordersUsed: number;
  ordersLimit: number;
  customersUsed: number;
  customersLimit: number;
  recipesUsed: number;
  recipesLimit: number;
  storageUsed: number;
  storageLimit: number;
}

const SubscriptionPage: React.FC = () => {
  const [subscription, setSubscription] = useState<MockSubscription | null>(null);
  const [availablePlans, setAvailablePlans] = useState<SubscriptionPlan[]>([]);
  const [usage, setUsage] = useState<MockUsage | null>(null);
  const [loading, setLoading] = useState(true);
  const [showUpgradeModal, setShowUpgradeModal] = useState(false);
  const [selectedPlan, setSelectedPlan] = useState<SubscriptionPlan | null>(null);

  useEffect(() => {
    loadSubscriptionData();
  }, []);

  const loadSubscriptionData = async () => {
    try {
      setLoading(true);
      
      // Mock data for demonstration
      const mockSubscription: MockSubscription = {
        id: 'sub-1',
        tenantId: 'tenant-1',
        planId: 'plan-standard',
        planName: 'Standard Plan',
        amount: 49.99,
        billingCycle: 'monthly',
        status: 'active',
        startDate: new Date('2024-01-01'),
        endDate: new Date('2024-12-31'),
        currentPeriodStart: new Date('2024-01-01'),
        currentPeriodEnd: new Date('2024-01-31'),
        nextBillingDate: new Date('2024-02-01'),
        cancelAtPeriodEnd: false,
        features: ['crm', 'inventory', 'recipes', 'orders', 'financials'],
        createdAt: new Date('2024-01-01'),
        updatedAt: new Date('2024-01-01')
      };

      const mockPlans: SubscriptionPlan[] = [
        {
          id: 'plan-basic',
          name: 'Basic Plan',
          tier: 'basic',
          description: 'Perfect for small bakeries',
          features: ['crm', 'inventory', 'recipes'],
          limits: [],
          price: 29.99,
          billingCycle: 'monthly',
          isActive: true,
          createdAt: new Date(),
          updatedAt: new Date()
        },
        {
          id: 'plan-premium',
          name: 'Premium Plan',
          tier: 'premium',
          description: 'Full-featured solution',
          features: ['crm', 'inventory', 'recipes', 'orders', 'financials', 'production', 'ai'],
          limits: [],
          price: 99.99,
          billingCycle: 'monthly',
          isActive: true,
          createdAt: new Date(),
          updatedAt: new Date()
        }
      ];

      const mockUsage: MockUsage = {
        ordersUsed: 45,
        ordersLimit: 100,
        customersUsed: 23,
        customersLimit: 50,
        recipesUsed: 12,
        recipesLimit: 25,
        storageUsed: 512 * 1024 * 1024, // 512MB
        storageLimit: 1024 * 1024 * 1024 // 1GB
      };

      setSubscription(mockSubscription);
      setAvailablePlans(mockPlans);
      setUsage(mockUsage);
    } catch (error) {
      console.error('Error loading subscription data:', error);
    } finally {
      setLoading(false);
    }
  };

  const handlePlanUpgrade = async (planId: string) => {
    if (!subscription) return;
    
    try {
      await subscriptionService.upgradePlan(subscription.id, planId);
      await loadSubscriptionData();
      setShowUpgradeModal(false);
      setSelectedPlan(null);
    } catch (error) {
      console.error('Error upgrading plan:', error);
    }
  };

  const formatCurrency = (amount: number): string => {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD'
    }).format(amount);
  };

  const formatDate = (date: Date | string): string => {
    return new Date(date).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'long',
      day: 'numeric'
    });
  };

  const getStatusColor = (status: string): string => {
    switch (status) {
      case 'active':
        return 'bg-green-100 text-green-800';
      case 'canceled':
        return 'bg-red-100 text-red-800';
      case 'past_due':
        return 'bg-yellow-100 text-yellow-800';
      case 'trial':
        return 'bg-blue-100 text-blue-800';
      default:
        return 'bg-gray-100 text-gray-800';
    }
  };

  const getUsagePercentage = (used: number, limit: number): number => {
    return limit > 0 ? Math.min((used / limit) * 100, 100) : 0;
  };

  const getUsageColor = (percentage: number): string => {
    if (percentage >= 90) return 'bg-red-500';
    if (percentage >= 75) return 'bg-yellow-500';
    return 'bg-green-500';
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <LoadingSpinner />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Subscription Management</h1>
          <p className="text-gray-600">Manage your plan and billing settings</p>
        </div>
        <Button onClick={() => setShowUpgradeModal(true)}>
          Upgrade Plan
        </Button>
      </div>

      {/* Current Subscription */}
      {subscription && (
        <Card>
          <div className="p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-xl font-semibold text-gray-900">Current Plan</h2>
              <span className={`px-3 py-1 rounded-full text-sm font-medium ${getStatusColor(subscription.status)}`}>
                {subscription.status.toUpperCase()}
              </span>
            </div>
            
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <div>
                <h3 className="text-lg font-medium text-gray-900">{subscription.planName}</h3>
                <p className="text-2xl font-bold text-blue-600 mt-1">
                  {formatCurrency(subscription.amount)}
                  <span className="text-sm font-normal text-gray-600">/{subscription.billingCycle}</span>
                </p>
              </div>
              
              <div>
                <p className="text-sm font-medium text-gray-600">Next Billing Date</p>
                <p className="text-lg font-medium text-gray-900">{formatDate(subscription.nextBillingDate)}</p>
              </div>
              
              <div>
                <p className="text-sm font-medium text-gray-600">Started</p>
                <p className="text-lg font-medium text-gray-900">{formatDate(subscription.startDate)}</p>
              </div>
            </div>
          </div>
        </Card>
      )}

      {/* Usage Statistics */}
      {usage && (
        <Card>
          <div className="p-6">
            <h2 className="text-xl font-semibold text-gray-900 mb-4">Usage This Month</h2>
            
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-sm font-medium text-gray-600">Orders</span>
                  <span className="text-sm text-gray-500">
                    {usage.ordersUsed} / {usage.ordersLimit || '∞'}
                  </span>
                </div>
                <div className="w-full bg-gray-200 rounded-full h-2">
                  <div 
                    className={`h-2 rounded-full ${getUsageColor(getUsagePercentage(usage.ordersUsed, usage.ordersLimit || 0))}`}
                    style={{ width: `${getUsagePercentage(usage.ordersUsed, usage.ordersLimit || 0)}%` }}
                  />
                </div>
              </div>
              
              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-sm font-medium text-gray-600">Customers</span>
                  <span className="text-sm text-gray-500">
                    {usage.customersUsed} / {usage.customersLimit || '∞'}
                  </span>
                </div>
                <div className="w-full bg-gray-200 rounded-full h-2">
                  <div 
                    className={`h-2 rounded-full ${getUsageColor(getUsagePercentage(usage.customersUsed, usage.customersLimit || 0))}`}
                    style={{ width: `${getUsagePercentage(usage.customersUsed, usage.customersLimit || 0)}%` }}
                  />
                </div>
              </div>
              
              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-sm font-medium text-gray-600">Recipes</span>
                  <span className="text-sm text-gray-500">
                    {usage.recipesUsed} / {usage.recipesLimit || '∞'}
                  </span>
                </div>
                <div className="w-full bg-gray-200 rounded-full h-2">
                  <div 
                    className={`h-2 rounded-full ${getUsageColor(getUsagePercentage(usage.recipesUsed, usage.recipesLimit || 0))}`}
                    style={{ width: `${getUsagePercentage(usage.recipesUsed, usage.recipesLimit || 0)}%` }}
                  />
                </div>
              </div>
              
              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-sm font-medium text-gray-600">Storage</span>
                  <span className="text-sm text-gray-500">
                    {Math.round(usage.storageUsed / 1024 / 1024)}MB / {Math.round((usage.storageLimit || 0) / 1024 / 1024)}MB
                  </span>
                </div>
                <div className="w-full bg-gray-200 rounded-full h-2">
                  <div 
                    className={`h-2 rounded-full ${getUsageColor(getUsagePercentage(usage.storageUsed, usage.storageLimit || 0))}`}
                    style={{ width: `${getUsagePercentage(usage.storageUsed, usage.storageLimit || 0)}%` }}
                  />
                </div>
              </div>
            </div>
          </div>
        </Card>
      )}

      {/* Available Features */}
      {subscription && (
        <Card>
          <div className="p-6">
            <h2 className="text-xl font-semibold text-gray-900 mb-4">Available Features</h2>
            
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {subscription.features.map((feature) => (
                <div key={feature} className="flex items-center gap-3 p-3 bg-green-50 rounded-lg">
                  <div className="w-5 h-5 bg-green-500 rounded-full flex items-center justify-center">
                    <svg className="w-3 h-3 text-white" fill="currentColor" viewBox="0 0 20 20">
                      <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
                    </svg>
                  </div>
                  <span className="text-sm font-medium text-gray-900 capitalize">
                    {feature.replace('_', ' ')}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </Card>
      )}

      {/* Billing History */}
      <Card>
        <div className="p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-xl font-semibold text-gray-900">Billing History</h2>
            <Button variant="outline" size="sm">
              Download Invoice
            </Button>
          </div>
          
          <div className="text-center py-8 text-gray-500">
            <p>Billing history will be displayed here</p>
          </div>
        </div>
      </Card>

      {/* Upgrade Modal */}
      <Modal
        isOpen={showUpgradeModal}
        onClose={() => {
          setShowUpgradeModal(false);
          setSelectedPlan(null);
        }}
        title="Upgrade Your Plan"
      >
        <div className="space-y-4">
          <p className="text-gray-600">Choose a plan that fits your business needs:</p>
          
          <div className="grid gap-4">
            {availablePlans
              .filter(plan => subscription && plan.id !== subscription.planId)
              .map((plan) => (
                <div 
                  key={plan.id}
                  className={`p-4 border rounded-lg cursor-pointer transition-colors ${
                    selectedPlan?.id === plan.id 
                      ? 'border-blue-500 bg-blue-50' 
                      : 'border-gray-200 hover:border-gray-300'
                  }`}
                  onClick={() => setSelectedPlan(plan)}
                >
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="font-semibold text-gray-900">{plan.name}</h3>
                      <p className="text-sm text-gray-600">{plan.description}</p>
                    </div>
                    <div className="text-right">
                      <p className="text-lg font-bold text-blue-600">
                        {formatCurrency(plan.price)}
                        <span className="text-sm font-normal text-gray-600">/{plan.billingCycle}</span>
                      </p>
                    </div>
                  </div>
                  
                  <div className="mt-3 flex flex-wrap gap-2">
                    {plan.features.slice(0, 3).map((feature) => (
                      <span key={feature} className="text-xs bg-gray-100 text-gray-700 px-2 py-1 rounded">
                        {feature.replace('_', ' ')}
                      </span>
                    ))}
                    {plan.features.length > 3 && (
                      <span className="text-xs text-gray-500">
                        +{plan.features.length - 3} more
                      </span>
                    )}
                  </div>
                </div>
              ))}
          </div>
          
          <div className="flex justify-end gap-3 pt-4">
            <Button 
              variant="outline" 
              onClick={() => {
                setShowUpgradeModal(false);
                setSelectedPlan(null);
              }}
            >
              Cancel
            </Button>
            <Button 
              onClick={() => selectedPlan && handlePlanUpgrade(selectedPlan.id)}
              disabled={!selectedPlan}
            >
              Upgrade Plan
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
};

export default SubscriptionPage;