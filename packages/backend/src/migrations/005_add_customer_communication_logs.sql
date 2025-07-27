-- Migration: Add Customer Communication Logs
-- Description: Creates tables and functions for customer communication logging

-- Create communication_logs table with tenant isolation
CREATE TABLE communication_logs (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  customer_id UUID NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  type VARCHAR(50) NOT NULL CHECK (type IN ('email', 'phone', 'sms', 'in_person', 'other')),
  direction VARCHAR(20) NOT NULL CHECK (direction IN ('inbound', 'outbound')),
  subject VARCHAR(255),
  content TEXT NOT NULL,
  timestamp TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
  user_id UUID REFERENCES users(id) ON DELETE SET NULL,
  metadata JSONB,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

-- Create indexes for performance
CREATE INDEX idx_communication_logs_tenant_id ON communication_logs(tenant_id);
CREATE INDEX idx_communication_logs_customer_id ON communication_logs(customer_id);
CREATE INDEX idx_communication_logs_timestamp ON communication_logs(timestamp);
CREATE INDEX idx_communication_logs_type ON communication_logs(type);

-- Enable row-level security
ALTER TABLE communication_logs ENABLE ROW LEVEL SECURITY;

-- Create RLS policy for tenant isolation
CREATE POLICY tenant_isolation_communication_logs ON communication_logs
  USING (tenant_id = app.current_tenant_id() OR app.is_system_admin());

-- Create trigger for automatic updated_at timestamp
CREATE TRIGGER update_communication_logs_updated_at
  BEFORE UPDATE ON communication_logs
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- Create function to get customer communication logs
CREATE OR REPLACE FUNCTION get_customer_communication_logs(
  p_customer_id UUID,
  p_limit INTEGER DEFAULT 100,
  p_offset INTEGER DEFAULT 0
) RETURNS TABLE (
  id UUID,
  customer_id UUID,
  type VARCHAR(50),
  direction VARCHAR(20),
  subject VARCHAR(255),
  content TEXT,
  timestamp TIMESTAMP WITH TIME ZONE,
  user_id UUID,
  metadata JSONB,
  created_at TIMESTAMP WITH TIME ZONE,
  updated_at TIMESTAMP WITH TIME ZONE
) AS $
BEGIN
  RETURN QUERY
  SELECT
    cl.id,
    cl.customer_id,
    cl.type,
    cl.direction,
    cl.subject,
    cl.content,
    cl.timestamp,
    cl.user_id,
    cl.metadata,
    cl.created_at,
    cl.updated_at
  FROM
    communication_logs cl
  WHERE
    cl.customer_id = p_customer_id
    AND cl.tenant_id = app.current_tenant_id()
  ORDER BY
    cl.timestamp DESC
  LIMIT p_limit
  OFFSET p_offset;
END;
$ LANGUAGE plpgsql SECURITY DEFINER;

-- Add full-text search capabilities to customers table
ALTER TABLE customers ADD COLUMN search_vector tsvector;

CREATE INDEX customers_search_idx ON customers USING GIN(search_vector);

-- Create function to update search vector
CREATE OR REPLACE FUNCTION update_customer_search_vector()
RETURNS TRIGGER AS $
BEGIN
  NEW.search_vector = 
    setweight(to_tsvector('english', COALESCE((NEW.personal_info->>'firstName')::text, '')), 'A') ||
    setweight(to_tsvector('english', COALESCE((NEW.personal_info->>'lastName')::text, '')), 'A') ||
    setweight(to_tsvector('english', COALESCE((NEW.personal_info->>'email')::text, '')), 'B') ||
    setweight(to_tsvector('english', COALESCE((NEW.personal_info->>'phone')::text, '')), 'B') ||
    setweight(to_tsvector('english', COALESCE((NEW.personal_info->'address'->>'street')::text, '')), 'C') ||
    setweight(to_tsvector('english', COALESCE((NEW.personal_info->'address'->>'city')::text, '')), 'C') ||
    setweight(to_tsvector('english', COALESCE((NEW.preferences->>'notes')::text, '')), 'D');
  RETURN NEW;
END;
$ LANGUAGE plpgsql;

-- Create trigger to update search vector on insert or update
CREATE TRIGGER update_customer_search_vector_trigger
  BEFORE INSERT OR UPDATE ON customers
  FOR EACH ROW EXECUTE FUNCTION update_customer_search_vector();

-- Update existing customers to populate search vector
UPDATE customers SET updated_at = NOW();