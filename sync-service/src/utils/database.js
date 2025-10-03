const { Pool } = require('pg');
require('dotenv').config();

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.NODE_ENV === 'production' ? { rejectUnauthorized: false } : false,
  max: 10,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 2000,
});

// Test database connection
pool.on('connect', () => {
  console.log('✅ Connected to PostgreSQL database (sync service)');
});

pool.on('error', (err) => {
  console.error('❌ Unexpected error on idle client (sync service)', err);
  process.exit(-1);
});

// Helper function to execute queries
const query = async (text, params) => {
  const start = Date.now();
  try {
    const res = await pool.query(text, params);
    const duration = Date.now() - start;
    console.log('Executed query (sync)', { text, duration, rows: res.rowCount });
    return res;
  } catch (error) {
    console.error('Database query error (sync):', error);
    throw error;
  }
};

// Helper function to get a client for transactions
const getClient = async () => {
  const client = await pool.connect();
  const query = client.query;
  const release = client.release;
  
  // Set a timeout of 5 seconds, after which we will log this client's last query
  const timeout = setTimeout(() => {
    console.error('A client has been checked out for more than 5 seconds! (sync service)');
    console.error(`The last executed query on this client was: ${client.lastQuery}`);
  }, 5000);
  
  // Monkey patch the query method to keep track of the last query executed
  client.query = (...args) => {
    client.lastQuery = args;
    return query.apply(client, args);
  };
  
  client.release = () => {
    // Clear our timeout
    clearTimeout(timeout);
    // Set the methods back to their old un-monkey-patched version
    client.query = query;
    client.release = release;
    return release.apply(client);
  };
  
  return client;
};

// Create sync log entry
const createSyncLog = async (syncType, reason) => {
  try {
    const result = await query(`
      INSERT INTO sync_logs (sync_type, started_at, status, metadata)
      VALUES ($1, CURRENT_TIMESTAMP, 'running', $2)
      RETURNING id
    `, [syncType, JSON.stringify({ reason })]);

    return result.rows[0].id;
  } catch (error) {
    console.error('Failed to create sync log:', error);
    return null;
  }
};

// Update sync log entry
const updateSyncLog = async (syncLogId, status, result, errorMessage) => {
  try {
    await query(`
      UPDATE sync_logs 
      SET 
        status = $2,
        completed_at = CURRENT_TIMESTAMP,
        records_processed = $3,
        records_created = $4,
        records_updated = $5,
        records_failed = $6,
        error_message = $7
      WHERE id = $1
    `, [
      syncLogId,
      status,
      result?.recordsProcessed || 0,
      result?.recordsCreated || 0,
      result?.recordsUpdated || 0,
      result?.recordsFailed || 0,
      errorMessage
    ]);
  } catch (error) {
    console.error('Failed to update sync log:', error);
  }
};

// Get last sync time
const getLastSyncTime = async (syncType) => {
  try {
    const result = await query(`
      SELECT MAX(completed_at) as last_sync
      FROM sync_logs 
      WHERE sync_type = $1 AND status = 'completed'
    `, [syncType]);

    return result.rows[0]?.last_sync;
  } catch (error) {
    console.error('Failed to get last sync time:', error);
    return null;
  }
};

// Get sync statistics
const getSyncStats = async (days = 7) => {
  try {
    const result = await query(`
      SELECT 
        sync_type,
        COUNT(*) as total_syncs,
        COUNT(CASE WHEN status = 'completed' THEN 1 END) as successful_syncs,
        COUNT(CASE WHEN status = 'failed' THEN 1 END) as failed_syncs,
        SUM(records_processed) as total_records_processed,
        SUM(records_created) as total_records_created,
        SUM(records_updated) as total_records_updated,
        SUM(records_failed) as total_records_failed,
        AVG(EXTRACT(EPOCH FROM (completed_at - started_at))) as avg_duration_seconds
      FROM sync_logs
      WHERE started_at >= NOW() - INTERVAL '${days} days'
      GROUP BY sync_type
      ORDER BY sync_type
    `);

    return result.rows;
  } catch (error) {
    console.error('Failed to get sync stats:', error);
    return [];
  }
};

module.exports = {
  pool,
  query,
  getClient,
  createSyncLog,
  updateSyncLog,
  getLastSyncTime,
  getSyncStats
};
