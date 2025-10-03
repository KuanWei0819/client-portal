# Environment Setup Guide

## Overview
This guide will help you configure the environment files for the client portal. You'll need to update two main environment files and set up OAuth applications.

## 1. Backend Environment File (`backend/.env`)

### Required Changes:

#### 🔐 **CRITICAL - Change These Secrets**
```bash
# Generate secure random strings for these
SESSION_SECRET=your-very-secure-session-secret-here
JWT_SECRET=your-very-secure-jwt-secret-here
```

#### 🌐 **OAuth Setup (Required for Login)**

You need to set up OAuth applications with Google and/or Microsoft:

**For Google OAuth:**
1. Go to [Google Cloud Console](https://console.cloud.google.com/)
2. Create a new project or select existing one
3. Enable Google+ API
4. Go to "Credentials" → "Create Credentials" → "OAuth 2.0 Client IDs"
5. Set authorized redirect URI: `http://localhost:3001/api/auth/google/callback`
6. Copy the Client ID and Client Secret

```bash
GOOGLE_CLIENT_ID=your-actual-google-client-id
GOOGLE_CLIENT_SECRET=your-actual-google-client-secret
```

**For Microsoft OAuth:**
1. Go to [Azure Portal](https://portal.azure.com/)
2. Go to "Azure Active Directory" → "App registrations"
3. Click "New registration"
4. Set redirect URI: `http://localhost:3001/api/auth/microsoft/callback`
5. Copy the Application (client) ID and create a client secret

```bash
MICROSOFT_CLIENT_ID=your-actual-microsoft-client-id
MICROSOFT_CLIENT_SECRET=your-actual-microsoft-client-secret
```

#### 🗄️ **Database (Can Keep Defaults for Development)**
```bash
DATABASE_URL=postgresql://portal_user:portal_password@localhost:5432/client_portal
DB_HOST=localhost
DB_PORT=5432
DB_NAME=client_portal
DB_USER=portal_user
DB_PASSWORD=portal_password
```

## 2. Sync Service Environment File (`sync-service/.env`)

### 🚫 **NetSuite Credentials (Not Required for Initial Setup)**

Since you don't have NetSuite credentials yet, you can:

**Option A: Skip NetSuite for now**
```bash
# Comment out or leave as placeholders
# NETSUITE_ACCOUNT_ID=your-netsuite-account-id
# NETSUITE_CONSUMER_KEY=your-netsuite-consumer-key
# NETSUITE_CONSUMER_SECRET=your-netsuite-consumer-secret
# NETSUITE_TOKEN_ID=your-netsuite-token-id
# NETSUITE_TOKEN_SECRET=your-netsuite-token-secret
# NETSUITE_SANDBOX=true
```

**Option B: Use Mock Data**
The application includes sample data, so you can test the portal without NetSuite integration.

### 🔧 **Sync Configuration (Can Keep Defaults)**
```bash
SYNC_INTERVAL_MINUTES=60
SYNC_BATCH_SIZE=100
SYNC_RETRY_ATTEMPTS=3
SYNC_RETRY_DELAY_MS=5000
LOG_LEVEL=info
```

## 3. Frontend Environment File (`frontend/.env`)

This file is already created and should work as-is:
```bash
REACT_APP_API_URL=http://localhost:3001/api
```

## 🚀 **Quick Start (Without OAuth Setup)**

If you want to test the application quickly without setting up OAuth:

### Option 1: Use Sample Data Only
1. Skip OAuth setup for now
2. The application will show sample orders and customers
3. You can still test the UI and functionality

### Option 2: Mock Authentication
You can temporarily modify the authentication to bypass OAuth for testing.

## 📋 **Step-by-Step Setup Process**

### For Development Testing:

1. **Generate secure secrets:**
   ```bash
   # Generate random strings
   openssl rand -base64 32  # Use this for SESSION_SECRET
   openssl rand -base64 32  # Use this for JWT_SECRET
   ```

2. **Update backend/.env:**
   ```bash
   nano backend/.env
   # Replace the placeholder values with your generated secrets
   ```

3. **Leave sync-service/.env as-is for now:**
   ```bash
   # NetSuite credentials can be added later
   ```

4. **Start the application:**
   ```bash
   npm run dev
   ```

### For Production:

1. Set up OAuth applications (Google/Microsoft)
2. Get NetSuite credentials
3. Use strong, unique secrets
4. Configure HTTPS
5. Set up proper domain names

## 🔍 **Testing Without OAuth**

If you want to test the application without OAuth setup, you can:

1. **Use the sample data** - The database includes sample customers and orders
2. **Mock the authentication** - Temporarily disable OAuth checks
3. **Focus on the UI** - Test the frontend components and layouts

## ❓ **Common Questions**

**Q: Do I need both Google and Microsoft OAuth?**
A: No, you can use just one. Customers can choose which provider to use.

**Q: What if I don't have NetSuite credentials?**
A: The application will work with sample data. You can add NetSuite integration later.

**Q: Can I change the database credentials?**
A: Yes, but make sure to update both the .env files and the Docker configuration.

**Q: What about production deployment?**
A: For production, you'll need:
- Real OAuth applications with production URLs
- NetSuite production credentials
- HTTPS certificates
- Strong, unique secrets
- Proper domain configuration

## 🆘 **Need Help?**

If you run into issues:
1. Check the logs in each service
2. Verify environment variables are loaded correctly
3. Ensure Docker is running
4. Check that ports 3000, 3001, and 5432 are available
