-- Migration: Add notification system
-- Description: Creates tables for notifications, templates, and user preferences

-- Create notification templates table
CREATE TABLE notification_templates (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    name VARCHAR(255) NOT NULL,
    type VARCHAR(50) NOT NULL,
    subject TEXT NOT NULL,
    html_content TEXT NOT NULL,
    text_content TEXT NOT NULL,
    variables JSONB DEFAULT '[]'::jsonb,
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(tenant_id, name, type)
);

-- Create notifications table
CREATE TABLE notifications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    user_id UUID REFERENCES users(id) ON DELETE SET NULL,
    type VARCHAR(50) NOT NULL,
    channel VARCHAR(20) NOT NULL,
    recipient VARCHAR(255) NOT NULL,
    subject TEXT NOT NULL,
    content TEXT NOT NULL,
    status VARCHAR(20) DEFAULT 'pending',
    scheduled_at TIMESTAMP WITH TIME ZONE,
    sent_at TIMESTAMP WITH TIME ZONE,
    failure_reason TEXT,
    retry_count INTEGER DEFAULT 0,
    max_retries INTEGER DEFAULT 3,
    metadata JSONB DEFAULT '{}'::jsonb,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Create notification preferences table
CREATE TABLE notification_preferences (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    email_notifications BOOLEAN DEFAULT true,
    sms_notifications BOOLEAN DEFAULT false,
    push_notifications BOOLEAN DEFAULT true,
    low_stock_alerts BOOLEAN DEFAULT true,
    order_updates BOOLEAN DEFAULT true,
    promotional_emails BOOLEAN DEFAULT true,
    system_notifications BOOLEAN DEFAULT true,
    frequency VARCHAR(20) DEFAULT 'immediate',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(tenant_id, user_id)
);

-- Create indexes for performance
CREATE INDEX idx_notification_templates_tenant_type ON notification_templates(tenant_id, type);
CREATE INDEX idx_notification_templates_active ON notification_templates(tenant_id, is_active);

CREATE INDEX idx_notifications_tenant_status ON notifications(tenant_id, status);
CREATE INDEX idx_notifications_scheduled ON notifications(scheduled_at) WHERE status = 'scheduled';
CREATE INDEX idx_notifications_type ON notifications(tenant_id, type);
CREATE INDEX idx_notifications_recipient ON notifications(tenant_id, recipient);
CREATE INDEX idx_notifications_created_at ON notifications(created_at);

CREATE INDEX idx_notification_preferences_tenant_user ON notification_preferences(tenant_id, user_id);

-- Add row-level security policies
ALTER TABLE notification_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE notification_preferences ENABLE ROW LEVEL SECURITY;

-- Policies for notification_templates
CREATE POLICY notification_templates_tenant_isolation ON notification_templates
    FOR ALL USING (tenant_id = current_setting('app.current_tenant_id')::uuid);

-- Policies for notifications
CREATE POLICY notifications_tenant_isolation ON notifications
    FOR ALL USING (tenant_id = current_setting('app.current_tenant_id')::uuid);

-- Policies for notification_preferences
CREATE POLICY notification_preferences_tenant_isolation ON notification_preferences
    FOR ALL USING (tenant_id = current_setting('app.current_tenant_id')::uuid);

-- Create updated_at trigger function if it doesn't exist
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$$ language 'plpgsql';

-- Add updated_at triggers
CREATE TRIGGER update_notification_templates_updated_at
    BEFORE UPDATE ON notification_templates
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_notifications_updated_at
    BEFORE UPDATE ON notifications
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_notification_preferences_updated_at
    BEFORE UPDATE ON notification_preferences
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- Insert default notification templates
INSERT INTO notification_templates (tenant_id, name, type, subject, html_content, text_content, variables) VALUES
-- Order confirmation template
((SELECT id FROM tenants LIMIT 1), 'Order Confirmation', 'order_confirmation', 
 'Order Confirmation - {{orderNumber}}',
 '<h2>Thank you for your order!</h2>
  <p>Dear {{customerName}},</p>
  <p>We have received your order <strong>{{orderNumber}}</strong> and it is being processed.</p>
  <h3>Order Details:</h3>
  <ul>
  {{#orderItems}}
    <li>{{name}} - Quantity: {{quantity}} - Price: {{price}}</li>
  {{/orderItems}}
  </ul>
  <p><strong>Total: {{orderTotal}}</strong></p>
  <p>Delivery Date: {{deliveryDate}}</p>
  <p>Delivery Address: {{deliveryAddress}}</p>
  <p>Thank you for choosing {{businessName}}!</p>',
 'Thank you for your order!
  
  Dear {{customerName}},
  
  We have received your order {{orderNumber}} and it is being processed.
  
  Order Details:
  {{#orderItems}}
  - {{name}} - Quantity: {{quantity}} - Price: {{price}}
  {{/orderItems}}
  
  Total: {{orderTotal}}
  Delivery Date: {{deliveryDate}}
  Delivery Address: {{deliveryAddress}}
  
  Thank you for choosing {{businessName}}!',
 '["customerName", "orderNumber", "orderItems", "orderTotal", "deliveryDate", "deliveryAddress", "businessName"]'::jsonb),

-- Order status update template
((SELECT id FROM tenants LIMIT 1), 'Order Status Update', 'order_status_update',
 'Order Update - {{orderNumber}}',
 '<h2>Order Status Update</h2>
  <p>Dear {{customerName}},</p>
  <p>Your order <strong>{{orderNumber}}</strong> status has been updated to: <strong>{{orderStatus}}</strong></p>
  <p>{{statusMessage}}</p>
  <p>Thank you for your patience!</p>
  <p>Best regards,<br>{{businessName}}</p>',
 'Order Status Update
  
  Dear {{customerName}},
  
  Your order {{orderNumber}} status has been updated to: {{orderStatus}}
  
  {{statusMessage}}
  
  Thank you for your patience!
  
  Best regards,
  {{businessName}}',
 '["customerName", "orderNumber", "orderStatus", "statusMessage", "businessName"]'::jsonb),

-- Low stock alert template
((SELECT id FROM tenants LIMIT 1), 'Low Stock Alert', 'low_stock_alert',
 'Low Stock Alert - {{inventoryItem}}',
 '<h2>Low Stock Alert</h2>
  <p>The inventory item <strong>{{inventoryItem}}</strong> is running low.</p>
  <p>Current Stock: {{currentStock}}</p>
  <p>Minimum Threshold: {{minimumThreshold}}</p>
  <p>Please restock as soon as possible to avoid disruptions.</p>',
 'Low Stock Alert
  
  The inventory item {{inventoryItem}} is running low.
  
  Current Stock: {{currentStock}}
  Minimum Threshold: {{minimumThreshold}}
  
  Please restock as soon as possible to avoid disruptions.',
 '["inventoryItem", "currentStock", "minimumThreshold"]'::jsonb),

-- Delivery reminder template
((SELECT id FROM tenants LIMIT 1), 'Delivery Reminder', 'delivery_reminder',
 'Delivery Reminder - {{orderNumber}}',
 '<h2>Delivery Reminder</h2>
  <p>Dear {{customerName}},</p>
  <p>This is a friendly reminder that your order <strong>{{orderNumber}}</strong> is scheduled for delivery tomorrow.</p>
  <p>Delivery Date: {{deliveryDate}}</p>
  <p>Delivery Address: {{deliveryAddress}}</p>
  <p>Please ensure someone is available to receive your order.</p>
  <p>Thank you for choosing {{businessName}}!</p>',
 'Delivery Reminder
  
  Dear {{customerName}},
  
  This is a friendly reminder that your order {{orderNumber}} is scheduled for delivery tomorrow.
  
  Delivery Date: {{deliveryDate}}
  Delivery Address: {{deliveryAddress}}
  
  Please ensure someone is available to receive your order.
  
  Thank you for choosing {{businessName}}!',
 '["customerName", "orderNumber", "deliveryDate", "deliveryAddress", "businessName"]'::jsonb),

-- Production reminder template
((SELECT id FROM tenants LIMIT 1), 'Production Reminder', 'production_reminder',
 'Production Reminder - {{orderCount}} Orders Due',
 '<h2>Production Reminder</h2>
  <p>You have <strong>{{orderCount}}</strong> orders that need to be produced for {{productionDate}}.</p>
  <h3>Orders:</h3>
  <ul>
  {{#orders}}
    <li>{{orderNumber}} - {{customerName}} (Delivery: {{deliveryDate}})</li>
  {{/orders}}
  </ul>
  <p>Please ensure production is scheduled accordingly.</p>',
 'Production Reminder
  
  You have {{orderCount}} orders that need to be produced for {{productionDate}}.
  
  Orders:
  {{#orders}}
  - {{orderNumber}} - {{customerName}} (Delivery: {{deliveryDate}})
  {{/orders}}
  
  Please ensure production is scheduled accordingly.',
 '["orderCount", "productionDate", "orders"]'::jsonb);

-- Note: The tenant_id in the INSERT statements above uses a placeholder.
-- In a real migration, you would either:
-- 1. Insert templates for each existing tenant
-- 2. Create templates when tenants are created
-- 3. Have a system tenant for default templates