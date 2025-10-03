const OAuth = require('oauth-1.0a');
const crypto = require('crypto');
const fetch = require('node-fetch');
const winston = require('winston');

const logger = winston.createLogger({
  level: process.env.LOG_LEVEL || 'info',
  format: winston.format.simple(),
  transports: [new winston.transports.Console()]
});

class NetSuiteClient {
  constructor() {
    this.accountId = process.env.NETSUITE_ACCOUNT_ID;
    this.consumerKey = process.env.NETSUITE_CONSUMER_KEY;
    this.consumerSecret = process.env.NETSUITE_CONSUMER_SECRET;
    this.tokenId = process.env.NETSUITE_TOKEN_ID;
    this.tokenSecret = process.env.NETSUITE_TOKEN_SECRET;
    this.sandbox = process.env.NETSUITE_SANDBOX === 'true';
    
    this.baseUrl = this.sandbox 
      ? `https://${this.accountId}.suitetalk.api.netsuite.com`
      : `https://${this.accountId}.suitetalk.api.netsuite.com`;

    // Configure OAuth 1.0a
    this.oauth = OAuth({
      consumer: {
        key: this.consumerKey,
        secret: this.consumerSecret
      },
      signature_method: 'HMAC-SHA256',
      hash_function(base_string, key) {
        return crypto
          .createHmac('sha256', key)
          .update(base_string)
          .digest('base64');
      }
    });

    this.token = {
      key: this.tokenId,
      secret: this.tokenSecret
    };
  }

  async makeRequest(endpoint, options = {}) {
    const url = `${this.baseUrl}${endpoint}`;
    const requestData = {
      url,
      method: options.method || 'GET',
      data: options.body
    };

    const authHeader = this.oauth.toHeader(this.oauth.authorize(requestData, this.token));

    const requestOptions = {
      method: requestData.method,
      headers: {
        'Authorization': authHeader.Authorization,
        'Content-Type': 'application/json',
        'Accept': 'application/json'
      }
    };

    if (options.body) {
      requestOptions.body = JSON.stringify(options.body);
    }

    try {
      logger.debug(`Making request to: ${url}`);
      const response = await fetch(url, requestOptions);
      
      if (!response.ok) {
        const errorText = await response.text();
        throw new Error(`NetSuite API error: ${response.status} ${response.statusText} - ${errorText}`);
      }

      const data = await response.json();
      return data;
    } catch (error) {
      logger.error(`NetSuite API request failed: ${error.message}`);
      throw error;
    }
  }

  // Customer methods
  async getCustomers(modifiedSince = null) {
    let endpoint = '/services/rest/record/v1/customer';
    const params = [];
    
    if (modifiedSince) {
      params.push(`q=lastModifiedDate ON_OR_AFTER "${modifiedSince}"`);
    }
    
    if (params.length > 0) {
      endpoint += `?${params.join(' AND ')}`;
    }

    const response = await this.makeRequest(endpoint);
    return response.items || [];
  }

  async getCustomer(customerId) {
    const endpoint = `/services/rest/record/v1/customer/${customerId}`;
    return await this.makeRequest(endpoint);
  }

  // Order methods
  async getSalesOrders(modifiedSince = null) {
    let endpoint = '/services/rest/record/v1/salesOrder';
    const params = [];
    
    if (modifiedSince) {
      params.push(`q=lastModifiedDate ON_OR_AFTER "${modifiedSince}"`);
    }
    
    if (params.length > 0) {
      endpoint += `?${params.join(' AND ')}`;
    }

    const response = await this.makeRequest(endpoint);
    return response.items || [];
  }

  async getSalesOrder(orderId) {
    const endpoint = `/services/rest/record/v1/salesOrder/${orderId}`;
    return await this.makeRequest(endpoint);
  }

  // Search methods using SuiteQL
  async searchCustomers(modifiedSince = null) {
    let query = `
      SELECT 
        id,
        entityid as netsuite_id,
        email,
        firstname,
        lastname,
        companyname,
        phone,
        defaultbillingaddress,
        defaultshippingaddress,
        lastmodifieddate,
        datecreated
      FROM customer 
      WHERE isinactive = 'F'
    `;

    if (modifiedSince) {
      query += ` AND lastmodifieddate >= '${modifiedSince}'`;
    }

    query += ' ORDER BY lastmodifieddate DESC';

    const endpoint = '/services/rest/query/v1/suiteql';
    return await this.makeRequest(endpoint, {
      method: 'POST',
      body: {
        q: query
      }
    });
  }

  async searchSalesOrders(modifiedSince = null) {
    let query = `
      SELECT 
        so.id,
        so.tranid as order_number,
        so.entity,
        so.trandate as order_date,
        so.shipdate,
        so.status,
        so.total,
        so.currency,
        so.memo,
        so.lastmodifieddate,
        so.datecreated
      FROM transaction so
      WHERE so.type = 'SalesOrd'
    `;

    if (modifiedSince) {
      query += ` AND so.lastmodifieddate >= '${modifiedSince}'`;
    }

    query += ' ORDER BY so.lastmodifieddate DESC';

    const endpoint = '/services/rest/query/v1/suiteql';
    return await this.makeRequest(endpoint, {
      method: 'POST',
      body: {
        q: query
      }
    });
  }

  async searchOrderItems(orderId) {
    const query = `
      SELECT 
        ti.id,
        ti.item,
        ti.quantity,
        ti.rate,
        ti.amount,
        ti.description,
        i.itemid as sku,
        i.displayname as product_name
      FROM transactionline ti
      JOIN item i ON ti.item = i.id
      WHERE ti.transaction = ${orderId}
    `;

    const endpoint = '/services/rest/query/v1/suiteql';
    return await this.makeRequest(endpoint, {
      method: 'POST',
      body: {
        q: query
      }
    });
  }

  // Test connection
  async testConnection() {
    try {
      const response = await this.makeRequest('/services/rest/record/v1/metadata-catalog');
      logger.info('NetSuite connection test successful');
      return true;
    } catch (error) {
      logger.error('NetSuite connection test failed:', error.message);
      return false;
    }
  }
}

module.exports = NetSuiteClient;
