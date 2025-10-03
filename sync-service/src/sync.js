const NetSuiteClient = require('./netsuite/client');
const { query, getClient } = require('./utils/database');
const winston = require('winston');

const logger = winston.createLogger({
  level: process.env.LOG_LEVEL || 'info',
  format: winston.format.simple(),
  transports: [new winston.transports.Console()]
});

class NetSuiteSync {
  constructor() {
    this.client = new NetSuiteClient();
    this.batchSize = parseInt(process.env.SYNC_BATCH_SIZE) || 100;
    this.retryAttempts = parseInt(process.env.SYNC_RETRY_ATTEMPTS) || 3;
    this.retryDelay = parseInt(process.env.SYNC_RETRY_DELAY_MS) || 5000;
  }

  async syncCustomers(incremental = false) {
    logger.info('Starting customer sync...');
    const startTime = new Date();
    let recordsProcessed = 0;
    let recordsCreated = 0;
    let recordsUpdated = 0;
    let recordsFailed = 0;

    try {
      // Get last sync time for incremental sync
      let modifiedSince = null;
      if (incremental) {
        const lastSyncResult = await query(
          'SELECT MAX(updated_at) as last_sync FROM customers'
        );
        modifiedSince = lastSyncResult.rows[0]?.last_sync;
        logger.info(`Incremental sync since: ${modifiedSince}`);
      }

      // Fetch customers from NetSuite
      const customers = await this.client.searchCustomers(modifiedSince);
      logger.info(`Found ${customers.items?.length || 0} customers to sync`);

      if (!customers.items || customers.items.length === 0) {
        return { recordsProcessed: 0, recordsCreated: 0, recordsUpdated: 0, recordsFailed: 0 };
      }

      // Process customers in batches
      for (let i = 0; i < customers.items.length; i += this.batchSize) {
        const batch = customers.items.slice(i, i + this.batchSize);
        
        for (const customerData of batch) {
          try {
            const result = await this.syncCustomer(customerData);
            recordsProcessed++;
            
            if (result.created) {
              recordsCreated++;
            } else {
              recordsUpdated++;
            }
          } catch (error) {
            logger.error(`Failed to sync customer ${customerData.netsuite_id}:`, error.message);
            recordsFailed++;
          }
        }
        
        // Add delay between batches to respect rate limits
        if (i + this.batchSize < customers.items.length) {
          await this.delay(1000);
        }
      }

      const duration = Date.now() - startTime.getTime();
      logger.info(`Customer sync completed in ${duration}ms: ${recordsProcessed} processed, ${recordsCreated} created, ${recordsUpdated} updated, ${recordsFailed} failed`);

      return { recordsProcessed, recordsCreated, recordsUpdated, recordsFailed };
    } catch (error) {
      logger.error('Customer sync failed:', error);
      throw error;
    }
  }

  async syncCustomer(customerData) {
    const {
      id: netsuiteId,
      email,
      firstname: firstName,
      lastname: lastName,
      companyname: companyName,
      phone,
      defaultbillingaddress: billingAddress,
      defaultshippingaddress: shippingAddress
    } = customerData;

    // Check if customer exists
    const existingResult = await query(
      'SELECT id FROM customers WHERE netsuite_id = $1',
      [netsuiteId]
    );

    if (existingResult.rows.length > 0) {
      // Update existing customer
      await query(`
        UPDATE customers 
        SET 
          email = $2,
          first_name = $3,
          last_name = $4,
          company_name = $5,
          phone = $6,
          address_line1 = $7,
          city = $8,
          state = $9,
          postal_code = $10,
          country = $11,
          updated_at = CURRENT_TIMESTAMP
        WHERE netsuite_id = $1
      `, [
        netsuiteId, email, firstName, lastName, companyName, phone,
        billingAddress?.addr1, billingAddress?.city, billingAddress?.state,
        billingAddress?.zip, billingAddress?.country || 'US'
      ]);

      return { created: false, customerId: existingResult.rows[0].id };
    } else {
      // Create new customer
      const insertResult = await query(`
        INSERT INTO customers (
          netsuite_id, email, first_name, last_name, company_name, phone,
          address_line1, city, state, postal_code, country, is_active
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
        RETURNING id
      `, [
        netsuiteId, email, firstName, lastName, companyName, phone,
        billingAddress?.addr1, billingAddress?.city, billingAddress?.state,
        billingAddress?.zip, billingAddress?.country || 'US', true
      ]);

      return { created: true, customerId: insertResult.rows[0].id };
    }
  }

  async syncOrders(incremental = false) {
    logger.info('Starting order sync...');
    const startTime = new Date();
    let recordsProcessed = 0;
    let recordsCreated = 0;
    let recordsUpdated = 0;
    let recordsFailed = 0;

    try {
      // Get last sync time for incremental sync
      let modifiedSince = null;
      if (incremental) {
        const lastSyncResult = await query(
          'SELECT MAX(updated_at) as last_sync FROM orders'
        );
        modifiedSince = lastSyncResult.rows[0]?.last_sync;
        logger.info(`Incremental sync since: ${modifiedSince}`);
      }

      // Fetch orders from NetSuite
      const orders = await this.client.searchSalesOrders(modifiedSince);
      logger.info(`Found ${orders.items?.length || 0} orders to sync`);

      if (!orders.items || orders.items.length === 0) {
        return { recordsProcessed: 0, recordsCreated: 0, recordsUpdated: 0, recordsFailed: 0 };
      }

      // Process orders in batches
      for (let i = 0; i < orders.items.length; i += this.batchSize) {
        const batch = orders.items.slice(i, i + this.batchSize);
        
        for (const orderData of batch) {
          try {
            const result = await this.syncOrder(orderData);
            recordsProcessed++;
            
            if (result.created) {
              recordsCreated++;
            } else {
              recordsUpdated++;
            }
          } catch (error) {
            logger.error(`Failed to sync order ${orderData.order_number}:`, error.message);
            recordsFailed++;
          }
        }
        
        // Add delay between batches
        if (i + this.batchSize < orders.items.length) {
          await this.delay(1000);
        }
      }

      const duration = Date.now() - startTime.getTime();
      logger.info(`Order sync completed in ${duration}ms: ${recordsProcessed} processed, ${recordsCreated} created, ${recordsUpdated} updated, ${recordsFailed} failed`);

      return { recordsProcessed, recordsCreated, recordsUpdated, recordsFailed };
    } catch (error) {
      logger.error('Order sync failed:', error);
      throw error;
    }
  }

  async syncOrder(orderData) {
    const {
      id: netsuiteOrderId,
      order_number,
      entity: customerEntityId,
      order_date,
      shipdate: shipDate,
      status,
      total: totalAmount,
      currency,
      memo: notes
    } = orderData;

    // Get customer ID from NetSuite entity ID
    const customerResult = await query(
      'SELECT id FROM customers WHERE netsuite_id = $1',
      [customerEntityId]
    );

    if (customerResult.rows.length === 0) {
      logger.warn(`Customer not found for entity ID: ${customerEntityId}`);
      return { created: false, skipped: true };
    }

    const customerId = customerResult.rows[0].id;

    // Check if order exists
    const existingResult = await query(
      'SELECT id FROM orders WHERE netsuite_order_id = $1',
      [netsuiteOrderId]
    );

    const client = await getClient();
    try {
      await client.query('BEGIN');

      if (existingResult.rows.length > 0) {
        // Update existing order
        await client.query(`
          UPDATE orders 
          SET 
            customer_id = $2,
            order_number = $3,
            order_date = $4,
            ship_date = $5,
            status = $6,
            total_amount = $7,
            currency = $8,
            notes = $9,
            updated_at = CURRENT_TIMESTAMP
          WHERE netsuite_order_id = $1
        `, [
          netsuiteOrderId, customerId, order_number, order_date, shipDate,
          status, totalAmount, currency, notes
        ]);

        const orderId = existingResult.rows[0].id;

        // Sync order items
        await this.syncOrderItems(orderId, netsuiteOrderId);

        await client.query('COMMIT');
        return { created: false, orderId };
      } else {
        // Create new order
        const insertResult = await client.query(`
          INSERT INTO orders (
            netsuite_order_id, customer_id, order_number, order_date,
            ship_date, status, total_amount, currency, notes
          ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
          RETURNING id
        `, [
          netsuiteOrderId, customerId, order_number, order_date, shipDate,
          status, totalAmount, currency, notes
        ]);

        const orderId = insertResult.rows[0].id;

        // Sync order items
        await this.syncOrderItems(orderId, netsuiteOrderId);

        await client.query('COMMIT');
        return { created: true, orderId };
      }
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  async syncOrderItems(orderId, netsuiteOrderId) {
    try {
      const items = await this.client.searchOrderItems(netsuiteOrderId);
      
      if (!items.items || items.items.length === 0) {
        return;
      }

      // Delete existing items and insert new ones
      await query('DELETE FROM order_items WHERE order_id = $1', [orderId]);

      for (const itemData of items.items) {
        await query(`
          INSERT INTO order_items (
            order_id, netsuite_item_id, sku, product_name, description,
            quantity, unit_price, total_price
          ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
        `, [
          orderId, itemData.item, itemData.sku, itemData.product_name,
          itemData.description, itemData.quantity, itemData.rate, itemData.amount
        ]);
      }
    } catch (error) {
      logger.error(`Failed to sync order items for order ${netsuiteOrderId}:`, error.message);
      throw error;
    }
  }

  async fullSync() {
    logger.info('Starting full sync...');
    
    const customerResult = await this.syncCustomers(false);
    const orderResult = await this.syncOrders(false);
    
    return {
      customers: customerResult,
      orders: orderResult
    };
  }

  async delay(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
}

// Export functions for CLI usage
const sync = new NetSuiteSync();

const syncCustomers = async (incremental = false) => {
  return await sync.syncCustomers(incremental);
};

const syncOrders = async (incremental = false) => {
  return await sync.syncOrders(incremental);
};

const fullSync = async () => {
  return await sync.fullSync();
};

module.exports = {
  syncCustomers,
  syncOrders,
  fullSync
};
