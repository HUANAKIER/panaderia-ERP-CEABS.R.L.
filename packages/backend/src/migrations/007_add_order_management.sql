-- Migration: Add Order Management System
-- Description: Creates tables for order management including orders, order items, and order status history

-- Enable Row-Level Security
SET session_replication_role = 'replica';

-- Create order status enum type
DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'order_status') THEN
        CREATE TYPE order_status AS ENUM (
            'pending',
            'confirmed',
            'in-production',
            'ready',
            'delivered',
            'cancelled'
        );
    END IF;
END $$;

-- Create payment status enum type
DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'payment_status') THEN
        CREATE TYPE payment_status AS ENUM (
            'pending',
            'paid',
            'partially-paid',
            'refunded',
            'failed'
        );
    END IF;
END $$;

-- Create orders table
CREATE TABLE IF NOT EXISTS orders (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    tenant_id UUID NOT NULL REFERENCES tenants(id),
    customer_id UUID NOT NULL REFERENCES customers(id),
    status order_status NOT NULL DEFAULT 'pending',
    total_amount DECIMAL(10, 2) NOT NULL DEFAULT 0,
    delivery_date TIMESTAMP WITH TIME ZONE NOT NULL,
    special_instructions TEXT,
    payment_status payment_status NOT NULL DEFAULT 'pending',
    payment_details JSONB,
    is_custom_order BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

-- Create order items table
CREATE TABLE IF NOT EXISTS order_items (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    order_id UUID NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    recipe_id UUID REFERENCES recipes(id),
    name VARCHAR(255) NOT NULL,
    quantity DECIMAL(10, 2) NOT NULL,
    unit_price DECIMAL(10, 2) NOT NULL,
    total_price DECIMAL(10, 2) NOT NULL,
    notes TEXT,
    is_custom BOOLEAN NOT NULL DEFAULT FALSE,
    custom_specifications TEXT,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

-- Create order status history table
CREATE TABLE IF NOT EXISTS order_status_history (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    order_id UUID NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    status order_status NOT NULL,
    timestamp TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    notes TEXT,
    user_id UUID REFERENCES users(id)
);

-- Add indexes
CREATE INDEX IF NOT EXISTS idx_orders_tenant_id ON orders(tenant_id);
CREATE INDEX IF NOT EXISTS idx_orders_customer_id ON orders(customer_id);
CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status);
CREATE INDEX IF NOT EXISTS idx_orders_delivery_date ON orders(delivery_date);
CREATE INDEX IF NOT EXISTS idx_orders_payment_status ON orders(payment_status);
CREATE INDEX IF NOT EXISTS idx_order_items_order_id ON order_items(order_id);
CREATE INDEX IF NOT EXISTS idx_order_items_recipe_id ON order_items(recipe_id);
CREATE INDEX IF NOT EXISTS idx_order_status_history_order_id ON order_status_history(order_id);

-- Add updated_at trigger for orders
CREATE OR REPLACE FUNCTION update_orders_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS update_orders_updated_at_trigger ON orders;
CREATE TRIGGER update_orders_updated_at_trigger
BEFORE UPDATE ON orders
FOR EACH ROW
EXECUTE FUNCTION update_orders_updated_at();

-- Add updated_at trigger for order_items
CREATE OR REPLACE FUNCTION update_order_items_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS update_order_items_updated_at_trigger ON order_items;
CREATE TRIGGER update_order_items_updated_at_trigger
BEFORE UPDATE ON order_items
FOR EACH ROW
EXECUTE FUNCTION update_order_items_updated_at();

-- Add Row-Level Security policies
ALTER TABLE orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE order_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE order_status_history ENABLE ROW LEVEL SECURITY;

-- Create RLS policies for orders
DROP POLICY IF EXISTS orders_tenant_isolation_policy ON orders;
CREATE POLICY orders_tenant_isolation_policy ON orders
    USING (tenant_id = current_setting('app.current_tenant_id', true)::UUID);

-- Create RLS policies for order_items (through order_id)
DROP POLICY IF EXISTS order_items_tenant_isolation_policy ON order_items;
CREATE POLICY order_items_tenant_isolation_policy ON order_items
    USING (order_id IN (SELECT id FROM orders WHERE tenant_id = current_setting('app.current_tenant_id', true)::UUID));

-- Create RLS policies for order_status_history (through order_id)
DROP POLICY IF EXISTS order_status_history_tenant_isolation_policy ON order_status_history;
CREATE POLICY order_status_history_tenant_isolation_policy ON order_status_history
    USING (order_id IN (SELECT id FROM orders WHERE tenant_id = current_setting('app.current_tenant_id', true)::UUID));

-- Create function to check inventory availability for an order
CREATE OR REPLACE FUNCTION check_inventory_availability(
    p_tenant_id UUID,
    p_items JSONB
)
RETURNS JSONB AS $$
DECLARE
    v_result JSONB;
    v_missing_items JSONB := '[]';
    v_recipe_id UUID;
    v_quantity DECIMAL;
    v_inventory_item_id UUID;
    v_recipe_quantity DECIMAL;
    v_current_stock DECIMAL;
    v_name VARCHAR;
    v_required DECIMAL;
    v_available DECIMAL;
    v_deficit DECIMAL;
    v_item RECORD;
    v_ingredient RECORD;
    v_required_quantities JSONB := '{}';
BEGIN
    -- Set tenant context
    PERFORM set_config('app.current_tenant_id', p_tenant_id::TEXT, true);
    
    -- Process each recipe item
    FOR v_item IN SELECT * FROM jsonb_array_elements(p_items)
    LOOP
        v_recipe_id := (v_item.value->>'recipeId')::UUID;
        v_quantity := (v_item.value->>'quantity')::DECIMAL;
        
        -- Get all ingredients for this recipe
        FOR v_ingredient IN 
            SELECT 
                ri.inventory_item_id,
                ri.quantity as recipe_quantity,
                i.name,
                i.current_stock
            FROM 
                recipe_ingredients ri
            JOIN 
                inventory_items i ON ri.inventory_item_id = i.id
            WHERE 
                ri.recipe_id = v_recipe_id
        LOOP
            v_inventory_item_id := v_ingredient.inventory_item_id;
            v_recipe_quantity := v_ingredient.recipe_quantity;
            v_name := v_ingredient.name;
            v_current_stock := v_ingredient.current_stock;
            
            -- Calculate required quantity
            v_required := v_recipe_quantity * v_quantity;
            
            -- Update required quantities
            IF v_required_quantities ? v_inventory_item_id::TEXT THEN
                v_required_quantities := jsonb_set(
                    v_required_quantities,
                    ARRAY[v_inventory_item_id::TEXT, 'required'],
                    to_jsonb((v_required_quantities->>v_inventory_item_id::TEXT->>'required')::DECIMAL + v_required)
                );
            ELSE
                v_required_quantities := jsonb_set(
                    v_required_quantities,
                    ARRAY[v_inventory_item_id::TEXT],
                    jsonb_build_object(
                        'name', v_name,
                        'required', v_required,
                        'available', v_current_stock
                    ),
                    true
                );
            END IF;
        END LOOP;
    END LOOP;
    
    -- Check for missing items
    FOR v_inventory_item_id IN SELECT jsonb_object_keys(v_required_quantities)
    LOOP
        v_required := (v_required_quantities->v_inventory_item_id->>'required')::DECIMAL;
        v_available := (v_required_quantities->v_inventory_item_id->>'available')::DECIMAL;
        v_name := v_required_quantities->v_inventory_item_id->>'name';
        
        IF v_required > v_available THEN
            v_deficit := v_required - v_available;
            v_missing_items := v_missing_items || jsonb_build_object(
                'inventoryItemId', v_inventory_item_id,
                'name', v_name,
                'required', v_required,
                'available', v_available,
                'deficit', v_deficit
            );
        END IF;
    END LOOP;
    
    -- Build result
    IF jsonb_array_length(v_missing_items) > 0 THEN
        v_result := jsonb_build_object(
            'available', false,
            'missingItems', v_missing_items
        );
    ELSE
        v_result := jsonb_build_object(
            'available', true
        );
    END IF;
    
    RETURN v_result;
END;
$$ LANGUAGE plpgsql;

-- Reset session replication role
SET session_replication_role = 'origin';