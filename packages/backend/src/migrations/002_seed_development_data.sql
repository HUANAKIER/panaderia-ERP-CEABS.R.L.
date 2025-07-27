-- Migration: Seed Development Data
-- Description: Adds initial data for development environment

-- Insert demo tenants
INSERT INTO tenants (id, name, subdomain, is_active, subscription_id, settings, contact_email, contact_phone, address)
VALUES 
  (
    '11111111-1111-1111-1111-111111111111', 
    'Sweet Delights Bakery', 
    'sweet-delights', 
    TRUE, 
    'sub_basic_001', 
    '{
      "timezone": "America/New_York",
      "dateFormat": "MM/dd/yyyy",
      "currencyCode": "USD",
      "language": "en-US",
      "theme": "light",
      "features": {
        "crm": true,
        "inventory": true,
        "recipes": true,
        "orders": true,
        "financials": false,
        "production": false,
        "ai": false
      }
    }',
    'owner@sweetdelights.example',
    '(555) 123-4567',
    '{"street": "123 Main St", "city": "Bakersville", "state": "NY", "postalCode": "10001", "country": "USA"}'
  ),
  (
    '22222222-2222-2222-2222-222222222222', 
    'Artisan Bread Co', 
    'artisan-bread', 
    TRUE, 
    'sub_premium_001', 
    '{
      "timezone": "America/Los_Angeles",
      "dateFormat": "MM/dd/yyyy",
      "currencyCode": "USD",
      "language": "en-US",
      "theme": "dark",
      "features": {
        "crm": true,
        "inventory": true,
        "recipes": true,
        "orders": true,
        "financials": true,
        "production": true,
        "ai": true
      }
    }',
    'owner@artisanbread.example',
    '(555) 987-6543',
    '{"street": "456 Baker Avenue", "city": "San Francisco", "state": "CA", "postalCode": "94110", "country": "USA"}'
  );

-- Insert demo users with password 'Password123!' (bcrypt hash)
INSERT INTO users (id, tenant_id, email, password_hash, first_name, last_name, role, permissions, last_login_at, is_active)
VALUES 
  (
    'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
    '11111111-1111-1111-1111-111111111111',
    'owner@sweetdelights.example',
    '$2b$10$3euPcmQFCiblsZeEu5s7p.9wVdLBPA8PHQyXcDjYFVkhI5/DxZzr2',
    'Sarah',
    'Johnson',
    'owner',
    '[
      {"resource": "users", "actions": ["create", "read", "update", "delete"]},
      {"resource": "customers", "actions": ["create", "read", "update", "delete"]},
      {"resource": "recipes", "actions": ["create", "read", "update", "delete"]},
      {"resource": "inventory", "actions": ["create", "read", "update", "delete"]},
      {"resource": "orders", "actions": ["create", "read", "update", "delete"]}
    ]',
    NOW(),
    TRUE
  ),
  (
    'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',
    '11111111-1111-1111-1111-111111111111',
    'manager@sweetdelights.example',
    '$2b$10$3euPcmQFCiblsZeEu5s7p.9wVdLBPA8PHQyXcDjYFVkhI5/DxZzr2',
    'Mike',
    'Williams',
    'manager',
    '[
      {"resource": "customers", "actions": ["create", "read", "update"]},
      {"resource": "recipes", "actions": ["read", "update"]},
      {"resource": "inventory", "actions": ["read", "update"]},
      {"resource": "orders", "actions": ["create", "read", "update"]}
    ]',
    NOW(),
    TRUE
  ),
  (
    'cccccccc-cccc-cccc-cccc-cccccccccccc',
    '22222222-2222-2222-2222-222222222222',
    'owner@artisanbread.example',
    '$2b$10$3euPcmQFCiblsZeEu5s7p.9wVdLBPA8PHQyXcDjYFVkhI5/DxZzr2',
    'David',
    'Miller',
    'owner',
    '[
      {"resource": "users", "actions": ["create", "read", "update", "delete"]},
      {"resource": "customers", "actions": ["create", "read", "update", "delete"]},
      {"resource": "recipes", "actions": ["create", "read", "update", "delete"]},
      {"resource": "inventory", "actions": ["create", "read", "update", "delete"]},
      {"resource": "orders", "actions": ["create", "read", "update", "delete"]},
      {"resource": "financials", "actions": ["create", "read", "update", "delete"]},
      {"resource": "production", "actions": ["create", "read", "update", "delete"]}
    ]',
    NOW(),
    TRUE
  );

-- Insert demo customers
INSERT INTO customers (id, tenant_id, personal_info, preferences, allergies)
VALUES 
  (
    'dddddddd-dddd-dddd-dddd-dddddddddddd',
    '11111111-1111-1111-1111-111111111111',
    '{
      "firstName": "John",
      "lastName": "Smith",
      "email": "john.smith@example.com",
      "phone": "(555) 111-2222",
      "address": {
        "street": "789 Oak St",
        "city": "Bakersville",
        "state": "NY",
        "postalCode": "10001",
        "country": "USA"
      }
    }',
    '{
      "preferredContactMethod": "email",
      "favoriteProducts": ["Chocolate Cake", "Sourdough Bread"],
      "specialDates": [
        {"type": "birthday", "date": "1980-05-15"},
        {"type": "anniversary", "date": "2010-09-22"}
      ]
    }',
    '[
      {"name": "Peanuts", "severity": "high"},
      {"name": "Shellfish", "severity": "medium"}
    ]'
  ),
  (
    'eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee',
    '11111111-1111-1111-1111-111111111111',
    '{
      "firstName": "Emily",
      "lastName": "Jones",
      "email": "emily.jones@example.com",
      "phone": "(555) 333-4444",
      "address": {
        "street": "101 Pine Ave",
        "city": "Bakersville",
        "state": "NY",
        "postalCode": "10002",
        "country": "USA"
      }
    }',
    '{
      "preferredContactMethod": "phone",
      "favoriteProducts": ["Croissant", "Baguette"],
      "specialDates": [
        {"type": "birthday", "date": "1992-11-08"}
      ]
    }',
    '[
      {"name": "Gluten", "severity": "high"}
    ]'
  ),
  (
    'ffffffff-ffff-ffff-ffff-ffffffffffff',
    '22222222-2222-2222-2222-222222222222',
    '{
      "firstName": "Robert",
      "lastName": "Chen",
      "email": "robert.chen@example.com",
      "phone": "(555) 555-6666",
      "address": {
        "street": "202 Cedar Blvd",
        "city": "San Francisco",
        "state": "CA",
        "postalCode": "94110",
        "country": "USA"
      }
    }',
    '{
      "preferredContactMethod": "email",
      "favoriteProducts": ["Sourdough Bread", "Olive Loaf"],
      "specialDates": []
    }',
    '[]'
  );

-- Insert demo inventory items
INSERT INTO inventory_items (id, tenant_id, name, category, current_stock, minimum_threshold, unit, unit_cost)
VALUES 
  (
    'gggggggg-gggg-gggg-gggg-gggggggggggg',
    '11111111-1111-1111-1111-111111111111',
    'All-Purpose Flour',
    'Dry Goods',
    50.0,
    10.0,
    'kg',
    1.20
  ),
  (
    'hhhhhhhh-hhhh-hhhh-hhhh-hhhhhhhhhhhh',
    '11111111-1111-1111-1111-111111111111',
    'Granulated Sugar',
    'Dry Goods',
    25.0,
    5.0,
    'kg',
    2.50
  ),
  (
    'iiiiiiii-iiii-iiii-iiii-iiiiiiiiiiii',
    '11111111-1111-1111-1111-111111111111',
    'Butter',
    'Dairy',
    15.0,
    3.0,
    'kg',
    8.75
  ),
  (
    'jjjjjjjj-jjjj-jjjj-jjjj-jjjjjjjjjjjj',
    '22222222-2222-2222-2222-222222222222',
    'Organic Bread Flour',
    'Dry Goods',
    100.0,
    20.0,
    'kg',
    2.80
  ),
  (
    'kkkkkkkk-kkkk-kkkk-kkkk-kkkkkkkkkkkk',
    '22222222-2222-2222-2222-222222222222',
    'Sea Salt',
    'Dry Goods',
    5.0,
    1.0,
    'kg',
    4.50
  );

-- Insert demo recipes
INSERT INTO recipes (id, tenant_id, name, instructions, yield, prep_time_minutes, cost_per_unit, allergens)
VALUES 
  (
    'llllllll-llll-llll-llll-llllllllllll',
    '11111111-1111-1111-1111-111111111111',
    'Chocolate Chip Cookies',
    '1. Cream butter and sugar\n2. Add eggs and vanilla\n3. Mix in dry ingredients\n4. Fold in chocolate chips\n5. Bake at 350°F for 12 minutes',
    24,
    45,
    0.75,
    '["gluten", "dairy", "eggs"]'
  ),
  (
    'mmmmmmmm-mmmm-mmmm-mmmm-mmmmmmmmmmmm',
    '11111111-1111-1111-1111-111111111111',
    'Vanilla Cake',
    '1. Cream butter and sugar\n2. Add eggs and vanilla\n3. Alternate adding dry ingredients and milk\n4. Bake at 350°F for 30 minutes\n5. Cool and frost',
    12,
    90,
    2.50,
    '["gluten", "dairy", "eggs"]'
  ),
  (
    'nnnnnnnn-nnnn-nnnn-nnnn-nnnnnnnnnnnn',
    '22222222-2222-2222-2222-222222222222',
    'Artisan Sourdough Bread',
    '1. Mix starter, flour, and water\n2. Autolyse for 30 minutes\n3. Add salt\n4. Perform stretch and folds\n5. Bulk ferment for 4 hours\n6. Shape and proof\n7. Bake at 450°F with steam',
    2,
    480,
    3.25,
    '["gluten"]'
  );

-- Insert recipe ingredients
INSERT INTO recipe_ingredients (recipe_id, inventory_item_id, quantity, unit)
VALUES 
  (
    'llllllll-llll-llll-llll-llllllllllll',
    'gggggggg-gggg-gggg-gggg-gggggggggggg',
    0.5,
    'kg'
  ),
  (
    'llllllll-llll-llll-llll-llllllllllll',
    'hhhhhhhh-hhhh-hhhh-hhhh-hhhhhhhhhhhh',
    0.3,
    'kg'
  ),
  (
    'llllllll-llll-llll-llll-llllllllllll',
    'iiiiiiii-iiii-iiii-iiii-iiiiiiiiiiii',
    0.25,
    'kg'
  ),
  (
    'mmmmmmmm-mmmm-mmmm-mmmm-mmmmmmmmmmmm',
    'gggggggg-gggg-gggg-gggg-gggggggggggg',
    0.75,
    'kg'
  ),
  (
    'mmmmmmmm-mmmm-mmmm-mmmm-mmmmmmmmmmmm',
    'hhhhhhhh-hhhh-hhhh-hhhh-hhhhhhhhhhhh',
    0.5,
    'kg'
  ),
  (
    'mmmmmmmm-mmmm-mmmm-mmmm-mmmmmmmmmmmm',
    'iiiiiiii-iiii-iiii-iiii-iiiiiiiiiiii',
    0.3,
    'kg'
  ),
  (
    'nnnnnnnn-nnnn-nnnn-nnnn-nnnnnnnnnnnn',
    'jjjjjjjj-jjjj-jjjj-jjjj-jjjjjjjjjjjj',
    1.0,
    'kg'
  ),
  (
    'nnnnnnnn-nnnn-nnnn-nnnn-nnnnnnnnnnnn',
    'kkkkkkkk-kkkk-kkkk-kkkk-kkkkkkkkkkkk',
    0.02,
    'kg'
  );

-- Insert demo orders
INSERT INTO orders (id, tenant_id, customer_id, status, total_amount, delivery_date, special_instructions, payment_status)
VALUES 
  (
    'oooooooo-oooo-oooo-oooo-oooooooooooo',
    '11111111-1111-1111-1111-111111111111',
    'dddddddd-dddd-dddd-dddd-dddddddddddd',
    'confirmed',
    45.00,
    NOW() + INTERVAL '2 days',
    'Please write "Happy Birthday" on the cake',
    'paid'
  ),
  (
    'pppppppp-pppp-pppp-pppp-pppppppppppp',
    '11111111-1111-1111-1111-111111111111',
    'eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee',
    'pending',
    18.50,
    NOW() + INTERVAL '3 days',
    'Gluten-free options only',
    'pending'
  ),
  (
    'qqqqqqqq-qqqq-qqqq-qqqq-qqqqqqqqqqqq',
    '22222222-2222-2222-2222-222222222222',
    'ffffffff-ffff-ffff-ffff-ffffffffffff',
    'in_production',
    32.75,
    NOW() + INTERVAL '1 day',
    NULL,
    'paid'
  );

-- Insert order items
INSERT INTO order_items (order_id, recipe_id, quantity, unit_price, total_price)
VALUES 
  (
    'oooooooo-oooo-oooo-oooo-oooooooooooo',
    'mmmmmmmm-mmmm-mmmm-mmmm-mmmmmmmmmmmm',
    1,
    35.00,
    35.00
  ),
  (
    'oooooooo-oooo-oooo-oooo-oooooooooooo',
    'llllllll-llll-llll-llll-llllllllllll',
    12,
    0.85,
    10.00
  ),
  (
    'pppppppp-pppp-pppp-pppp-pppppppppppp',
    'llllllll-llll-llll-llll-llllllllllll',
    24,
    0.75,
    18.50
  ),
  (
    'qqqqqqqq-qqqq-qqqq-qqqq-qqqqqqqqqqqq',
    'nnnnnnnn-nnnn-nnnn-nnnn-nnnnnnnnnnnn',
    2,
    16.25,
    32.75
  );