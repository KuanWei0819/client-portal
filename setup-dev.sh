#!/bin/bash

# Development Setup Script (Without NetSuite)
# This script sets up the client portal for development testing

set -e

echo "🚀 Setting up Client Portal for Development..."

# Check if Docker is running
if ! docker info > /dev/null 2>&1; then
    echo "❌ Docker is not running. Please start Docker and try again."
    exit 1
fi

# Create environment files
echo "📝 Creating environment files..."

# Backend environment with generated secrets
if [ ! -f backend/.env ]; then
    # Generate secure secrets
    SESSION_SECRET=$(openssl rand -base64 32)
    JWT_SECRET=$(openssl rand -base64 32)
    
    cat > backend/.env << EOF
# Database Configuration
DATABASE_URL=postgresql://portal_user:portal_password@localhost:5432/client_portal
DB_HOST=localhost
DB_PORT=5432
DB_NAME=client_portal
DB_USER=portal_user
DB_PASSWORD=portal_password

# Server Configuration
PORT=3001
NODE_ENV=development
SESSION_SECRET=${SESSION_SECRET}
JWT_SECRET=${JWT_SECRET}

# OAuth Configuration (You'll need to set these up)
GOOGLE_CLIENT_ID=your-google-client-id
GOOGLE_CLIENT_SECRET=your-google-client-secret
MICROSOFT_CLIENT_ID=your-microsoft-client-id
MICROSOFT_CLIENT_SECRET=your-microsoft-client-secret

# JWT Configuration
JWT_EXPIRES_IN=24h

# CORS Configuration
FRONTEND_URL=http://localhost:3000
ALLOWED_ORIGINS=http://localhost:3000,http://localhost:3001

# Rate Limiting
RATE_LIMIT_WINDOW_MS=900000
RATE_LIMIT_MAX_REQUESTS=100
EOF
    echo "✅ Created backend/.env with generated secrets"
    echo "⚠️  You'll need to set up OAuth credentials to enable login"
else
    echo "ℹ️  backend/.env already exists"
fi

# Sync service environment (without NetSuite for now)
if [ ! -f sync-service/.env ]; then
    cat > sync-service/.env << EOF
# Database Configuration
DATABASE_URL=postgresql://portal_user:portal_password@localhost:5432/client_portal
DB_HOST=localhost
DB_PORT=5432
DB_NAME=client_portal
DB_USER=portal_user
DB_PASSWORD=portal_password

# NetSuite Configuration (Disabled for development)
# NETSUITE_ACCOUNT_ID=your-netsuite-account-id
# NETSUITE_CONSUMER_KEY=your-netsuite-consumer-key
# NETSUITE_CONSUMER_SECRET=your-netsuite-consumer-secret
# NETSUITE_TOKEN_ID=your-netsuite-token-id
# NETSUITE_TOKEN_SECRET=your-netsuite-token-secret
# NETSUITE_SANDBOX=true

# Sync Configuration
SYNC_INTERVAL_MINUTES=60
SYNC_BATCH_SIZE=100
SYNC_RETRY_ATTEMPTS=3
SYNC_RETRY_DELAY_MS=5000

# Logging
LOG_LEVEL=info
LOG_FILE=sync-service.log

# Rate Limiting
API_RATE_LIMIT_REQUESTS_PER_MINUTE=1000
EOF
    echo "✅ Created sync-service/.env (NetSuite disabled for development)"
else
    echo "ℹ️  sync-service/.env already exists"
fi

# Frontend environment
if [ ! -f frontend/.env ]; then
    cat > frontend/.env << EOF
REACT_APP_API_URL=http://localhost:3001/api
EOF
    echo "✅ Created frontend/.env"
else
    echo "ℹ️  frontend/.env already exists"
fi

# Install dependencies
echo "📦 Installing dependencies..."

# Root dependencies
npm install

# Backend dependencies
echo "Installing backend dependencies..."
cd backend && npm install && cd ..

# Frontend dependencies
echo "Installing frontend dependencies..."
cd frontend && npm install && cd ..

# Sync service dependencies
echo "Installing sync service dependencies..."
cd sync-service && npm install && cd ..

echo "✅ All dependencies installed"

# Start database
echo "🗄️  Starting database..."
cd database
docker-compose up -d postgres
cd ..

# Wait for database to be ready
echo "⏳ Waiting for database to be ready..."
sleep 10

# Run database migrations
echo "🔧 Setting up database schema..."
cd database
docker exec -i client-portal-db psql -U portal_user -d client_portal < schema.sql
echo "✅ Database schema created"

# Insert sample data
echo "📊 Inserting sample data..."
docker exec -i client-portal-db psql -U portal_user -d client_portal < migrations/001_initial_schema.sql
echo "✅ Sample data inserted"
cd ..

echo ""
echo "🎉 Development setup complete!"
echo ""
echo "📋 Next Steps:"
echo ""
echo "1. 🔐 Set up OAuth (Optional for testing):"
echo "   - Read ENVIRONMENT_SETUP.md for detailed instructions"
echo "   - Set up Google/Microsoft OAuth applications"
echo "   - Update backend/.env with your OAuth credentials"
echo ""
echo "2. 🚀 Start the application:"
echo "   npm run dev"
echo ""
echo "3. 🌐 Access the application:"
echo "   - Frontend: http://localhost:3000"
echo "   - Backend API: http://localhost:3001"
echo "   - Database Admin: http://localhost:8080"
echo "     - Email: admin@clientportal.com"
echo "     - Password: admin"
echo ""
echo "4. 🧪 Test with sample data:"
echo "   - The application includes sample customers and orders"
echo "   - You can view the UI and test functionality"
echo "   - OAuth login will be available once you set up credentials"
echo ""
echo "📚 Documentation:"
echo "   - See ENVIRONMENT_SETUP.md for OAuth setup instructions"
echo "   - See README.md for general information"
echo ""
echo "💡 Development Tips:"
echo "   - The sync service won't run without NetSuite credentials (this is expected)"
echo "   - Sample data is sufficient for testing the UI and basic functionality"
echo "   - You can add NetSuite integration later when you have credentials"
echo ""
echo "Happy coding! 🚀"
