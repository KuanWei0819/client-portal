const passport = require('passport');
const GoogleStrategy = require('passport-google-oauth20').Strategy;
const MicrosoftStrategy = require('passport-microsoft').Strategy;
const { query } = require('./database');
const jwt = require('jsonwebtoken');

// Serialize user for session
passport.serializeUser((user, done) => {
  done(null, user.id);
});

// Deserialize user from session
passport.deserializeUser(async (id, done) => {
  try {
    const result = await query(
      'SELECT id, email, first_name, last_name, company_name, oauth_provider FROM customers WHERE id = $1',
      [id]
    );
    
    if (result.rows.length === 0) {
      return done(null, false);
    }
    
    done(null, result.rows[0]);
  } catch (error) {
    done(error, null);
  }
});

// Google OAuth Strategy
if (process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET) {
  passport.use(new GoogleStrategy({
    clientID: process.env.GOOGLE_CLIENT_ID,
    clientSecret: process.env.GOOGLE_CLIENT_SECRET,
    callbackURL: `${process.env.BACKEND_URL || 'http://localhost:3001'}/api/auth/google/callback`
  },
  async (accessToken, refreshToken, profile, done) => {
    try {
      const { id, emails, name, displayName } = profile;
      const email = emails[0].value;
      
      // Check if user exists
      let result = await query(
        'SELECT * FROM customers WHERE email = $1 OR (oauth_provider = $2 AND oauth_subject_id = $3)',
        [email, 'google', id]
      );
      
      let customer;
      
      if (result.rows.length === 0) {
        // Create new customer
        const insertResult = await query(`
          INSERT INTO customers (
            netsuite_id, email, first_name, last_name, company_name, 
            oauth_provider, oauth_subject_id, is_active
          ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
          RETURNING *
        `, [
          `GOOGLE_${id}`, // Temporary NetSuite ID
          email,
          name.givenName || '',
          name.familyName || '',
          '', // Company name not available from Google
          'google',
          id,
          true
        ]);
        
        customer = insertResult.rows[0];
      } else {
        // Update existing customer
        customer = result.rows[0];
        
        // Update last login
        await query(
          'UPDATE customers SET last_login = CURRENT_TIMESTAMP WHERE id = $1',
          [customer.id]
        );
      }
      
      return done(null, customer);
    } catch (error) {
      console.error('Google OAuth error:', error);
      return done(error, null);
    }
  }));
}

// Microsoft OAuth Strategy
if (process.env.MICROSOFT_CLIENT_ID && process.env.MICROSOFT_CLIENT_SECRET) {
  passport.use(new MicrosoftStrategy({
    clientID: process.env.MICROSOFT_CLIENT_ID,
    clientSecret: process.env.MICROSOFT_CLIENT_SECRET,
    callbackURL: `${process.env.BACKEND_URL || 'http://localhost:3001'}/api/auth/microsoft/callback`,
    scope: ['user.read']
  },
  async (accessToken, refreshToken, profile, done) => {
    try {
      const { id, emails, displayName, name } = profile;
      const email = emails[0].value;
      
      // Check if user exists
      let result = await query(
        'SELECT * FROM customers WHERE email = $1 OR (oauth_provider = $2 AND oauth_subject_id = $3)',
        [email, 'microsoft', id]
      );
      
      let customer;
      
      if (result.rows.length === 0) {
        // Create new customer
        const insertResult = await query(`
          INSERT INTO customers (
            netsuite_id, email, first_name, last_name, company_name, 
            oauth_provider, oauth_subject_id, is_active
          ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
          RETURNING *
        `, [
          `MS_${id}`, // Temporary NetSuite ID
          email,
          name.givenName || '',
          name.familyName || '',
          '', // Company name not available from Microsoft
          'microsoft',
          id,
          true
        ]);
        
        customer = insertResult.rows[0];
      } else {
        // Update existing customer
        customer = result.rows[0];
        
        // Update last login
        await query(
          'UPDATE customers SET last_login = CURRENT_TIMESTAMP WHERE id = $1',
          [customer.id]
        );
      }
      
      return done(null, customer);
    } catch (error) {
      console.error('Microsoft OAuth error:', error);
      return done(error, null);
    }
  }));
}

// Setup Passport with Express app
const setupPassport = (app) => {
  app.use(passport.initialize());
  app.use(passport.session());
};

// Generate JWT token for API authentication
const generateToken = (customer) => {
  return jwt.sign(
    { 
      customerId: customer.id,
      email: customer.email,
      provider: customer.oauth_provider
    },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRES_IN || '24h' }
  );
};

// Verify JWT token
const verifyToken = (token) => {
  return jwt.verify(token, process.env.JWT_SECRET);
};

module.exports = {
  setupPassport,
  generateToken,
  verifyToken
};
