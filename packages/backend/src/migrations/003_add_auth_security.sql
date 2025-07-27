-- Migration: Add Authentication Security Features
-- Description: Adds tables and columns for enhanced authentication security

-- Add failed_login_attempts table to track login attempts
CREATE TABLE failed_login_attempts (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  email VARCHAR(255) NOT NULL,
  ip_address VARCHAR(45),
  attempt_time TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
  success BOOLEAN NOT NULL DEFAULT FALSE
);

-- Add account_lockouts table to track locked accounts
CREATE TABLE account_lockouts (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  email VARCHAR(255) NOT NULL,
  locked_until TIMESTAMP WITH TIME ZONE NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

-- Add password_reset_tokens table to store password reset tokens
CREATE TABLE password_reset_tokens (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token VARCHAR(255) NOT NULL,
  expires_at TIMESTAMP WITH TIME ZONE NOT NULL,
  used BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

-- Add refresh_tokens table to store refresh tokens
CREATE TABLE refresh_tokens (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token VARCHAR(255) NOT NULL,
  expires_at TIMESTAMP WITH TIME ZONE NOT NULL,
  revoked BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

-- Add last_password_change column to users table
ALTER TABLE users ADD COLUMN last_password_change TIMESTAMP WITH TIME ZONE;

-- Add password_reset_required column to users table
ALTER TABLE users ADD COLUMN password_reset_required BOOLEAN NOT NULL DEFAULT FALSE;

-- Add two_factor_enabled column to users table
ALTER TABLE users ADD COLUMN two_factor_enabled BOOLEAN NOT NULL DEFAULT FALSE;

-- Add two_factor_secret column to users table
ALTER TABLE users ADD COLUMN two_factor_secret VARCHAR(255);

-- Create indexes for performance
CREATE INDEX idx_failed_login_attempts_tenant_email ON failed_login_attempts(tenant_id, email);
CREATE INDEX idx_failed_login_attempts_ip ON failed_login_attempts(ip_address);
CREATE INDEX idx_account_lockouts_tenant_email ON account_lockouts(tenant_id, email);
CREATE INDEX idx_password_reset_tokens_user ON password_reset_tokens(user_id);
CREATE INDEX idx_refresh_tokens_user ON refresh_tokens(user_id);
CREATE INDEX idx_refresh_tokens_token ON refresh_tokens(token);

-- Enable row-level security on new tables
ALTER TABLE failed_login_attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE account_lockouts ENABLE ROW LEVEL SECURITY;
ALTER TABLE password_reset_tokens ENABLE ROW LEVEL SECURITY;
ALTER TABLE refresh_tokens ENABLE ROW LEVEL SECURITY;

-- Create RLS policies for tenant isolation
CREATE POLICY tenant_isolation_failed_login_attempts ON failed_login_attempts
  USING (tenant_id = app.current_tenant_id() OR app.is_system_admin());

CREATE POLICY tenant_isolation_account_lockouts ON account_lockouts
  USING (tenant_id = app.current_tenant_id() OR app.is_system_admin());

-- Create triggers for automatic updated_at timestamp
CREATE TRIGGER update_refresh_tokens_updated_at
  BEFORE UPDATE ON refresh_tokens
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- Function to clean up expired tokens
CREATE OR REPLACE FUNCTION cleanup_expired_tokens()
RETURNS void AS $
BEGIN
  -- Delete expired password reset tokens
  DELETE FROM password_reset_tokens WHERE expires_at < NOW();
  
  -- Delete expired refresh tokens
  DELETE FROM refresh_tokens WHERE expires_at < NOW();
  
  -- Delete old account lockouts
  DELETE FROM account_lockouts WHERE locked_until < NOW();
  
  -- Delete old failed login attempts (older than 30 days)
  DELETE FROM failed_login_attempts WHERE attempt_time < NOW() - INTERVAL '30 days';
END;
$ LANGUAGE plpgsql;