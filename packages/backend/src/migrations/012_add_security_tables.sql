-- Migration: Add security and compliance tables
-- Description: Creates tables for audit logging, security incidents, privacy compliance, and data access tracking

-- Enable Row Level Security for all new tables
SET row_security = on;

-- Audit logs table for comprehensive action logging
CREATE TABLE IF NOT EXISTS audit_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    user_id UUID REFERENCES users(id) ON DELETE SET NULL,
    action VARCHAR(100) NOT NULL,
    resource VARCHAR(100) NOT NULL,
    resource_id UUID,
    old_values JSONB,
    new_values JSONB,
    source_ip INET NOT NULL,
    user_agent TEXT,
    session_id VARCHAR(255),
    success BOOLEAN NOT NULL DEFAULT true,
    error_message TEXT,
    metadata JSONB,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

-- Indexes for audit logs
CREATE INDEX IF NOT EXISTS idx_audit_logs_tenant_id ON audit_logs(tenant_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_user_id ON audit_logs(user_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_action ON audit_logs(action);
CREATE INDEX IF NOT EXISTS idx_audit_logs_resource ON audit_logs(resource);
CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at ON audit_logs(created_at);
CREATE INDEX IF NOT EXISTS idx_audit_logs_source_ip ON audit_logs(source_ip);
CREATE INDEX IF NOT EXISTS idx_audit_logs_success ON audit_logs(success);

-- Row Level Security for audit logs
ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;
CREATE POLICY audit_logs_tenant_isolation ON audit_logs
    FOR ALL TO authenticated
    USING (tenant_id = current_setting('app.current_tenant_id')::UUID);

-- Data access logs for GDPR/CCPA compliance
CREATE TABLE IF NOT EXISTS data_access_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    resource VARCHAR(100) NOT NULL,
    resource_id UUID NOT NULL,
    access_type VARCHAR(20) NOT NULL CHECK (access_type IN ('read', 'create', 'update', 'delete', 'export')),
    fields_accessed JSONB,
    source_ip INET NOT NULL,
    user_agent TEXT,
    purpose TEXT,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

-- Indexes for data access logs
CREATE INDEX IF NOT EXISTS idx_data_access_logs_tenant_id ON data_access_logs(tenant_id);
CREATE INDEX IF NOT EXISTS idx_data_access_logs_user_id ON data_access_logs(user_id);
CREATE INDEX IF NOT EXISTS idx_data_access_logs_resource ON data_access_logs(resource);
CREATE INDEX IF NOT EXISTS idx_data_access_logs_access_type ON data_access_logs(access_type);
CREATE INDEX IF NOT EXISTS idx_data_access_logs_created_at ON data_access_logs(created_at);

-- Row Level Security for data access logs
ALTER TABLE data_access_logs ENABLE ROW LEVEL SECURITY;
CREATE POLICY data_access_logs_tenant_isolation ON data_access_logs
    FOR ALL TO authenticated
    USING (tenant_id = current_setting('app.current_tenant_id')::UUID);

-- Security incidents table
CREATE TABLE IF NOT EXISTS security_incidents (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    type VARCHAR(50) NOT NULL CHECK (type IN (
        'brute_force_attack', 'suspicious_login', 'data_breach_attempt',
        'unauthorized_access', 'sql_injection_attempt', 'xss_attempt',
        'rate_limit_exceeded', 'privilege_escalation', 'data_exfiltration',
        'malware_detected'
    )),
    severity VARCHAR(20) NOT NULL CHECK (severity IN ('low', 'medium', 'high', 'critical')),
    description TEXT NOT NULL,
    source_ip INET NOT NULL,
    user_agent TEXT,
    user_id UUID REFERENCES users(id) ON DELETE SET NULL,
    affected_resources JSONB NOT NULL DEFAULT '[]',
    detection_method VARCHAR(20) NOT NULL CHECK (detection_method IN ('automated', 'manual', 'user_report', 'third_party')),
    status VARCHAR(20) NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'investigating', 'contained', 'resolved', 'closed')),
    response_actions JSONB NOT NULL DEFAULT '[]',
    resolved_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

-- Indexes for security incidents
CREATE INDEX IF NOT EXISTS idx_security_incidents_tenant_id ON security_incidents(tenant_id);
CREATE INDEX IF NOT EXISTS idx_security_incidents_type ON security_incidents(type);
CREATE INDEX IF NOT EXISTS idx_security_incidents_severity ON security_incidents(severity);
CREATE INDEX IF NOT EXISTS idx_security_incidents_status ON security_incidents(status);
CREATE INDEX IF NOT EXISTS idx_security_incidents_source_ip ON security_incidents(source_ip);
CREATE INDEX IF NOT EXISTS idx_security_incidents_created_at ON security_incidents(created_at);

-- Row Level Security for security incidents
ALTER TABLE security_incidents ENABLE ROW LEVEL SECURITY;
CREATE POLICY security_incidents_tenant_isolation ON security_incidents
    FOR ALL TO authenticated
    USING (tenant_id = current_setting('app.current_tenant_id')::UUID);

-- Blocked IPs table
CREATE TABLE IF NOT EXISTS blocked_ips (
    ip_address INET PRIMARY KEY,
    reason TEXT NOT NULL,
    tenant_id UUID REFERENCES tenants(id) ON DELETE CASCADE,
    blocked_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    expires_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

-- Indexes for blocked IPs
CREATE INDEX IF NOT EXISTS idx_blocked_ips_tenant_id ON blocked_ips(tenant_id);
CREATE INDEX IF NOT EXISTS idx_blocked_ips_blocked_at ON blocked_ips(blocked_at);
CREATE INDEX IF NOT EXISTS idx_blocked_ips_expires_at ON blocked_ips(expires_at);

-- Consent records table for GDPR/CCPA compliance
CREATE TABLE IF NOT EXISTS consent_records (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    consent_type VARCHAR(50) NOT NULL,
    granted BOOLEAN NOT NULL,
    granted_at TIMESTAMP WITH TIME ZONE NOT NULL,
    revoked_at TIMESTAMP WITH TIME ZONE,
    ip_address INET NOT NULL,
    user_agent TEXT,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

-- Indexes for consent records
CREATE INDEX IF NOT EXISTS idx_consent_records_user_id ON consent_records(user_id);
CREATE INDEX IF NOT EXISTS idx_consent_records_tenant_id ON consent_records(tenant_id);
CREATE INDEX IF NOT EXISTS idx_consent_records_consent_type ON consent_records(consent_type);
CREATE INDEX IF NOT EXISTS idx_consent_records_granted ON consent_records(granted);
CREATE INDEX IF NOT EXISTS idx_consent_records_created_at ON consent_records(created_at);

-- Row Level Security for consent records
ALTER TABLE consent_records ENABLE ROW LEVEL SECURITY;
CREATE POLICY consent_records_tenant_isolation ON consent_records
    FOR ALL TO authenticated
    USING (tenant_id = current_setting('app.current_tenant_id')::UUID);

-- Privacy settings table
CREATE TABLE IF NOT EXISTS privacy_settings (
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    data_processing_consent BOOLEAN NOT NULL DEFAULT false,
    marketing_consent BOOLEAN NOT NULL DEFAULT false,
    analytics_consent BOOLEAN NOT NULL DEFAULT false,
    data_retention_period INTEGER NOT NULL DEFAULT 2555, -- 7 years in days
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    PRIMARY KEY (user_id, tenant_id)
);

-- Indexes for privacy settings
CREATE INDEX IF NOT EXISTS idx_privacy_settings_tenant_id ON privacy_settings(tenant_id);
CREATE INDEX IF NOT EXISTS idx_privacy_settings_updated_at ON privacy_settings(updated_at);

-- Row Level Security for privacy settings
ALTER TABLE privacy_settings ENABLE ROW LEVEL SECURITY;
CREATE POLICY privacy_settings_tenant_isolation ON privacy_settings
    FOR ALL TO authenticated
    USING (tenant_id = current_setting('app.current_tenant_id')::UUID);

-- Data retention policies table
CREATE TABLE IF NOT EXISTS data_retention_policies (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    resource_type VARCHAR(100) NOT NULL,
    retention_period_days INTEGER NOT NULL,
    auto_delete BOOLEAN NOT NULL DEFAULT false,
    legal_hold BOOLEAN NOT NULL DEFAULT false,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    UNIQUE(tenant_id, resource_type)
);

-- Indexes for data retention policies
CREATE INDEX IF NOT EXISTS idx_data_retention_policies_tenant_id ON data_retention_policies(tenant_id);
CREATE INDEX IF NOT EXISTS idx_data_retention_policies_resource_type ON data_retention_policies(resource_type);

-- Row Level Security for data retention policies
ALTER TABLE data_retention_policies ENABLE ROW LEVEL SECURITY;
CREATE POLICY data_retention_policies_tenant_isolation ON data_retention_policies
    FOR ALL TO authenticated
    USING (tenant_id = current_setting('app.current_tenant_id')::UUID);

-- Encryption keys table (for field-level encryption)
CREATE TABLE IF NOT EXISTS encryption_keys (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    key_name VARCHAR(100) NOT NULL,
    key_version INTEGER NOT NULL DEFAULT 1,
    encrypted_key TEXT NOT NULL, -- Key encrypted with master key
    algorithm VARCHAR(50) NOT NULL DEFAULT 'aes-256-gcm',
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    expires_at TIMESTAMP WITH TIME ZONE,
    UNIQUE(tenant_id, key_name, key_version)
);

-- Indexes for encryption keys
CREATE INDEX IF NOT EXISTS idx_encryption_keys_tenant_id ON encryption_keys(tenant_id);
CREATE INDEX IF NOT EXISTS idx_encryption_keys_key_name ON encryption_keys(key_name);
CREATE INDEX IF NOT EXISTS idx_encryption_keys_is_active ON encryption_keys(is_active);

-- Row Level Security for encryption keys
ALTER TABLE encryption_keys ENABLE ROW LEVEL SECURITY;
CREATE POLICY encryption_keys_tenant_isolation ON encryption_keys
    FOR ALL TO authenticated
    USING (tenant_id = current_setting('app.current_tenant_id')::UUID);

-- Add encrypted fields to existing tables
-- Add encrypted phone numbers to users table
ALTER TABLE users ADD COLUMN IF NOT EXISTS phone_encrypted TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS personal_notes_encrypted TEXT;

-- Add encrypted personal info to customers table
ALTER TABLE customers ADD COLUMN IF NOT EXISTS personal_info_encrypted TEXT;
ALTER TABLE customers ADD COLUMN IF NOT EXISTS preferences_encrypted TEXT;

-- Add encrypted payment info to payments table (metadata only, never store card details)
ALTER TABLE payments ADD COLUMN IF NOT EXISTS metadata_encrypted TEXT;

-- Create function to automatically update updated_at timestamps
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ language 'plpgsql';

-- Add triggers for updated_at columns
CREATE TRIGGER update_security_incidents_updated_at BEFORE UPDATE ON security_incidents FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
CREATE TRIGGER update_consent_records_updated_at BEFORE UPDATE ON consent_records FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
CREATE TRIGGER update_privacy_settings_updated_at BEFORE UPDATE ON privacy_settings FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
CREATE TRIGGER update_data_retention_policies_updated_at BEFORE UPDATE ON data_retention_policies FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- Insert default data retention policies
INSERT INTO data_retention_policies (tenant_id, resource_type, retention_period_days, auto_delete, legal_hold)
SELECT 
    t.id,
    'audit_logs',
    2555, -- 7 years
    false,
    true
FROM tenants t
ON CONFLICT (tenant_id, resource_type) DO NOTHING;

INSERT INTO data_retention_policies (tenant_id, resource_type, retention_period_days, auto_delete, legal_hold)
SELECT 
    t.id,
    'financial_records',
    2555, -- 7 years
    false,
    true
FROM tenants t
ON CONFLICT (tenant_id, resource_type) DO NOTHING;

INSERT INTO data_retention_policies (tenant_id, resource_type, retention_period_days, auto_delete, legal_hold)
SELECT 
    t.id,
    'customer_data',
    1095, -- 3 years
    false,
    false
FROM tenants t
ON CONFLICT (tenant_id, resource_type) DO NOTHING;

-- Create indexes for performance
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_audit_logs_tenant_created ON audit_logs(tenant_id, created_at);
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_data_access_logs_tenant_created ON data_access_logs(tenant_id, created_at);
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_security_incidents_tenant_created ON security_incidents(tenant_id, created_at);

-- Add comments for documentation
COMMENT ON TABLE audit_logs IS 'Comprehensive audit trail for all user actions and system events';
COMMENT ON TABLE data_access_logs IS 'Detailed logging of data access for GDPR/CCPA compliance';
COMMENT ON TABLE security_incidents IS 'Security incident tracking and response management';
COMMENT ON TABLE blocked_ips IS 'IP addresses blocked due to security incidents';
COMMENT ON TABLE consent_records IS 'User consent tracking for privacy compliance';
COMMENT ON TABLE privacy_settings IS 'User privacy preferences and settings';
COMMENT ON TABLE data_retention_policies IS 'Data retention policies by resource type';
COMMENT ON TABLE encryption_keys IS 'Encryption keys for field-level encryption';

-- Grant appropriate permissions
GRANT SELECT, INSERT ON audit_logs TO authenticated;
GRANT SELECT, INSERT ON data_access_logs TO authenticated;
GRANT SELECT, INSERT, UPDATE ON security_incidents TO authenticated;
GRANT SELECT, INSERT, DELETE ON blocked_ips TO authenticated;
GRANT SELECT, INSERT, UPDATE ON consent_records TO authenticated;
GRANT SELECT, INSERT, UPDATE ON privacy_settings TO authenticated;
GRANT SELECT ON data_retention_policies TO authenticated;
GRANT SELECT ON encryption_keys TO authenticated;