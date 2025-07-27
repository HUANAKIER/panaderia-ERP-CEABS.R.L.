-- Migration: Add Financial Management System
-- Description: Creates tables for financial management including revenue records, expense records, and financial reports

-- Enable Row-Level Security
SET session_replication_role = 'replica';

-- Create revenue source enum type
DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'revenue_source') THEN
        CREATE TYPE revenue_source AS ENUM (
            'order_sale',
            'subscription',
            'other'
        );
    END IF;
END $$;

-- Create expense category enum type
DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'expense_category') THEN
        CREATE TYPE expense_category AS ENUM (
            'ingredients',
            'equipment',
            'utilities',
            'rent',
            'labor',
            'marketing',
            'insurance',
            'taxes',
            'professional_services',
            'supplies',
            'maintenance',
            'other'
        );
    END IF;
END $$;

-- Create transaction type enum
DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'transaction_type') THEN
        CREATE TYPE transaction_type AS ENUM (
            'revenue',
            'expense'
        );
    END IF;
END $$;

-- Create tax category enum
DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'tax_category') THEN
        CREATE TYPE tax_category AS ENUM (
            'sales_tax',
            'income_tax',
            'payroll_tax',
            'property_tax',
            'other'
        );
    END IF;
END $$;

-- Create revenue records table
CREATE TABLE IF NOT EXISTS revenue_records (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    tenant_id UUID NOT NULL REFERENCES tenants(id),
    source revenue_source NOT NULL,
    amount DECIMAL(12, 2) NOT NULL,
    currency VARCHAR(3) NOT NULL DEFAULT 'USD',
    date DATE NOT NULL,
    order_id UUID REFERENCES orders(id),
    payment_id UUID REFERENCES payments(id),
    subscription_id UUID REFERENCES subscriptions(id),
    customer_id UUID REFERENCES customers(id),
    description TEXT NOT NULL,
    tax_amount DECIMAL(12, 2),
    net_amount DECIMAL(12, 2) NOT NULL,
    metadata JSONB,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

-- Create expense records table
CREATE TABLE IF NOT EXISTS expense_records (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    tenant_id UUID NOT NULL REFERENCES tenants(id),
    category expense_category NOT NULL,
    amount DECIMAL(12, 2) NOT NULL,
    currency VARCHAR(3) NOT NULL DEFAULT 'USD',
    date DATE NOT NULL,
    description TEXT NOT NULL,
    vendor_name VARCHAR(255),
    receipt_url TEXT,
    tax_amount DECIMAL(12, 2),
    tax_deductible BOOLEAN NOT NULL DEFAULT TRUE,
    metadata JSONB,
    is_recurring BOOLEAN NOT NULL DEFAULT FALSE,
    recurring_frequency VARCHAR(20),
    next_recurrence_date DATE,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    CONSTRAINT expense_records_recurring_check CHECK (
        (is_recurring = FALSE) OR 
        (is_recurring = TRUE AND recurring_frequency IS NOT NULL AND next_recurrence_date IS NOT NULL)
    )
);

-- Create financial transactions table (unified view)
CREATE TABLE IF NOT EXISTS financial_transactions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    tenant_id UUID NOT NULL REFERENCES tenants(id),
    type transaction_type NOT NULL,
    amount DECIMAL(12, 2) NOT NULL,
    currency VARCHAR(3) NOT NULL DEFAULT 'USD',
    description TEXT NOT NULL,
    category VARCHAR(50) NOT NULL, -- Can be expense_category or revenue_source
    date DATE NOT NULL,
    order_id UUID REFERENCES orders(id),
    payment_id UUID REFERENCES payments(id),
    subscription_id UUID REFERENCES subscriptions(id),
    receipt_url TEXT,
    tax_amount DECIMAL(12, 2),
    tax_category tax_category,
    metadata JSONB,
    is_recurring BOOLEAN NOT NULL DEFAULT FALSE,
    recurring_frequency VARCHAR(20),
    next_recurrence_date DATE,
    revenue_record_id UUID REFERENCES revenue_records(id),
    expense_record_id UUID REFERENCES expense_records(id),
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    CONSTRAINT financial_transactions_type_check CHECK (
        (type = 'revenue' AND revenue_record_id IS NOT NULL AND expense_record_id IS NULL) OR
        (type = 'expense' AND expense_record_id IS NOT NULL AND revenue_record_id IS NULL)
    )
);

-- Create financial reports table
CREATE TABLE IF NOT EXISTS financial_reports (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    tenant_id UUID NOT NULL REFERENCES tenants(id),
    report_type VARCHAR(50) NOT NULL,
    period VARCHAR(20) NOT NULL,
    start_date DATE NOT NULL,
    end_date DATE NOT NULL,
    report_data JSONB NOT NULL,
    generated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    generated_by UUID REFERENCES users(id),
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

-- Add indexes for performance
CREATE INDEX IF NOT EXISTS idx_revenue_records_tenant_id ON revenue_records(tenant_id);
CREATE INDEX IF NOT EXISTS idx_revenue_records_date ON revenue_records(date);
CREATE INDEX IF NOT EXISTS idx_revenue_records_source ON revenue_records(source);
CREATE INDEX IF NOT EXISTS idx_revenue_records_order_id ON revenue_records(order_id);
CREATE INDEX IF NOT EXISTS idx_revenue_records_payment_id ON revenue_records(payment_id);
CREATE INDEX IF NOT EXISTS idx_revenue_records_customer_id ON revenue_records(customer_id);

CREATE INDEX IF NOT EXISTS idx_expense_records_tenant_id ON expense_records(tenant_id);
CREATE INDEX IF NOT EXISTS idx_expense_records_date ON expense_records(date);
CREATE INDEX IF NOT EXISTS idx_expense_records_category ON expense_records(category);
CREATE INDEX IF NOT EXISTS idx_expense_records_recurring ON expense_records(is_recurring, next_recurrence_date);

CREATE INDEX IF NOT EXISTS idx_financial_transactions_tenant_id ON financial_transactions(tenant_id);
CREATE INDEX IF NOT EXISTS idx_financial_transactions_type ON financial_transactions(type);
CREATE INDEX IF NOT EXISTS idx_financial_transactions_date ON financial_transactions(date);
CREATE INDEX IF NOT EXISTS idx_financial_transactions_category ON financial_transactions(category);
CREATE INDEX IF NOT EXISTS idx_financial_transactions_order_id ON financial_transactions(order_id);
CREATE INDEX IF NOT EXISTS idx_financial_transactions_payment_id ON financial_transactions(payment_id);

CREATE INDEX IF NOT EXISTS idx_financial_reports_tenant_id ON financial_reports(tenant_id);
CREATE INDEX IF NOT EXISTS idx_financial_reports_type_period ON financial_reports(report_type, period);
CREATE INDEX IF NOT EXISTS idx_financial_reports_date_range ON financial_reports(start_date, end_date);

-- Add updated_at triggers
CREATE OR REPLACE FUNCTION update_revenue_records_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS update_revenue_records_updated_at_trigger ON revenue_records;
CREATE TRIGGER update_revenue_records_updated_at_trigger
BEFORE UPDATE ON revenue_records
FOR EACH ROW
EXECUTE FUNCTION update_revenue_records_updated_at();

CREATE OR REPLACE FUNCTION update_expense_records_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS update_expense_records_updated_at_trigger ON expense_records;
CREATE TRIGGER update_expense_records_updated_at_trigger
BEFORE UPDATE ON expense_records
FOR EACH ROW
EXECUTE FUNCTION update_expense_records_updated_at();

CREATE OR REPLACE FUNCTION update_financial_transactions_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS update_financial_transactions_updated_at_trigger ON financial_transactions;
CREATE TRIGGER update_financial_transactions_updated_at_trigger
BEFORE UPDATE ON financial_transactions
FOR EACH ROW
EXECUTE FUNCTION update_financial_transactions_updated_at();

-- Add Row-Level Security policies
ALTER TABLE revenue_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE expense_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE financial_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE financial_reports ENABLE ROW LEVEL SECURITY;

-- Create RLS policies for revenue_records
DROP POLICY IF EXISTS revenue_records_tenant_isolation_policy ON revenue_records;
CREATE POLICY revenue_records_tenant_isolation_policy ON revenue_records
    USING (tenant_id = current_setting('app.current_tenant_id', true)::UUID);

-- Create RLS policies for expense_records
DROP POLICY IF EXISTS expense_records_tenant_isolation_policy ON expense_records;
CREATE POLICY expense_records_tenant_isolation_policy ON expense_records
    USING (tenant_id = current_setting('app.current_tenant_id', true)::UUID);

-- Create RLS policies for financial_transactions
DROP POLICY IF EXISTS financial_transactions_tenant_isolation_policy ON financial_transactions;
CREATE POLICY financial_transactions_tenant_isolation_policy ON financial_transactions
    USING (tenant_id = current_setting('app.current_tenant_id', true)::UUID);

-- Create RLS policies for financial_reports
DROP POLICY IF EXISTS financial_reports_tenant_isolation_policy ON financial_reports;
CREATE POLICY financial_reports_tenant_isolation_policy ON financial_reports
    USING (tenant_id = current_setting('app.current_tenant_id', true)::UUID);

-- Create function to automatically create revenue record from completed payments
CREATE OR REPLACE FUNCTION create_revenue_from_payment()
RETURNS TRIGGER AS $$
DECLARE
    order_customer_id UUID;
    order_description TEXT;
    net_amount DECIMAL(12, 2);
    revenue_id UUID;
BEGIN
    -- Only process completed payments
    IF NEW.status = 'completed' AND OLD.status != 'completed' THEN
        -- Calculate net amount (amount minus any fees)
        net_amount := NEW.amount;
        
        -- Handle order payments
        IF NEW.order_id IS NOT NULL THEN
            -- Get order details
            SELECT customer_id, 
                   CONCAT('Order #', SUBSTRING(id::text, 1, 8), ' - ', 
                          COALESCE(special_instructions, 'Order payment'))
            INTO order_customer_id, order_description
            FROM orders 
            WHERE id = NEW.order_id;
            
            -- Create revenue record
            INSERT INTO revenue_records (
                tenant_id, source, amount, currency, date,
                order_id, payment_id, customer_id, description,
                tax_amount, net_amount, metadata
            ) VALUES (
                NEW.tenant_id, 'order_sale', NEW.amount, NEW.currency, CURRENT_DATE,
                NEW.order_id, NEW.id, order_customer_id, order_description,
                NULL, net_amount, NEW.metadata
            ) RETURNING id INTO revenue_id;
            
        -- Handle subscription payments
        ELSIF NEW.subscription_id IS NOT NULL THEN
            -- Create revenue record for subscription
            INSERT INTO revenue_records (
                tenant_id, source, amount, currency, date,
                subscription_id, payment_id, description,
                tax_amount, net_amount, metadata
            ) VALUES (
                NEW.tenant_id, 'subscription', NEW.amount, NEW.currency, CURRENT_DATE,
                NEW.subscription_id, NEW.id, 
                CONCAT('Subscription payment - ', SUBSTRING(NEW.subscription_id::text, 1, 8)),
                NULL, net_amount, NEW.metadata
            ) RETURNING id INTO revenue_id;
        END IF;
        
        -- Create corresponding financial transaction
        IF revenue_id IS NOT NULL THEN
            INSERT INTO financial_transactions (
                tenant_id, type, amount, currency, description, category, date,
                order_id, payment_id, subscription_id, tax_amount, metadata,
                revenue_record_id
            ) VALUES (
                NEW.tenant_id, 'revenue', NEW.amount, NEW.currency, 
                COALESCE(order_description, 'Payment received'), 
                CASE 
                    WHEN NEW.order_id IS NOT NULL THEN 'order_sale'
                    WHEN NEW.subscription_id IS NOT NULL THEN 'subscription'
                    ELSE 'other'
                END,
                CURRENT_DATE, NEW.order_id, NEW.id, NEW.subscription_id,
                NULL, NEW.metadata, revenue_id
            );
        END IF;
    END IF;
    
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Create trigger to automatically create revenue records from payments
DROP TRIGGER IF EXISTS create_revenue_from_payment_trigger ON payments;
CREATE TRIGGER create_revenue_from_payment_trigger
AFTER UPDATE OF status ON payments
FOR EACH ROW
EXECUTE FUNCTION create_revenue_from_payment();

-- Create function to sync financial transactions with revenue/expense records
CREATE OR REPLACE FUNCTION sync_financial_transaction_from_revenue()
RETURNS TRIGGER AS $$
BEGIN
    IF TG_OP = 'INSERT' THEN
        -- Create financial transaction for new revenue record
        INSERT INTO financial_transactions (
            tenant_id, type, amount, currency, description, category, date,
            order_id, payment_id, subscription_id, metadata, revenue_record_id
        ) VALUES (
            NEW.tenant_id, 'revenue', NEW.amount, NEW.currency, NEW.description,
            NEW.source::text, NEW.date, NEW.order_id, NEW.payment_id, 
            NEW.subscription_id, NEW.metadata, NEW.id
        );
    ELSIF TG_OP = 'UPDATE' THEN
        -- Update corresponding financial transaction
        UPDATE financial_transactions 
        SET amount = NEW.amount,
            currency = NEW.currency,
            description = NEW.description,
            category = NEW.source::text,
            date = NEW.date,
            metadata = NEW.metadata,
            updated_at = NOW()
        WHERE revenue_record_id = NEW.id;
    ELSIF TG_OP = 'DELETE' THEN
        -- Delete corresponding financial transaction
        DELETE FROM financial_transactions WHERE revenue_record_id = OLD.id;
        RETURN OLD;
    END IF;
    
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Create triggers for revenue record sync
DROP TRIGGER IF EXISTS sync_financial_transaction_from_revenue_trigger ON revenue_records;
CREATE TRIGGER sync_financial_transaction_from_revenue_trigger
AFTER INSERT OR UPDATE OR DELETE ON revenue_records
FOR EACH ROW
EXECUTE FUNCTION sync_financial_transaction_from_revenue();

-- Create function to sync financial transactions with expense records
CREATE OR REPLACE FUNCTION sync_financial_transaction_from_expense()
RETURNS TRIGGER AS $$
BEGIN
    IF TG_OP = 'INSERT' THEN
        -- Create financial transaction for new expense record
        INSERT INTO financial_transactions (
            tenant_id, type, amount, currency, description, category, date,
            receipt_url, tax_amount, metadata, is_recurring, recurring_frequency,
            next_recurrence_date, expense_record_id
        ) VALUES (
            NEW.tenant_id, 'expense', NEW.amount, NEW.currency, NEW.description,
            NEW.category::text, NEW.date, NEW.receipt_url, NEW.tax_amount,
            NEW.metadata, NEW.is_recurring, NEW.recurring_frequency,
            NEW.next_recurrence_date, NEW.id
        );
    ELSIF TG_OP = 'UPDATE' THEN
        -- Update corresponding financial transaction
        UPDATE financial_transactions 
        SET amount = NEW.amount,
            currency = NEW.currency,
            description = NEW.description,
            category = NEW.category::text,
            date = NEW.date,
            receipt_url = NEW.receipt_url,
            tax_amount = NEW.tax_amount,
            metadata = NEW.metadata,
            is_recurring = NEW.is_recurring,
            recurring_frequency = NEW.recurring_frequency,
            next_recurrence_date = NEW.next_recurrence_date,
            updated_at = NOW()
        WHERE expense_record_id = NEW.id;
    ELSIF TG_OP = 'DELETE' THEN
        -- Delete corresponding financial transaction
        DELETE FROM financial_transactions WHERE expense_record_id = OLD.id;
        RETURN OLD;
    END IF;
    
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Create triggers for expense record sync
DROP TRIGGER IF EXISTS sync_financial_transaction_from_expense_trigger ON expense_records;
CREATE TRIGGER sync_financial_transaction_from_expense_trigger
AFTER INSERT OR UPDATE OR DELETE ON expense_records
FOR EACH ROW
EXECUTE FUNCTION sync_financial_transaction_from_expense();

-- Create function to process recurring expenses
CREATE OR REPLACE FUNCTION process_recurring_expenses()
RETURNS INTEGER AS $$
DECLARE
    expense_record RECORD;
    new_expense_id UUID;
    processed_count INTEGER := 0;
    next_date DATE;
BEGIN
    -- Find all recurring expenses that are due
    FOR expense_record IN 
        SELECT * FROM expense_records 
        WHERE is_recurring = TRUE 
        AND next_recurrence_date <= CURRENT_DATE
    LOOP
        -- Calculate next recurrence date
        CASE expense_record.recurring_frequency
            WHEN 'daily' THEN
                next_date := expense_record.next_recurrence_date + INTERVAL '1 day';
            WHEN 'weekly' THEN
                next_date := expense_record.next_recurrence_date + INTERVAL '1 week';
            WHEN 'monthly' THEN
                next_date := expense_record.next_recurrence_date + INTERVAL '1 month';
            WHEN 'yearly' THEN
                next_date := expense_record.next_recurrence_date + INTERVAL '1 year';
            ELSE
                next_date := expense_record.next_recurrence_date + INTERVAL '1 month';
        END CASE;
        
        -- Create new expense record
        INSERT INTO expense_records (
            tenant_id, category, amount, currency, date, description,
            vendor_name, tax_amount, tax_deductible, metadata,
            is_recurring, recurring_frequency, next_recurrence_date
        ) VALUES (
            expense_record.tenant_id, expense_record.category, expense_record.amount,
            expense_record.currency, CURRENT_DATE, expense_record.description,
            expense_record.vendor_name, expense_record.tax_amount, 
            expense_record.tax_deductible, expense_record.metadata,
            TRUE, expense_record.recurring_frequency, next_date
        ) RETURNING id INTO new_expense_id;
        
        -- Update the original record's next recurrence date
        UPDATE expense_records 
        SET next_recurrence_date = next_date
        WHERE id = expense_record.id;
        
        processed_count := processed_count + 1;
    END LOOP;
    
    RETURN processed_count;
END;
$$ LANGUAGE plpgsql;

-- Reset session replication role
SET session_replication_role = 'origin';