-- Migration: Add Payment Processing System
-- Description: Creates tables for payment processing including payments, payment methods, and webhook events

-- Enable Row-Level Security
SET session_replication_role = 'replica';

-- Create payment provider enum type
DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'payment_provider') THEN
        CREATE TYPE payment_provider AS ENUM (
            'stripe',
            'paypal'
        );
    END IF;
END $$;

-- Create payment method type enum
DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'payment_method_type') THEN
        CREATE TYPE payment_method_type AS ENUM (
            'credit_card',
            'bank_account',
            'paypal',
            'other'
        );
    END IF;
END $$;

-- Create payment status enum type
DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'payment_status') THEN
        CREATE TYPE payment_status AS ENUM (
            'pending',
            'processing',
            'completed',
            'failed',
            'refunded',
            'partially_refunded',
            'cancelled'
        );
    END IF;
END $$;

-- Create payments table
CREATE TABLE IF NOT EXISTS payments (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    tenant_id UUID NOT NULL REFERENCES tenants(id),
    order_id UUID REFERENCES orders(id),
    subscription_id UUID REFERENCES subscriptions(id),
    amount DECIMAL(10, 2) NOT NULL,
    currency VARCHAR(3) NOT NULL,
    provider payment_provider NOT NULL,
    status payment_status NOT NULL DEFAULT 'pending',
    payment_method_id UUID,
    payment_method_type payment_method_type,
    external_id VARCHAR(255),
    external_status VARCHAR(255),
    metadata JSONB,
    error_message TEXT,
    refunded_amount DECIMAL(10, 2),
    receipt_url TEXT,
    retry_count INTEGER DEFAULT 0,
    next_retry_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    CONSTRAINT payments_order_or_subscription_check CHECK (
        (order_id IS NOT NULL AND subscription_id IS NULL) OR
        (order_id IS NULL AND subscription_id IS NOT NULL)
    )
);

-- Create payment methods table
CREATE TABLE IF NOT EXISTS payment_methods (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    tenant_id UUID NOT NULL REFERENCES tenants(id),
    customer_id UUID REFERENCES customers(id),
    provider payment_provider NOT NULL,
    type payment_method_type NOT NULL,
    external_id VARCHAR(255) NOT NULL,
    is_default BOOLEAN NOT NULL DEFAULT FALSE,
    last_four VARCHAR(4),
    expiry_month INTEGER,
    expiry_year INTEGER,
    card_brand VARCHAR(50),
    billing_details JSONB,
    metadata JSONB,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

-- Create payment webhook events table
CREATE TABLE IF NOT EXISTS payment_webhook_events (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    payment_id UUID REFERENCES payments(id),
    provider payment_provider NOT NULL,
    event_type VARCHAR(255) NOT NULL,
    event_data JSONB NOT NULL,
    processed_at TIMESTAMP WITH TIME ZONE,
    is_processed BOOLEAN NOT NULL DEFAULT FALSE,
    processing_error TEXT,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

-- Add foreign key from payments to payment_methods
ALTER TABLE payments
ADD CONSTRAINT fk_payments_payment_method
FOREIGN KEY (payment_method_id) REFERENCES payment_methods(id);

-- Add indexes
CREATE INDEX IF NOT EXISTS idx_payments_tenant_id ON payments(tenant_id);
CREATE INDEX IF NOT EXISTS idx_payments_order_id ON payments(order_id);
CREATE INDEX IF NOT EXISTS idx_payments_subscription_id ON payments(subscription_id);
CREATE INDEX IF NOT EXISTS idx_payments_status ON payments(status);
CREATE INDEX IF NOT EXISTS idx_payments_provider ON payments(provider);
CREATE INDEX IF NOT EXISTS idx_payments_external_id ON payments(external_id);
CREATE INDEX IF NOT EXISTS idx_payments_next_retry_at ON payments(next_retry_at);

CREATE INDEX IF NOT EXISTS idx_payment_methods_tenant_id ON payment_methods(tenant_id);
CREATE INDEX IF NOT EXISTS idx_payment_methods_customer_id ON payment_methods(customer_id);
CREATE INDEX IF NOT EXISTS idx_payment_methods_external_id ON payment_methods(external_id);

CREATE INDEX IF NOT EXISTS idx_payment_webhook_events_payment_id ON payment_webhook_events(payment_id);
CREATE INDEX IF NOT EXISTS idx_payment_webhook_events_provider ON payment_webhook_events(provider);
CREATE INDEX IF NOT EXISTS idx_payment_webhook_events_is_processed ON payment_webhook_events(is_processed);

-- Add updated_at trigger for payments
CREATE OR REPLACE FUNCTION update_payments_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS update_payments_updated_at_trigger ON payments;
CREATE TRIGGER update_payments_updated_at_trigger
BEFORE UPDATE ON payments
FOR EACH ROW
EXECUTE FUNCTION update_payments_updated_at();

-- Add updated_at trigger for payment_methods
CREATE OR REPLACE FUNCTION update_payment_methods_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS update_payment_methods_updated_at_trigger ON payment_methods;
CREATE TRIGGER update_payment_methods_updated_at_trigger
BEFORE UPDATE ON payment_methods
FOR EACH ROW
EXECUTE FUNCTION update_payment_methods_updated_at();

-- Add Row-Level Security policies
ALTER TABLE payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE payment_methods ENABLE ROW LEVEL SECURITY;
ALTER TABLE payment_webhook_events ENABLE ROW LEVEL SECURITY;

-- Create RLS policies for payments
DROP POLICY IF EXISTS payments_tenant_isolation_policy ON payments;
CREATE POLICY payments_tenant_isolation_policy ON payments
    USING (tenant_id = current_setting('app.current_tenant_id', true)::UUID);

-- Create RLS policies for payment_methods
DROP POLICY IF EXISTS payment_methods_tenant_isolation_policy ON payment_methods;
CREATE POLICY payment_methods_tenant_isolation_policy ON payment_methods
    USING (tenant_id = current_setting('app.current_tenant_id', true)::UUID);

-- Create RLS policies for payment_webhook_events (through payment_id)
DROP POLICY IF EXISTS payment_webhook_events_tenant_isolation_policy ON payment_webhook_events;
CREATE POLICY payment_webhook_events_tenant_isolation_policy ON payment_webhook_events
    USING (payment_id IS NULL OR payment_id IN (
        SELECT id FROM payments WHERE tenant_id = current_setting('app.current_tenant_id', true)::UUID
    ));

-- Update orders table to add payment_id column
ALTER TABLE orders
ADD COLUMN IF NOT EXISTS payment_id UUID REFERENCES payments(id);

-- Update subscriptions table to add payment fields if they don't exist
ALTER TABLE subscriptions
ADD COLUMN IF NOT EXISTS last_payment_id UUID REFERENCES payments(id);

-- Create function to update order payment status
CREATE OR REPLACE FUNCTION update_order_payment_status()
RETURNS TRIGGER AS $$
BEGIN
    IF NEW.status = 'completed' AND NEW.order_id IS NOT NULL THEN
        UPDATE orders
        SET payment_status = 'paid',
            payment_id = NEW.id
        WHERE id = NEW.order_id;
    ELSIF NEW.status = 'failed' AND NEW.order_id IS NOT NULL THEN
        UPDATE orders
        SET payment_status = 'failed'
        WHERE id = NEW.order_id;
    ELSIF NEW.status = 'refunded' AND NEW.order_id IS NOT NULL THEN
        UPDATE orders
        SET payment_status = 'refunded'
        WHERE id = NEW.order_id;
    ELSIF NEW.status = 'partially_refunded' AND NEW.order_id IS NOT NULL THEN
        UPDATE orders
        SET payment_status = 'partially_paid'
        WHERE id = NEW.order_id;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS update_order_payment_status_trigger ON payments;
CREATE TRIGGER update_order_payment_status_trigger
AFTER UPDATE OF status ON payments
FOR EACH ROW
EXECUTE FUNCTION update_order_payment_status();

-- Create function to update subscription payment status
CREATE OR REPLACE FUNCTION update_subscription_payment_status()
RETURNS TRIGGER AS $$
BEGIN
    IF NEW.status = 'completed' AND NEW.subscription_id IS NOT NULL THEN
        UPDATE subscriptions
        SET last_payment_date = NOW(),
            next_payment_date = CASE 
                WHEN (SELECT billing_cycle FROM subscription_plans WHERE id = (SELECT plan_id FROM subscriptions WHERE id = NEW.subscription_id)) = 'monthly' THEN
                    NOW() + INTERVAL '1 month'
                ELSE
                    NOW() + INTERVAL '1 year'
                END,
            last_payment_id = NEW.id,
            status = 'active'
        WHERE id = NEW.subscription_id;
    ELSIF NEW.status = 'failed' AND NEW.subscription_id IS NOT NULL THEN
        UPDATE subscriptions
        SET status = 'past_due'
        WHERE id = NEW.subscription_id;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS update_subscription_payment_status_trigger ON payments;
CREATE TRIGGER update_subscription_payment_status_trigger
AFTER UPDATE OF status ON payments
FOR EACH ROW
EXECUTE FUNCTION update_subscription_payment_status();

-- Reset session replication role
SET session_replication_role = 'origin';