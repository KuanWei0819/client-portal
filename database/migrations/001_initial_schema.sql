-- Migration: Initial schema setup
-- This file contains the complete initial schema for the client portal

-- Include the main schema
\i ../schema.sql

-- Insert some sample data for development
INSERT INTO customers (netsuite_id, email, first_name, last_name, company_name, oauth_provider, oauth_subject_id) VALUES
    ('NS001', 'john.doe@example.com', 'John', 'Doe', 'Acme Corp', 'google', 'google_12345'),
    ('NS002', 'jane.smith@example.com', 'Jane', 'Smith', 'Tech Solutions', 'microsoft', 'microsoft_67890'),
    ('NS003', 'bob.wilson@example.com', 'Bob', 'Wilson', 'Wilson Industries', 'google', 'google_11111');

-- Sample orders
INSERT INTO orders (netsuite_order_id, customer_id, order_number, order_date, status, total_amount) VALUES
    ('ORD001', (SELECT id FROM customers WHERE email = 'john.doe@example.com'), 'ORD-2024-001', '2024-01-15 10:30:00', 'shipped', 1250.50),
    ('ORD002', (SELECT id FROM customers WHERE email = 'jane.smith@example.com'), 'ORD-2024-002', '2024-01-16 14:20:00', 'delivered', 850.25),
    ('ORD003', (SELECT id FROM customers WHERE email = 'bob.wilson@example.com'), 'ORD-2024-003', '2024-01-17 09:15:00', 'pending', 2100.75);

-- Sample order items
INSERT INTO order_items (order_id, sku, product_name, quantity, unit_price, total_price) VALUES
    ((SELECT id FROM orders WHERE order_number = 'ORD-2024-001'), 'PROD-001', 'Widget A', 5, 200.10, 1000.50),
    ((SELECT id FROM orders WHERE order_number = 'ORD-2024-001'), 'PROD-002', 'Gadget B', 2, 125.00, 250.00),
    ((SELECT id FROM orders WHERE order_number = 'ORD-2024-002'), 'PROD-003', 'Tool C', 3, 200.00, 600.00),
    ((SELECT id FROM orders WHERE order_number = 'ORD-2024-002'), 'PROD-004', 'Accessory D', 1, 250.25, 250.25),
    ((SELECT id FROM orders WHERE order_number = 'ORD-2024-003'), 'PROD-005', 'Equipment E', 1, 2100.75, 2100.75);
