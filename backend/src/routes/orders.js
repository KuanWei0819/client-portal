const express = require('express');
const { authenticateToken } = require('../middleware/auth');
const { query } = require('../config/database');

const router = express.Router();

// Get all orders for the authenticated customer
router.get('/', authenticateToken, async (req, res) => {
  try {
    const { 
      page = 1, 
      limit = 10, 
      status, 
      sortBy = 'order_date', 
      sortOrder = 'DESC',
      startDate,
      endDate
    } = req.query;

    const offset = (parseInt(page) - 1) * parseInt(limit);
    
    // Build WHERE clause
    let whereClause = 'WHERE o.customer_id = $1';
    const queryParams = [req.customer.id];
    let paramCount = 1;

    if (status) {
      paramCount++;
      whereClause += ` AND o.status = $${paramCount}`;
      queryParams.push(status);
    }

    if (startDate) {
      paramCount++;
      whereClause += ` AND o.order_date >= $${paramCount}`;
      queryParams.push(startDate);
    }

    if (endDate) {
      paramCount++;
      whereClause += ` AND o.order_date <= $${paramCount}`;
      queryParams.push(endDate);
    }

    // Validate sortBy and sortOrder
    const allowedSortFields = ['order_date', 'order_number', 'status', 'total_amount'];
    const allowedSortOrders = ['ASC', 'DESC'];
    
    const validSortBy = allowedSortFields.includes(sortBy) ? sortBy : 'order_date';
    const validSortOrder = allowedSortOrders.includes(sortOrder.toUpperCase()) ? sortOrder.toUpperCase() : 'DESC';

    // Get total count
    const countQuery = `
      SELECT COUNT(*) as total
      FROM orders o
      ${whereClause}
    `;
    
    const countResult = await query(countQuery, queryParams);
    const total = parseInt(countResult.rows[0].total);

    // Get orders with pagination
    const ordersQuery = `
      SELECT 
        o.id,
        o.netsuite_order_id,
        o.order_number,
        o.order_date,
        o.ship_date,
        o.status,
        o.total_amount,
        o.currency,
        o.shipping_address,
        o.billing_address,
        o.notes,
        o.created_at,
        o.updated_at
      FROM orders o
      ${whereClause}
      ORDER BY o.${validSortBy} ${validSortOrder}
      LIMIT $${paramCount + 1} OFFSET $${paramCount + 2}
    `;

    queryParams.push(parseInt(limit), offset);
    const ordersResult = await query(ordersQuery, queryParams);

    const orders = ordersResult.rows.map(order => ({
      id: order.id,
      netsuiteOrderId: order.netsuite_order_id,
      orderNumber: order.order_number,
      orderDate: order.order_date,
      shipDate: order.ship_date,
      status: order.status,
      totalAmount: parseFloat(order.total_amount),
      currency: order.currency,
      shippingAddress: order.shipping_address,
      billingAddress: order.billing_address,
      notes: order.notes,
      createdAt: order.created_at,
      updatedAt: order.updated_at
    }));

    res.json({
      orders,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total,
        pages: Math.ceil(total / parseInt(limit))
      }
    });
  } catch (error) {
    console.error('Error fetching orders:', error);
    res.status(500).json({ error: 'Failed to fetch orders' });
  }
});

// Get a specific order by ID
router.get('/:orderId', authenticateToken, async (req, res) => {
  try {
    const { orderId } = req.params;

    // Get order details
    const orderResult = await query(`
      SELECT 
        o.id,
        o.netsuite_order_id,
        o.order_number,
        o.order_date,
        o.ship_date,
        o.status,
        o.total_amount,
        o.currency,
        o.shipping_address,
        o.billing_address,
        o.notes,
        o.created_at,
        o.updated_at
      FROM orders o
      WHERE o.id = $1 AND o.customer_id = $2
    `, [orderId, req.customer.id]);

    if (orderResult.rows.length === 0) {
      return res.status(404).json({ error: 'Order not found' });
    }

    const order = orderResult.rows[0];

    // Get order items
    const itemsResult = await query(`
      SELECT 
        id,
        netsuite_item_id,
        sku,
        product_name,
        description,
        quantity,
        unit_price,
        total_price
      FROM order_items
      WHERE order_id = $1
      ORDER BY product_name
    `, [orderId]);

    const items = itemsResult.rows.map(item => ({
      id: item.id,
      netsuiteItemId: item.netsuite_item_id,
      sku: item.sku,
      productName: item.product_name,
      description: item.description,
      quantity: item.quantity,
      unitPrice: parseFloat(item.unit_price),
      totalPrice: parseFloat(item.total_price)
    }));

    res.json({
      id: order.id,
      netsuiteOrderId: order.netsuite_order_id,
      orderNumber: order.order_number,
      orderDate: order.order_date,
      shipDate: order.ship_date,
      status: order.status,
      totalAmount: parseFloat(order.total_amount),
      currency: order.currency,
      shippingAddress: order.shipping_address,
      billingAddress: order.billing_address,
      notes: order.notes,
      items,
      createdAt: order.created_at,
      updatedAt: order.updated_at
    });
  } catch (error) {
    console.error('Error fetching order:', error);
    res.status(500).json({ error: 'Failed to fetch order' });
  }
});

// Get order status summary
router.get('/stats/summary', authenticateToken, async (req, res) => {
  try {
    const result = await query(`
      SELECT 
        status,
        COUNT(*) as count,
        SUM(total_amount) as total_amount
      FROM orders
      WHERE customer_id = $1
      GROUP BY status
      ORDER BY status
    `, [req.customer.id]);

    const summary = result.rows.map(row => ({
      status: row.status,
      count: parseInt(row.count),
      totalAmount: parseFloat(row.total_amount || 0)
    }));

    res.json({ summary });
  } catch (error) {
    console.error('Error fetching order summary:', error);
    res.status(500).json({ error: 'Failed to fetch order summary' });
  }
});

// Search orders
router.get('/search/:query', authenticateToken, async (req, res) => {
  try {
    const { query: searchQuery } = req.params;
    const { limit = 10 } = req.query;

    const result = await query(`
      SELECT 
        o.id,
        o.order_number,
        o.order_date,
        o.status,
        o.total_amount,
        o.currency
      FROM orders o
      WHERE o.customer_id = $1 
        AND (
          o.order_number ILIKE $2 
          OR o.id::text ILIKE $2
        )
      ORDER BY o.order_date DESC
      LIMIT $3
    `, [req.customer.id, `%${searchQuery}%`, parseInt(limit)]);

    const orders = result.rows.map(order => ({
      id: order.id,
      orderNumber: order.order_number,
      orderDate: order.order_date,
      status: order.status,
      totalAmount: parseFloat(order.total_amount),
      currency: order.currency
    }));

    res.json({ orders });
  } catch (error) {
    console.error('Error searching orders:', error);
    res.status(500).json({ error: 'Failed to search orders' });
  }
});

module.exports = router;
