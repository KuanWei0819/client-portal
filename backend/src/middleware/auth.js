const { verifyToken } = require('../config/passport');
const { query } = require('../config/database');

// Middleware to authenticate JWT tokens
const authenticateToken = async (req, res, next) => {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1]; // Bearer TOKEN

  if (!token) {
    return res.status(401).json({ error: 'Access token required' });
  }

  try {
    const decoded = verifyToken(token);
    
    // Get customer details and set context for RLS
    const result = await query(
      'SELECT id, email, first_name, last_name, is_active FROM customers WHERE id = $1',
      [decoded.customerId]
    );

    if (result.rows.length === 0 || !result.rows[0].is_active) {
      return res.status(403).json({ error: 'Customer not found or inactive' });
    }

    // Set customer context for Row Level Security
    await query('SELECT set_customer_context($1)', [decoded.customerId]);
    
    req.customer = result.rows[0];
    next();
  } catch (error) {
    if (error.name === 'JsonWebTokenError') {
      return res.status(403).json({ error: 'Invalid token' });
    } else if (error.name === 'TokenExpiredError') {
      return res.status(401).json({ error: 'Token expired' });
    }
    
    console.error('Authentication error:', error);
    return res.status(500).json({ error: 'Authentication failed' });
  }
};

// Middleware to check if user is authenticated via session (for OAuth flows)
const requireAuth = (req, res, next) => {
  if (req.isAuthenticated()) {
    return next();
  }
  
  res.status(401).json({ error: 'Authentication required' });
};

// Middleware to ensure customer can only access their own data
const ensureCustomerAccess = (req, res, next) => {
  if (!req.customer) {
    return res.status(401).json({ error: 'Customer authentication required' });
  }
  
  // If accessing customer-specific data, ensure it matches the authenticated customer
  if (req.params.customerId && req.params.customerId !== req.customer.id) {
    return res.status(403).json({ error: 'Access denied: Cannot access other customer data' });
  }
  
  next();
};

module.exports = {
  authenticateToken,
  requireAuth,
  ensureCustomerAccess
};
