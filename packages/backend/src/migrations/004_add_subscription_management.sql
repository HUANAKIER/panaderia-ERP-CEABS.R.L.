-- Migration: Add Subscription Management
-- Description: Creates tables for subscription plans and tenant subscriptions

-- Create subscription_plans table
CREATE TABLE subscription_plans (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name VARCHAR(100) NOT NULL,
  tier VARCHAR(50) NOT NULL CHECK (tier IN ('free', 'basic', 'standard', 'premium')),
  description TEXT NOT NULL,
  features JSONB NOT NULL DEFAULT '[]',
  limits JSONB NOT NULL DEFAULT '[]',
  price DECIMAL(10, 2) NOT NULL,
  billing_cycle VARCHAR(20) NOT NULL CHECK (billing_cycle IN ('monthly', 'yearly')),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

-- Create subscriptions table
CREATE TABLE subscriptions (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  plan_id UUID NOT NULL REFERENCES subscription_plans(id),
  status VARCHAR(20) NOT NULL CHECK (status IN ('active', 'past_due', 'canceled', 'trial')),
  start_date TIMESTAMP WITH TIME ZONE NOT NULL,
  end_date TIMESTAMP WITH TIME ZONE NOT NULL,
  trial_ends_at TIMESTAMP WITH TIME ZONE,
  current_period_start TIMESTAMP WITH TIME ZONE NOT NULL,
  current_period_end TIMESTAMP WITH TIME ZONE NOT NULL,
  cancel_at_period_end BOOLEAN NOT NULL DEFAULT FALSE,
  payment_method VARCHAR(255),
  last_payment_date TIMESTAMP WITH TIME ZONE,
  next_payment_date TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

-- Create usage_metrics table for tracking resource usage
CREATE TABLE usage_metrics (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  resource VARCHAR(100) NOT NULL,
  current_usage INTEGER NOT NULL DEFAULT 0,
  last_updated TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
  UNIQUE(tenant_id, resource)
);

-- Create subscription_events table for audit trail
CREATE TABLE subscription_events (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  subscription_id UUID NOT NULL REFERENCES subscriptions(id) ON DELETE CASCADE,
  event_type VARCHAR(50) NOT NULL,
  previous_plan_id UUID REFERENCES subscription_plans(id),
  new_plan_id UUID REFERENCES subscription_plans(id),
  metadata JSONB NOT NULL DEFAULT '{}',
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

-- Create indexes for performance
CREATE INDEX idx_subscriptions_tenant_id ON subscriptions(tenant_id);
CREATE INDEX idx_subscriptions_plan_id ON subscriptions(plan_id);
CREATE INDEX idx_subscriptions_status ON subscriptions(status);
CREATE INDEX idx_usage_metrics_tenant_id ON usage_metrics(tenant_id);
CREATE INDEX idx_subscription_events_tenant_id ON subscription_events(tenant_id);
CREATE INDEX idx_subscription_events_subscription_id ON subscription_events(subscription_id);

-- Enable row-level security on subscription tables
ALTER TABLE subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE usage_metrics ENABLE ROW LEVEL SECURITY;
ALTER TABLE subscription_events ENABLE ROW LEVEL SECURITY;

-- Create RLS policies for tenant isolation
CREATE POLICY tenant_isolation_subscriptions ON subscriptions
  USING (tenant_id = app.current_tenant_id() OR app.is_system_admin());

CREATE POLICY tenant_isolation_usage_metrics ON usage_metrics
  USING (tenant_id = app.current_tenant_id() OR app.is_system_admin());

CREATE POLICY tenant_isolation_subscription_events ON subscription_events
  USING (tenant_id = app.current_tenant_id() OR app.is_system_admin());

-- Create triggers for automatic updated_at timestamp
CREATE TRIGGER update_subscription_plans_updated_at
  BEFORE UPDATE ON subscription_plans
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_subscriptions_updated_at
  BEFORE UPDATE ON subscriptions
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_usage_metrics_updated_at
  BEFORE UPDATE ON usage_metrics
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- Insert default subscription plans
INSERT INTO subscription_plans (id, name, tier, description, features, limits, price, billing_cycle)
VALUES 
  (
    'plan_free_001',
    'Free Plan',
    'free',
    'Basic features for small home bakeries',
    '["crm", "recipes", "orders"]',
    '[
      {"resource": "customers", "limit": 50},
      {"resource": "recipes", "limit": 20},
      {"resource": "orders_per_month", "limit": 50}
    ]',
    0.00,
    'monthly'
  ),
  (
    'plan_basic_001',
    'Basic Plan',
    'basic',
    'Essential features for growing bakeries',
    '["crm", "recipes", "orders", "inventory"]',
    '[
      {"resource": "customers", "limit": 500},
      {"resource": "recipes", "limit": 100},
      {"resource": "orders_per_month", "limit": 500},
      {"resource": "inventory_items", "limit": 200}
    ]',
    29.99,
    'monthly'
  ),
  (
    'plan_standard_001',
    'Standard Plan',
    'standard',
    'Advanced features for established bakeries',
    '["crm", "recipes", "orders", "inventory", "financials", "production"]',
    '[
      {"resource": "customers", "limit": 2000},
      {"resource": "recipes", "limit": 500},
      {"resource": "orders_per_month", "limit": 2000},
      {"resource": "inventory_items", "limit": 1000}
    ]',
    79.99,
    'monthly'
  ),
  (
    'plan_premium_001',
    'Premium Plan',
    'premium',
    'Complete solution for professional bakeries',
    '["crm", "recipes", "orders", "inventory", "financials", "production", "ai", "advanced_reporting", "multi_location"]',
    '[
      {"resource": "customers", "limit": 10000},
      {"resource": "recipes", "limit": 2000},
      {"resource": "orders_per_month", "limit": 10000},
      {"resource": "inventory_items", "limit": 5000}
    ]',
    199.99,
    'monthly'
  );

-- Update existing tenants with subscription references
UPDATE tenants 
SET subscription_id = 'plan_basic_001' 
WHERE id = '11111111-1111-1111-1111-111111111111';

UPDATE tenants 
SET subscription_id = 'plan_premium_001' 
WHERE id = '22222222-2222-2222-2222-222222222222';

-- Insert initial subscriptions for existing tenants
INSERT INTO subscriptions (
  tenant_id, 
  plan_id, 
  status, 
  start_date, 
  end_date, 
  current_period_start, 
  current_period_end
)
VALUES 
  (
    '11111111-1111-1111-1111-111111111111',
    'plan_basic_001',
    'active',
    NOW() - INTERVAL '30 days',
    NOW() + INTERVAL '335 days',
    NOW() - INTERVAL '30 days',
    NOW() + INTERVAL '30 days'
  ),
  (
    '22222222-2222-2222-2222-222222222222',
    'plan_premium_001',
    'active',
    NOW() - INTERVAL '60 days',
    NOW() + INTERVAL '305 days',
    NOW() - INTERVAL '30 days',
    NOW() + INTERVAL '30 days'
  );

-- Insert initial usage metrics for existing tenants
INSERT INTO usage_metrics (tenant_id, resource, current_usage)
VALUES
  ('11111111-1111-1111-1111-111111111111', 'customers', 2),
  ('11111111-1111-1111-1111-111111111111', 'recipes', 2),
  ('11111111-1111-1111-1111-111111111111', 'orders_per_month', 2),
  ('11111111-1111-1111-1111-111111111111', 'inventory_items', 3),
  ('22222222-2222-2222-2222-222222222222', 'customers', 1),
  ('22222222-2222-2222-2222-222222222222', 'recipes', 1),
  ('22222222-2222-2222-2222-222222222222', 'orders_per_month', 1),
  ('22222222-2222-2222-2222-222222222222', 'inventory_items', 2);