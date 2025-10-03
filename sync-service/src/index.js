const cron = require('node-cron');
const winston = require('winston');
const { syncCustomers, syncOrders, fullSync } = require('./sync');
const { createSyncLog } = require('./utils/database');

// Configure logger
const logger = winston.createLogger({
  level: process.env.LOG_LEVEL || 'info',
  format: winston.format.combine(
    winston.format.timestamp(),
    winston.format.errors({ stack: true }),
    winston.format.json()
  ),
  transports: [
    new winston.transports.File({ filename: 'sync-service.log' }),
    new winston.transports.Console({
      format: winston.format.simple()
    })
  ]
});

// Sync service class
class SyncService {
  constructor() {
    this.isRunning = false;
    this.lastSyncTime = null;
    this.syncInterval = parseInt(process.env.SYNC_INTERVAL_MINUTES) || 60;
  }

  async start() {
    logger.info('Starting NetSuite Sync Service...');
    
    // Perform initial sync
    await this.performSync('full', 'Initial sync');
    
    // Schedule regular syncs
    const cronExpression = `0 */${this.syncInterval} * * * *`; // Every X minutes
    logger.info(`Scheduling sync every ${this.syncInterval} minutes`);
    
    cron.schedule(cronExpression, async () => {
      await this.performSync('incremental', 'Scheduled sync');
    });

    logger.info('Sync service started successfully');
  }

  async performSync(type, reason) {
    if (this.isRunning) {
      logger.warn('Sync already running, skipping...');
      return;
    }

    this.isRunning = true;
    const syncLogId = await createSyncLog(type, reason);
    
    try {
      logger.info(`Starting ${type} sync: ${reason}`);
      
      let result;
      switch (type) {
        case 'customers':
          result = await syncCustomers();
          break;
        case 'orders':
          result = await syncOrders();
          break;
        case 'full':
          result = await fullSync();
          break;
        default:
          result = await this.incrementalSync();
      }

      await this.updateSyncLog(syncLogId, 'completed', result);
      this.lastSyncTime = new Date();
      
      logger.info(`Sync completed successfully: ${JSON.stringify(result)}`);
    } catch (error) {
      logger.error('Sync failed:', error);
      await this.updateSyncLog(syncLogId, 'failed', null, error.message);
    } finally {
      this.isRunning = false;
    }
  }

  async incrementalSync() {
    // For incremental sync, we'll sync both customers and orders
    // but only get records modified since last sync
    const customerResult = await syncCustomers(true);
    const orderResult = await syncOrders(true);
    
    return {
      customers: customerResult,
      orders: orderResult
    };
  }

  async updateSyncLog(syncLogId, status, result, errorMessage) {
    // This would update the sync log in the database
    // Implementation depends on your database utility functions
    logger.info(`Updating sync log ${syncLogId} with status: ${status}`);
  }

  getStatus() {
    return {
      isRunning: this.isRunning,
      lastSyncTime: this.lastSyncTime,
      syncInterval: this.syncInterval
    };
  }
}

// Start the sync service
const syncService = new SyncService();

// Handle graceful shutdown
process.on('SIGTERM', () => {
  logger.info('SIGTERM received, shutting down gracefully');
  process.exit(0);
});

process.on('SIGINT', () => {
  logger.info('SIGINT received, shutting down gracefully');
  process.exit(0);
});

// Start the service
syncService.start().catch(error => {
  logger.error('Failed to start sync service:', error);
  process.exit(1);
});

module.exports = syncService;
