const express = require('express');
const { authenticateToken, ensureCustomerAccess } = require('../middleware/auth');
const { query } = require('../config/database');

const router = express.Router();

// Get customer profile
router.get('/profile', authenticateToken, async (req, res) => {
  try {
    const result = await query(`
      SELECT 
        id, email, first_name, last_name, company_name, phone,
        address_line1, address_line2, city, state, postal_code, country,
        oauth_provider, created_at, last_login
      FROM customers 
      WHERE id = $1
    `, [req.customer.id]);

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Customer not found' });
    }

    const customer = result.rows[0];
    
    // Remove sensitive information
    delete customer.oauth_subject_id;
    
    res.json({
      id: customer.id,
      email: customer.email,
      firstName: customer.first_name,
      lastName: customer.last_name,
      companyName: customer.company_name,
      phone: customer.phone,
      address: {
        line1: customer.address_line1,
        line2: customer.address_line2,
        city: customer.city,
        state: customer.state,
        postalCode: customer.postal_code,
        country: customer.country
      },
      provider: customer.oauth_provider,
      createdAt: customer.created_at,
      lastLogin: customer.last_login
    });
  } catch (error) {
    console.error('Error fetching customer profile:', error);
    res.status(500).json({ error: 'Failed to fetch customer profile' });
  }
});

// Update customer profile
router.put('/profile', authenticateToken, async (req, res) => {
  try {
    const {
      firstName,
      lastName,
      companyName,
      phone,
      address
    } = req.body;

    const result = await query(`
      UPDATE customers 
      SET 
        first_name = COALESCE($1, first_name),
        last_name = COALESCE($2, last_name),
        company_name = COALESCE($3, company_name),
        phone = COALESCE($4, phone),
        address_line1 = COALESCE($5, address_line1),
        address_line2 = COALESCE($6, address_line2),
        city = COALESCE($7, city),
        state = COALESCE($8, state),
        postal_code = COALESCE($9, postal_code),
        country = COALESCE($10, country),
        updated_at = CURRENT_TIMESTAMP
      WHERE id = $11
      RETURNING id, email, first_name, last_name, company_name, phone,
                address_line1, address_line2, city, state, postal_code, country
    `, [
      firstName,
      lastName,
      companyName,
      phone,
      address?.line1,
      address?.line2,
      address?.city,
      address?.state,
      address?.postalCode,
      address?.country || 'US',
      req.customer.id
    ]);

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Customer not found' });
    }

    const customer = result.rows[0];
    
    res.json({
      id: customer.id,
      email: customer.email,
      firstName: customer.first_name,
      lastName: customer.last_name,
      companyName: customer.company_name,
      phone: customer.phone,
      address: {
        line1: customer.address_line1,
        line2: customer.address_line2,
        city: customer.city,
        state: customer.state,
        postalCode: customer.postal_code,
        country: customer.country
      }
    });
  } catch (error) {
    console.error('Error updating customer profile:', error);
    res.status(500).json({ error: 'Failed to update customer profile' });
  }
});

// Get customer statistics
router.get('/stats', authenticateToken, async (req, res) => {
  try {
    const result = await query(`
      SELECT 
        COUNT(o.id) as total_orders,
        COUNT(CASE WHEN o.status = 'pending' THEN 1 END) as pending_orders,
        COUNT(CASE WHEN o.status = 'shipped' THEN 1 END) as shipped_orders,
        COUNT(CASE WHEN o.status = 'delivered' THEN 1 END) as delivered_orders,
        COALESCE(SUM(o.total_amount), 0) as total_spent,
        MIN(o.order_date) as first_order_date,
        MAX(o.order_date) as last_order_date
      FROM orders o
      WHERE o.customer_id = $1
    `, [req.customer.id]);

    const stats = result.rows[0];
    
    res.json({
      totalOrders: parseInt(stats.total_orders),
      pendingOrders: parseInt(stats.pending_orders),
      shippedOrders: parseInt(stats.shipped_orders),
      deliveredOrders: parseInt(stats.delivered_orders),
      totalSpent: parseFloat(stats.total_spent),
      firstOrderDate: stats.first_order_date,
      lastOrderDate: stats.last_order_date
    });
  } catch (error) {
    console.error('Error fetching customer stats:', error);
    res.status(500).json({ error: 'Failed to fetch customer statistics' });
  }
});

module.exports = router;
