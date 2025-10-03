# Client Portal

A secure client portal serving 3000 customers with OAuth authentication and NetSuite integration.

## Architecture

- **Frontend**: React application with OAuth authentication
- **Backend**: Node.js API server with OAuth middleware
- **Database**: PostgreSQL for storing customer and order data
- **Sync Service**: Background service to sync data from NetSuite

## Features

- OAuth authentication for secure login
- Customer-specific order visibility
- Real-time data sync from NetSuite
- Responsive web interface

## Getting Started

1. Install dependencies:
   ```bash
   npm run install:all
   ```

2. Set up environment variables (see .env.example files in each directory)

3. Start development servers:
   ```bash
   npm run dev
   ```

## Directory Structure

- `/frontend` - React application
- `/backend` - Node.js API server
- `/sync-service` - NetSuite data synchronization service
- `/database` - Database migrations and schema

## Security

- OAuth 2.0 authentication
- Row-level security for customer data isolation
- Secure API endpoints with proper authorization
