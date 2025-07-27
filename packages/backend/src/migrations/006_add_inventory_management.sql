-- Migration: Add Inventory Management System
-- Description: Creates tables and functions for inventory management

-- Create inventory_items table with tenant isolation
CREATE TABLE inventory_items (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  name VARCHAR(255) NOT NULL,
  description TEXT,
  category VARCHAR(100) NOT NULL,
  current_stock DECIMAL(10, 2) NOT NULL DEFAULT 0,
  minimum_threshold DECIMAL(10, 2) NOT NULL DEFAULT 0,
  unit VARCHAR(50) NOT NULL,
  unit_cost DECIMAL(10, 2) NOT NULL,
  supplier VARCHAR(255),
  sku VARCHAR(100),
  location VARCHAR(255),
  expiry_date TIMESTAMP WITH TIME ZONE,
  allergens JSONB NOT NULL DEFAULT '[]',
  tags JSONB NOT NULL DEFAULT '[]',
  image_url TEXT,
  last_stock_update TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

-- Create indexes for performance
CREATE INDEX idx_inventory_items_tenant_id ON inventory_items(tenant_id);
CREATE INDEX idx_inventory_items_category ON inventory_items(category);
CREATE INDEX idx_inventory_items_current_stock ON inventory_items(current_stock);
CREATE INDEX idx_inventory_items_name ON inventory_items(name);
CREATE INDEX idx_inventory_items_tags ON inventory_items USING GIN(tags);

-- Enable row-level security
ALTER TABLE inventory_items ENABLE ROW LEVEL SECURITY;

-- Create RLS policy for tenant isolation
CREATE POLICY tenant_isolation_inventory_items ON inventory_items
  USING (tenant_id = app.current_tenant_id() OR app.is_system_admin());

-- Create trigger for automatic updated_at timestamp
CREATE TRIGGER update_inventory_items_updated_at
  BEFORE UPDATE ON inventory_items
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- Create stock_movements table to track inventory changes
CREATE TABLE stock_movements (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  inventory_item_id UUID NOT NULL REFERENCES inventory_items(id) ON DELETE CASCADE,
  quantity DECIMAL(10, 2) NOT NULL,
  operation VARCHAR(10) NOT NULL CHECK (operation IN ('add', 'subtract', 'set')),
  previous_stock DECIMAL(10, 2) NOT NULL,
  new_stock DECIMAL(10, 2) NOT NULL,
  reason VARCHAR(255),
  reference VARCHAR(255),
  user_id UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

-- Create indexes for performance
CREATE INDEX idx_stock_movements_tenant_id ON stock_movements(tenant_id);
CREATE INDEX idx_stock_movements_inventory_item_id ON stock_movements(inventory_item_id);
CREATE INDEX idx_stock_movements_created_at ON stock_movements(created_at);

-- Enable row-level security
ALTER TABLE stock_movements ENABLE ROW LEVEL SECURITY;

-- Create RLS policy for tenant isolation
CREATE POLICY tenant_isolation_stock_movements ON stock_movements
  USING (tenant_id = app.current_tenant_id() OR app.is_system_admin());

-- Create function to update inventory stock
CREATE OR REPLACE FUNCTION update_inventory_stock(
  p_inventory_item_id UUID,
  p_quantity DECIMAL,
  p_operation VARCHAR,
  p_reason VARCHAR DEFAULT NULL,
  p_reference VARCHAR DEFAULT NULL,
  p_user_id UUID DEFAULT NULL
) RETURNS UUID AS $
DECLARE
  v_previous_stock DECIMAL;
  v_new_stock DECIMAL;
  v_tenant_id UUID;
  v_movement_id UUID;
BEGIN
  -- Get tenant ID from current context
  v_tenant_id := app.current_tenant_id();
  
  -- Get current stock
  SELECT current_stock, tenant_id INTO v_previous_stock, v_tenant_id
  FROM inventory_items
  WHERE id = p_inventory_item_id;
  
  -- Calculate new stock based on operation
  IF p_operation = 'add' THEN
    v_new_stock := v_previous_stock + p_quantity;
  ELSIF p_operation = 'subtract' THEN
    v_new_stock := v_previous_stock - p_quantity;
    -- Prevent negative stock
    IF v_new_stock < 0 THEN
      RAISE EXCEPTION 'Cannot reduce stock below zero. Current stock: %, Requested reduction: %', v_previous_stock, p_quantity;
    END IF;
  ELSIF p_operation = 'set' THEN
    v_new_stock := p_quantity;
    -- Prevent negative stock
    IF v_new_stock < 0 THEN
      RAISE EXCEPTION 'Cannot set stock to negative value: %', p_quantity;
    END IF;
  ELSE
    RAISE EXCEPTION 'Invalid operation: %. Must be add, subtract, or set', p_operation;
  END IF;
  
  -- Update inventory item
  UPDATE inventory_items
  SET 
    current_stock = v_new_stock,
    last_stock_update = NOW(),
    updated_at = NOW()
  WHERE id = p_inventory_item_id;
  
  -- Record stock movement
  INSERT INTO stock_movements (
    tenant_id,
    inventory_item_id,
    quantity,
    operation,
    previous_stock,
    new_stock,
    reason,
    reference,
    user_id
  ) VALUES (
    v_tenant_id,
    p_inventory_item_id,
    p_quantity,
    p_operation,
    v_previous_stock,
    v_new_stock,
    p_reason,
    p_reference,
    p_user_id
  ) RETURNING id INTO v_movement_id;
  
  RETURN v_movement_id;
END;
$ LANGUAGE plpgsql SECURITY DEFINER;

-- Create function to get low stock alerts
CREATE OR REPLACE FUNCTION get_low_stock_alerts(
  p_tenant_id UUID
) RETURNS TABLE (
  inventory_item_id UUID,
  name VARCHAR,
  current_stock DECIMAL,
  minimum_threshold DECIMAL,
  unit VARCHAR,
  deficit_amount DECIMAL,
  category VARCHAR,
  supplier VARCHAR
) AS $
BEGIN
  RETURN QUERY
  SELECT
    i.id AS inventory_item_id,
    i.name,
    i.current_stock,
    i.minimum_threshold,
    i.unit,
    (i.minimum_threshold - i.current_stock) AS deficit_amount,
    i.category,
    i.supplier
  FROM
    inventory_items i
  WHERE
    i.tenant_id = p_tenant_id
    AND i.current_stock < i.minimum_threshold
  ORDER BY
    (i.minimum_threshold - i.current_stock) / NULLIF(i.minimum_threshold, 0) DESC;
END;
$ LANGUAGE plpgsql SECURITY DEFINER;

-- Create function to check inventory availability
CREATE OR REPLACE FUNCTION check_inventory_availability(
  p_tenant_id UUID,
  p_items JSONB
) RETURNS JSONB AS $
DECLARE
  v_result JSONB;
  v_available BOOLEAN := TRUE;
  v_items JSONB := '[]'::JSONB;
  v_item JSONB;
  v_inventory_item_id UUID;
  v_required_quantity DECIMAL;
  v_available_quantity DECIMAL;
  v_name VARCHAR;
  v_unit VARCHAR;
BEGIN
  -- Process each item in the request
  FOR v_item IN SELECT * FROM jsonb_array_elements(p_items)
  LOOP
    v_inventory_item_id := (v_item->>'inventoryItemId')::UUID;
    v_required_quantity := (v_item->>'requiredQuantity')::DECIMAL;
    
    -- Get item details
    SELECT 
      name, 
      current_stock, 
      unit 
    INTO 
      v_name, 
      v_available_quantity, 
      v_unit
    FROM 
      inventory_items
    WHERE 
      id = v_inventory_item_id
      AND tenant_id = p_tenant_id;
    
    -- Check availability
    IF v_available_quantity < v_required_quantity THEN
      v_available := FALSE;
      v_items := v_items || jsonb_build_object(
        'inventoryItemId', v_inventory_item_id,
        'name', v_name,
        'available', FALSE,
        'requiredQuantity', v_required_quantity,
        'availableQuantity', v_available_quantity,
        'unit', v_unit,
        'deficitAmount', v_required_quantity - v_available_quantity
      );
    ELSE
      v_items := v_items || jsonb_build_object(
        'inventoryItemId', v_inventory_item_id,
        'name', v_name,
        'available', TRUE,
        'requiredQuantity', v_required_quantity,
        'availableQuantity', v_available_quantity,
        'unit', v_unit
      );
    END IF;
  END LOOP;
  
  -- Build result
  v_result := jsonb_build_object(
    'available', v_available,
    'items', v_items
  );
  
  RETURN v_result;
END;
$ LANGUAGE plpgsql SECURITY DEFINER;

-- Create function to generate shopping list
CREATE OR REPLACE FUNCTION generate_shopping_list(
  p_tenant_id UUID,
  p_include_upcoming_orders BOOLEAN DEFAULT TRUE
) RETURNS JSONB AS $
DECLARE
  v_items JSONB := '[]'::JSONB;
  v_total_cost DECIMAL := 0;
BEGIN
  -- Get items below threshold
  FOR i IN (
    SELECT
      i.id,
      i.name,
      i.current_stock,
      i.minimum_threshold,
      i.unit,
      i.unit_cost,
      i.supplier,
      i.category,
      GREATEST(i.minimum_threshold - i.current_stock, 0) AS suggested_order_quantity,
      CASE
        WHEN i.current_stock = 0 THEN 'high'
        WHEN i.current_stock < (i.minimum_threshold * 0.5) THEN 'medium'
        ELSE 'low'
      END AS priority
    FROM
      inventory_items i
    WHERE
      i.tenant_id = p_tenant_id
      AND i.current_stock < i.minimum_threshold
    ORDER BY
      priority DESC,
      category ASC,
      name ASC
  ) LOOP
    -- Calculate estimated cost
    v_total_cost := v_total_cost + (i.suggested_order_quantity * i.unit_cost);
    
    -- Add to items list
    v_items := v_items || jsonb_build_object(
      'inventoryItemId', i.id,
      'name', i.name,
      'currentStock', i.current_stock,
      'minimumThreshold', i.minimum_threshold,
      'suggestedOrderQuantity', i.suggested_order_quantity,
      'unit', i.unit,
      'unitCost', i.unit_cost,
      'estimatedCost', i.suggested_order_quantity * i.unit_cost,
      'supplier', i.supplier,
      'category', i.category,
      'priority', i.priority
    );
  END LOOP;
  
  -- TODO: If include_upcoming_orders is TRUE, analyze upcoming orders and add required items
  -- This would require integration with the order management system
  
  -- Build result
  RETURN jsonb_build_object(
    'items', v_items,
    'totalEstimatedCost', v_total_cost,
    'generatedAt', NOW()
  );
END;
$ LANGUAGE plpgsql SECURITY DEFINER;

-- Add full-text search capabilities to inventory_items table
ALTER TABLE inventory_items ADD COLUMN search_vector tsvector;

CREATE INDEX inventory_items_search_idx ON inventory_items USING GIN(search_vector);

-- Create function to update search vector
CREATE OR REPLACE FUNCTION update_inventory_search_vector()
RETURNS TRIGGER AS $
BEGIN
  NEW.search_vector = 
    setweight(to_tsvector('english', COALESCE(NEW.name, '')), 'A') ||
    setweight(to_tsvector('english', COALESCE(NEW.description, '')), 'B') ||
    setweight(to_tsvector('english', COALESCE(NEW.category, '')), 'A') ||
    setweight(to_tsvector('english', COALESCE(NEW.supplier, '')), 'C') ||
    setweight(to_tsvector('english', COALESCE(NEW.sku, '')), 'A') ||
    setweight(to_tsvector('english', COALESCE(NEW.location, '')), 'C');
  RETURN NEW;
END;
$ LANGUAGE plpgsql;

-- Create trigger to update search vector on insert or update
CREATE TRIGGER update_inventory_search_vector_trigger
  BEFORE INSERT OR UPDATE ON inventory_items
  FOR EACH ROW EXECUTE FUNCTION update_inventory_search_vector();