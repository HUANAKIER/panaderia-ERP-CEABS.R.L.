-- Migration: Add monitoring and backup management tables
-- Description: Creates tables for backup metadata, restore points, and monitoring data

-- Create backup metadata table
CREATE TABLE IF NOT EXISTS backup_metadata (
    id VARCHAR(255) PRIMARY KEY,
    filename VARCHAR(500) NOT NULL,
    size BIGINT NOT NULL DEFAULT 0,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    type VARCHAR(50) NOT NULL CHECK (type IN ('full', 'incremental')),
    status VARCHAR(50) NOT NULL CHECK (status IN ('completed', 'failed', 'in_progress')),
    location VARCHAR(50) NOT NULL CHECK (location IN ('local', 's3', 'both')),
    checksum VARCHAR(255) NOT NULL DEFAULT '',
    description TEXT DEFAULT '',
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

-- Create restore points table
CREATE TABLE IF NOT EXISTS restore_points (
    id VARCHAR(255) PRIMARY KEY,
    timestamp TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    description TEXT NOT NULL,
    backup_id VARCHAR(255) NOT NULL REFERENCES backup_metadata(id),
    tenant_id UUID REFERENCES tenants(id),
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

-- Create monitoring metrics table (for persistent storage of metrics)
CREATE TABLE IF NOT EXISTS monitoring_metrics (
    id SERIAL PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    value DOUBLE PRECISION NOT NULL,
    timestamp TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    tags JSONB DEFAULT '{}',
    tenant_id UUID REFERENCES tenants(id)
);

-- Create alert rules table
CREATE TABLE IF NOT EXISTS alert_rules (
    id VARCHAR(255) PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    metric VARCHAR(255) NOT NULL,
    condition VARCHAR(10) NOT NULL CHECK (condition IN ('gt', 'lt', 'eq')),
    threshold DOUBLE PRECISION NOT NULL,
    duration INTEGER NOT NULL DEFAULT 60,
    enabled BOOLEAN NOT NULL DEFAULT true,
    tenant_id UUID REFERENCES tenants(id),
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

-- Create alert incidents table
CREATE TABLE IF NOT EXISTS alert_incidents (
    id SERIAL PRIMARY KEY,
    alert_rule_id VARCHAR(255) NOT NULL REFERENCES alert_rules(id),
    triggered_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    resolved_at TIMESTAMP WITH TIME ZONE,
    status VARCHAR(50) NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'resolved', 'acknowledged')),
    trigger_value DOUBLE PRECISION NOT NULL,
    tenant_id UUID REFERENCES tenants(id),
    metadata JSONB DEFAULT '{}'
);

-- Create system health log table
CREATE TABLE IF NOT EXISTS system_health_log (
    id SERIAL PRIMARY KEY,
    timestamp TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    status VARCHAR(50) NOT NULL CHECK (status IN ('healthy', 'degraded', 'unhealthy')),
    checks JSONB NOT NULL DEFAULT '{}',
    response_time INTEGER NOT NULL DEFAULT 0,
    version VARCHAR(100),
    uptime BIGINT
);

-- Create indexes for performance
CREATE INDEX IF NOT EXISTS idx_backup_metadata_created_at ON backup_metadata(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_backup_metadata_status ON backup_metadata(status);
CREATE INDEX IF NOT EXISTS idx_backup_metadata_type ON backup_metadata(type);

CREATE INDEX IF NOT EXISTS idx_restore_points_timestamp ON restore_points(timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_restore_points_backup_id ON restore_points(backup_id);
CREATE INDEX IF NOT EXISTS idx_restore_points_tenant_id ON restore_points(tenant_id);

CREATE INDEX IF NOT EXISTS idx_monitoring_metrics_name ON monitoring_metrics(name);
CREATE INDEX IF NOT EXISTS idx_monitoring_metrics_timestamp ON monitoring_metrics(timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_monitoring_metrics_tenant_id ON monitoring_metrics(tenant_id);
CREATE INDEX IF NOT EXISTS idx_monitoring_metrics_name_timestamp ON monitoring_metrics(name, timestamp DESC);

CREATE INDEX IF NOT EXISTS idx_alert_rules_enabled ON alert_rules(enabled) WHERE enabled = true;
CREATE INDEX IF NOT EXISTS idx_alert_rules_metric ON alert_rules(metric);
CREATE INDEX IF NOT EXISTS idx_alert_rules_tenant_id ON alert_rules(tenant_id);

CREATE INDEX IF NOT EXISTS idx_alert_incidents_status ON alert_incidents(status);
CREATE INDEX IF NOT EXISTS idx_alert_incidents_triggered_at ON alert_incidents(triggered_at DESC);
CREATE INDEX IF NOT EXISTS idx_alert_incidents_alert_rule_id ON alert_incidents(alert_rule_id);
CREATE INDEX IF NOT EXISTS idx_alert_incidents_tenant_id ON alert_incidents(tenant_id);

CREATE INDEX IF NOT EXISTS idx_system_health_log_timestamp ON system_health_log(timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_system_health_log_status ON system_health_log(status);

-- Create triggers for updated_at timestamps
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ language 'plpgsql';

CREATE TRIGGER update_backup_metadata_updated_at 
    BEFORE UPDATE ON backup_metadata 
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_alert_rules_updated_at 
    BEFORE UPDATE ON alert_rules 
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- Insert default alert rules
INSERT INTO alert_rules (id, name, metric, condition, threshold, duration, enabled) VALUES
('default-high-memory', 'High Memory Usage', 'system.memory.heap_used_percent', 'gt', 85.0, 300, true),
('default-high-error-rate', 'High Error Rate', 'errors.http_5xx', 'gt', 10.0, 60, true),
('default-slow-response', 'Slow Response Time', 'performance.http_request', 'gt', 2000.0, 120, true),
('default-database-slow', 'Slow Database Queries', 'performance.database_query', 'gt', 1000.0, 60, true),
('default-disk-space-low', 'Low Disk Space', 'system.disk.free_percent', 'lt', 20.0, 300, true)
ON CONFLICT (id) DO NOTHING;

-- Create a view for backup summary
CREATE OR REPLACE VIEW backup_summary AS
SELECT 
    COUNT(*) as total_backups,
    COUNT(*) FILTER (WHERE status = 'completed') as successful_backups,
    COUNT(*) FILTER (WHERE status = 'failed') as failed_backups,
    COUNT(*) FILTER (WHERE status = 'in_progress') as in_progress_backups,
    COALESCE(SUM(size) FILTER (WHERE status = 'completed'), 0) as total_backup_size,
    MAX(created_at) FILTER (WHERE status = 'completed') as last_successful_backup,
    AVG(size) FILTER (WHERE status = 'completed') as average_backup_size
FROM backup_metadata;

-- Create a view for monitoring summary
CREATE OR REPLACE VIEW monitoring_summary AS
SELECT 
    name as metric_name,
    COUNT(*) as data_points,
    AVG(value) as average_value,
    MIN(value) as min_value,
    MAX(value) as max_value,
    MAX(timestamp) as last_recorded,
    COUNT(DISTINCT tenant_id) as tenant_count
FROM monitoring_metrics
WHERE timestamp >= NOW() - INTERVAL '24 hours'
GROUP BY name
ORDER BY last_recorded DESC;

-- Grant permissions (adjust as needed for your user roles)
-- GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO bakery_app_user;
-- GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO bakery_app_user;
-- GRANT SELECT ON backup_summary, monitoring_summary TO bakery_app_user;