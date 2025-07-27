-- Migration: Add production planning and scheduling system
-- This migration creates tables for production scheduling, capacity management, and conflict tracking

-- Production capacity configuration table
CREATE TABLE production_capacities (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    name VARCHAR(255) NOT NULL,
    description TEXT,
    max_capacity_per_hour DECIMAL(10,2) NOT NULL DEFAULT 1.0,
    unit VARCHAR(50) NOT NULL DEFAULT 'batches', -- 'hours', 'batches', 'items'
    working_hours JSONB NOT NULL DEFAULT '{}',
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Production schedules table
CREATE TABLE production_schedules (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    order_id UUID NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    recipe_id UUID NOT NULL REFERENCES recipes(id) ON DELETE CASCADE,
    recipe_name VARCHAR(255) NOT NULL,
    quantity DECIMAL(10,2) NOT NULL,
    status VARCHAR(50) NOT NULL DEFAULT 'planned', -- 'planned', 'in_progress', 'completed', 'delayed', 'cancelled'
    priority VARCHAR(50) NOT NULL DEFAULT 'normal', -- 'low', 'normal', 'high', 'urgent'
    scheduled_start_time TIMESTAMP WITH TIME ZONE NOT NULL,
    scheduled_end_time TIMESTAMP WITH TIME ZONE NOT NULL,
    actual_start_time TIMESTAMP WITH TIME ZONE,
    actual_end_time TIMESTAMP WITH TIME ZONE,
    estimated_duration INTEGER NOT NULL, -- in minutes
    actual_duration INTEGER, -- in minutes
    assigned_user_id UUID REFERENCES users(id) ON DELETE SET NULL,
    assigned_user_name VARCHAR(255),
    notes TEXT,
    delivery_date TIMESTAMP WITH TIME ZONE NOT NULL,
    customer_name VARCHAR(255),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Production ingredient allocations table
CREATE TABLE production_ingredients (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    production_schedule_id UUID NOT NULL REFERENCES production_schedules(id) ON DELETE CASCADE,
    inventory_item_id UUID NOT NULL REFERENCES inventory_items(id) ON DELETE CASCADE,
    inventory_item_name VARCHAR(255) NOT NULL,
    required_quantity DECIMAL(10,2) NOT NULL,
    allocated_quantity DECIMAL(10,2) NOT NULL DEFAULT 0,
    unit VARCHAR(50) NOT NULL,
    is_allocated BOOLEAN NOT NULL DEFAULT false,
    allocation_timestamp TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Production conflicts table
CREATE TABLE production_conflicts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    production_schedule_id UUID NOT NULL REFERENCES production_schedules(id) ON DELETE CASCADE,
    type VARCHAR(50) NOT NULL, -- 'capacity_exceeded', 'ingredient_shortage', 'delivery_deadline', 'resource_conflict'
    severity VARCHAR(50) NOT NULL DEFAULT 'medium', -- 'low', 'medium', 'high', 'critical'
    description TEXT NOT NULL,
    suggested_resolution TEXT,
    is_resolved BOOLEAN NOT NULL DEFAULT false,
    resolved_at TIMESTAMP WITH TIME ZONE,
    resolved_by UUID REFERENCES users(id) ON DELETE SET NULL,
    resolved_notes TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Create indexes for better performance
CREATE INDEX idx_production_capacities_tenant_id ON production_capacities(tenant_id);
CREATE INDEX idx_production_capacities_active ON production_capacities(tenant_id, is_active);

CREATE INDEX idx_production_schedules_tenant_id ON production_schedules(tenant_id);
CREATE INDEX idx_production_schedules_order_id ON production_schedules(order_id);
CREATE INDEX idx_production_schedules_recipe_id ON production_schedules(recipe_id);
CREATE INDEX idx_production_schedules_status ON production_schedules(tenant_id, status);
CREATE INDEX idx_production_schedules_priority ON production_schedules(tenant_id, priority);
CREATE INDEX idx_production_schedules_assigned_user ON production_schedules(assigned_user_id);
CREATE INDEX idx_production_schedules_scheduled_time ON production_schedules(tenant_id, scheduled_start_time, scheduled_end_time);
CREATE INDEX idx_production_schedules_delivery_date ON production_schedules(tenant_id, delivery_date);

CREATE INDEX idx_production_ingredients_schedule_id ON production_ingredients(production_schedule_id);
CREATE INDEX idx_production_ingredients_inventory_item ON production_ingredients(inventory_item_id);
CREATE INDEX idx_production_ingredients_allocated ON production_ingredients(production_schedule_id, is_allocated);

CREATE INDEX idx_production_conflicts_schedule_id ON production_conflicts(production_schedule_id);
CREATE INDEX idx_production_conflicts_type ON production_conflicts(type);
CREATE INDEX idx_production_conflicts_severity ON production_conflicts(severity);
CREATE INDEX idx_production_conflicts_resolved ON production_conflicts(is_resolved);

-- Add row-level security policies for multi-tenancy
ALTER TABLE production_capacities ENABLE ROW LEVEL SECURITY;
ALTER TABLE production_schedules ENABLE ROW LEVEL SECURITY;
ALTER TABLE production_ingredients ENABLE ROW LEVEL SECURITY;
ALTER TABLE production_conflicts ENABLE ROW LEVEL SECURITY;

-- Production capacities policies
CREATE POLICY production_capacities_tenant_isolation ON production_capacities
    USING (tenant_id = current_setting('app.current_tenant_id')::uuid);

-- Production schedules policies
CREATE POLICY production_schedules_tenant_isolation ON production_schedules
    USING (tenant_id = current_setting('app.current_tenant_id')::uuid);

-- Production ingredients policies (inherit tenant from production schedule)
CREATE POLICY production_ingredients_tenant_isolation ON production_ingredients
    USING (EXISTS (
        SELECT 1 FROM production_schedules ps 
        WHERE ps.id = production_ingredients.production_schedule_id 
        AND ps.tenant_id = current_setting('app.current_tenant_id')::uuid
    ));

-- Production conflicts policies (inherit tenant from production schedule)
CREATE POLICY production_conflicts_tenant_isolation ON production_conflicts
    USING (EXISTS (
        SELECT 1 FROM production_schedules ps 
        WHERE ps.id = production_conflicts.production_schedule_id 
        AND ps.tenant_id = current_setting('app.current_tenant_id')::uuid
    ));

-- Add triggers for updated_at timestamps
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$$ language 'plpgsql';

CREATE TRIGGER update_production_capacities_updated_at 
    BEFORE UPDATE ON production_capacities 
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_production_schedules_updated_at 
    BEFORE UPDATE ON production_schedules 
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_production_ingredients_updated_at 
    BEFORE UPDATE ON production_ingredients 
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_production_conflicts_updated_at 
    BEFORE UPDATE ON production_conflicts 
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- Insert default production capacity for existing tenants
INSERT INTO production_capacities (tenant_id, name, description, max_capacity_per_hour, unit, working_hours)
SELECT 
    id as tenant_id,
    'Default Bakery Capacity' as name,
    'Default production capacity for bakery operations' as description,
    8.0 as max_capacity_per_hour,
    'batches' as unit,
    '{
        "monday": {"isWorkingDay": true, "startTime": "08:00", "endTime": "17:00", "breaks": [{"startTime": "12:00", "endTime": "13:00", "description": "Lunch break"}]},
        "tuesday": {"isWorkingDay": true, "startTime": "08:00", "endTime": "17:00", "breaks": [{"startTime": "12:00", "endTime": "13:00", "description": "Lunch break"}]},
        "wednesday": {"isWorkingDay": true, "startTime": "08:00", "endTime": "17:00", "breaks": [{"startTime": "12:00", "endTime": "13:00", "description": "Lunch break"}]},
        "thursday": {"isWorkingDay": true, "startTime": "08:00", "endTime": "17:00", "breaks": [{"startTime": "12:00", "endTime": "13:00", "description": "Lunch break"}]},
        "friday": {"isWorkingDay": true, "startTime": "08:00", "endTime": "17:00", "breaks": [{"startTime": "12:00", "endTime": "13:00", "description": "Lunch break"}]},
        "saturday": {"isWorkingDay": true, "startTime": "09:00", "endTime": "15:00", "breaks": []},
        "sunday": {"isWorkingDay": false}
    }'::jsonb as working_hours
FROM tenants
WHERE NOT EXISTS (
    SELECT 1 FROM production_capacities pc WHERE pc.tenant_id = tenants.id
);

-- Add comments for documentation
COMMENT ON TABLE production_capacities IS 'Production capacity configuration for each tenant';
COMMENT ON TABLE production_schedules IS 'Production schedules for orders and recipes';
COMMENT ON TABLE production_ingredients IS 'Ingredient allocations for production schedules';
COMMENT ON TABLE production_conflicts IS 'Production scheduling conflicts and their resolutions';

COMMENT ON COLUMN production_schedules.estimated_duration IS 'Estimated production duration in minutes';
COMMENT ON COLUMN production_schedules.actual_duration IS 'Actual production duration in minutes';
COMMENT ON COLUMN production_ingredients.required_quantity IS 'Required quantity of ingredient for production';
COMMENT ON COLUMN production_ingredients.allocated_quantity IS 'Allocated quantity from inventory';
COMMENT ON COLUMN production_conflicts.type IS 'Type of conflict: capacity_exceeded, ingredient_shortage, delivery_deadline, resource_conflict';
COMMENT ON COLUMN production_conflicts.severity IS 'Conflict severity: low, medium, high, critical';