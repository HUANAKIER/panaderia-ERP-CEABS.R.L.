-- Migration: Create AI Analytics Tables
-- Description: Create tables for storing AI analytics results and insights

-- Sales Analysis Table
CREATE TABLE IF NOT EXISTS ai_sales_analysis (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL,
    analysis_type VARCHAR(50) NOT NULL,
    period_start TIMESTAMP WITH TIME ZONE NOT NULL,
    period_end TIMESTAMP WITH TIME ZONE NOT NULL,
    total_revenue DECIMAL(12,2) NOT NULL,
    total_orders INTEGER NOT NULL,
    average_order_value DECIMAL(10,2) NOT NULL,
    trend_data JSONB NOT NULL,
    peak_periods JSONB,
    seasonal_patterns JSONB,
    insights JSONB,
    recommendations JSONB,
    confidence_score DECIMAL(3,2),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Demand Forecast Table
CREATE TABLE IF NOT EXISTS ai_demand_forecast (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL,
    product_id UUID,
    product_name VARCHAR(255),
    forecast_type VARCHAR(50) NOT NULL,
    forecast_date TIMESTAMP WITH TIME ZONE NOT NULL,
    forecast_horizon_days INTEGER NOT NULL,
    predicted_demand DECIMAL(10,2) NOT NULL,
    predicted_revenue DECIMAL(12,2),
    confidence_interval_lower DECIMAL(10,2),
    confidence_interval_upper DECIMAL(10,2),
    model_version VARCHAR(50) NOT NULL,
    model_accuracy DECIMAL(3,2),
    feature_importance JSONB,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL,
    is_active BOOLEAN DEFAULT TRUE NOT NULL
);

-- Customer Insights Table
CREATE TABLE IF NOT EXISTS ai_customer_insights (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL,
    customer_id UUID,
    insight_type VARCHAR(50) NOT NULL,
    analysis_period_start TIMESTAMP WITH TIME ZONE NOT NULL,
    analysis_period_end TIMESTAMP WITH TIME ZONE NOT NULL,
    purchase_frequency DECIMAL(5,2),
    average_order_value DECIMAL(10,2),
    lifetime_value DECIMAL(12,2),
    churn_probability DECIMAL(3,2),
    preferred_products JSONB,
    purchase_patterns JSONB,
    seasonal_preferences JSONB,
    product_recommendations JSONB,
    marketing_recommendations JSONB,
    confidence_score DECIMAL(3,2),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Inventory Optimization Table
CREATE TABLE IF NOT EXISTS ai_inventory_optimization (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL,
    inventory_item_id UUID NOT NULL,
    item_name VARCHAR(255) NOT NULL,
    current_stock DECIMAL(10,2) NOT NULL,
    recommended_stock_level DECIMAL(10,2) NOT NULL,
    reorder_point DECIMAL(10,2) NOT NULL,
    optimal_order_quantity DECIMAL(10,2) NOT NULL,
    predicted_consumption_rate DECIMAL(10,2) NOT NULL,
    stockout_probability DECIMAL(3,2),
    carrying_cost_impact DECIMAL(10,2),
    analysis_date TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL,
    forecast_horizon_days INTEGER NOT NULL,
    model_version VARCHAR(50) NOT NULL,
    confidence_score DECIMAL(3,2),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL,
    is_active BOOLEAN DEFAULT TRUE NOT NULL
);

-- Anomaly Detection Table
CREATE TABLE IF NOT EXISTS ai_anomaly_detection (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL,
    anomaly_type VARCHAR(50) NOT NULL,
    entity_type VARCHAR(50),
    entity_id UUID,
    detected_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL,
    anomaly_score DECIMAL(3,2) NOT NULL,
    severity VARCHAR(20) NOT NULL CHECK (severity IN ('low', 'medium', 'high', 'critical')),
    expected_value DECIMAL(12,2),
    actual_value DECIMAL(12,2),
    deviation_percentage DECIMAL(5,2),
    description TEXT NOT NULL,
    potential_causes JSONB,
    recommended_actions JSONB,
    status VARCHAR(20) DEFAULT 'open' NOT NULL CHECK (status IN ('open', 'investigating', 'resolved', 'false_positive')),
    resolved_at TIMESTAMP WITH TIME ZONE,
    resolution_notes TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Create Indexes for Performance

-- Sales Analysis Indexes
CREATE INDEX IF NOT EXISTS idx_sales_analysis_tenant_period 
ON ai_sales_analysis (tenant_id, period_start, period_end);

CREATE INDEX IF NOT EXISTS idx_sales_analysis_type 
ON ai_sales_analysis (tenant_id, analysis_type);

CREATE INDEX IF NOT EXISTS idx_sales_analysis_created_at 
ON ai_sales_analysis (tenant_id, created_at DESC);

-- Demand Forecast Indexes
CREATE INDEX IF NOT EXISTS idx_demand_forecast_tenant_date 
ON ai_demand_forecast (tenant_id, forecast_date);

CREATE INDEX IF NOT EXISTS idx_demand_forecast_product 
ON ai_demand_forecast (tenant_id, product_id, forecast_date);

CREATE INDEX IF NOT EXISTS idx_demand_forecast_active 
ON ai_demand_forecast (tenant_id, is_active, forecast_date);

-- Customer Insights Indexes
CREATE INDEX IF NOT EXISTS idx_customer_insights_tenant_customer 
ON ai_customer_insights (tenant_id, customer_id);

CREATE INDEX IF NOT EXISTS idx_customer_insights_type 
ON ai_customer_insights (tenant_id, insight_type);

CREATE INDEX IF NOT EXISTS idx_customer_insights_period 
ON ai_customer_insights (tenant_id, analysis_period_start, analysis_period_end);

-- Inventory Optimization Indexes
CREATE INDEX IF NOT EXISTS idx_inventory_opt_tenant_item 
ON ai_inventory_optimization (tenant_id, inventory_item_id);

CREATE INDEX IF NOT EXISTS idx_inventory_opt_date 
ON ai_inventory_optimization (tenant_id, analysis_date);

CREATE INDEX IF NOT EXISTS idx_inventory_opt_active 
ON ai_inventory_optimization (tenant_id, is_active, analysis_date);

-- Anomaly Detection Indexes
CREATE INDEX IF NOT EXISTS idx_anomaly_tenant_type 
ON ai_anomaly_detection (tenant_id, anomaly_type);

CREATE INDEX IF NOT EXISTS idx_anomaly_severity 
ON ai_anomaly_detection (tenant_id, severity, status);

CREATE INDEX IF NOT EXISTS idx_anomaly_detected_at 
ON ai_anomaly_detection (tenant_id, detected_at DESC);

CREATE INDEX IF NOT EXISTS idx_anomaly_status 
ON ai_anomaly_detection (tenant_id, status, detected_at DESC);

-- Create trigger to update updated_at timestamp
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$$ language 'plpgsql';

-- Apply triggers to tables with updated_at columns
CREATE TRIGGER update_ai_sales_analysis_updated_at 
    BEFORE UPDATE ON ai_sales_analysis 
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_ai_customer_insights_updated_at 
    BEFORE UPDATE ON ai_customer_insights 
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_ai_anomaly_detection_updated_at 
    BEFORE UPDATE ON ai_anomaly_detection 
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- Production Schedules Table
CREATE TABLE IF NOT EXISTS ai_production_schedules (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL,
    schedule_date TIMESTAMP WITH TIME ZONE NOT NULL,
    optimization_objective VARCHAR(50) NOT NULL,
    total_production_time DECIMAL(8,2) NOT NULL,
    equipment_utilization JSONB NOT NULL,
    staff_utilization DECIMAL(3,2) NOT NULL,
    estimated_completion TIMESTAMP WITH TIME ZONE NOT NULL,
    optimization_score DECIMAL(5,2) NOT NULL,
    scheduled_tasks JSONB NOT NULL,
    conflicts JSONB,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL,
    is_active BOOLEAN DEFAULT TRUE NOT NULL
);

-- Seasonal Patterns Table
CREATE TABLE IF NOT EXISTS ai_seasonal_patterns (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL,
    pattern_type VARCHAR(50) NOT NULL,
    data_type VARCHAR(50) NOT NULL,
    analysis_period_start TIMESTAMP WITH TIME ZONE NOT NULL,
    analysis_period_end TIMESTAMP WITH TIME ZONE NOT NULL,
    pattern_data JSONB NOT NULL,
    confidence_score DECIMAL(3,2) NOT NULL,
    trend_direction VARCHAR(20) NOT NULL CHECK (trend_direction IN ('increasing', 'decreasing', 'stable')),
    peak_periods JSONB,
    recommendations JSONB,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    is_active BOOLEAN DEFAULT TRUE NOT NULL
);

-- Cash Flow Predictions Table
CREATE TABLE IF NOT EXISTS ai_cashflow_predictions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL,
    prediction_date TIMESTAMP WITH TIME ZONE NOT NULL,
    prediction_horizon_days INTEGER NOT NULL,
    predicted_inflow DECIMAL(12,2) NOT NULL,
    predicted_outflow DECIMAL(12,2) NOT NULL,
    net_cash_flow DECIMAL(12,2) NOT NULL,
    confidence_interval_lower DECIMAL(12,2) NOT NULL,
    confidence_interval_upper DECIMAL(12,2) NOT NULL,
    key_drivers JSONB,
    risk_factors JSONB,
    recommendations JSONB,
    model_version VARCHAR(50) NOT NULL,
    prediction_accuracy DECIMAL(3,2),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL,
    is_active BOOLEAN DEFAULT TRUE NOT NULL
);

-- Production Schedules Indexes
CREATE INDEX IF NOT EXISTS idx_production_schedule_tenant_date 
ON ai_production_schedules (tenant_id, schedule_date);

CREATE INDEX IF NOT EXISTS idx_production_schedule_active 
ON ai_production_schedules (tenant_id, is_active);

CREATE INDEX IF NOT EXISTS idx_production_schedule_objective 
ON ai_production_schedules (tenant_id, optimization_objective, schedule_date);

-- Seasonal Patterns Indexes
CREATE INDEX IF NOT EXISTS idx_seasonal_pattern_tenant_type 
ON ai_seasonal_patterns (tenant_id, pattern_type, data_type);

CREATE INDEX IF NOT EXISTS idx_seasonal_pattern_period 
ON ai_seasonal_patterns (tenant_id, analysis_period_start, analysis_period_end);

CREATE INDEX IF NOT EXISTS idx_seasonal_pattern_active 
ON ai_seasonal_patterns (tenant_id, is_active, pattern_type);

-- Cash Flow Predictions Indexes
CREATE INDEX IF NOT EXISTS idx_cashflow_prediction_tenant_date 
ON ai_cashflow_predictions (tenant_id, prediction_date);

CREATE INDEX IF NOT EXISTS idx_cashflow_prediction_active 
ON ai_cashflow_predictions (tenant_id, is_active);

CREATE INDEX IF NOT EXISTS idx_cashflow_prediction_horizon 
ON ai_cashflow_predictions (tenant_id, prediction_horizon_days, prediction_date);

-- Apply triggers to new tables with updated_at columns
CREATE TRIGGER update_ai_seasonal_patterns_updated_at 
    BEFORE UPDATE ON ai_seasonal_patterns 
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- Add comments for documentation
COMMENT ON TABLE ai_sales_analysis IS 'Stores AI-generated sales trend analysis results';
COMMENT ON TABLE ai_demand_forecast IS 'Stores demand predictions and forecasts';
COMMENT ON TABLE ai_customer_insights IS 'Stores customer behavior insights and recommendations';
COMMENT ON TABLE ai_inventory_optimization IS 'Stores inventory optimization recommendations';
COMMENT ON TABLE ai_anomaly_detection IS 'Stores detected anomalies and alerts';
COMMENT ON TABLE ai_production_schedules IS 'Stores optimized production schedules and capacity planning';
COMMENT ON TABLE ai_seasonal_patterns IS 'Stores detected seasonal patterns in business data';
COMMENT ON TABLE ai_cashflow_predictions IS 'Stores cash flow predictions and financial forecasts';

-- Grant permissions (adjust as needed for your setup)
-- GRANT SELECT, INSERT, UPDATE, DELETE ON ai_sales_analysis TO ai_service_user;
-- GRANT SELECT, INSERT, UPDATE, DELETE ON ai_demand_forecast TO ai_service_user;
-- GRANT SELECT, INSERT, UPDATE, DELETE ON ai_customer_insights TO ai_service_user;
-- GRANT SELECT, INSERT, UPDATE, DELETE ON ai_inventory_optimization TO ai_service_user;
-- GRANT SELECT, INSERT, UPDATE, DELETE ON ai_anomaly_detection TO ai_service_user;