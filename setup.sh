#!/bin/bash

# Client Portal Setup Script
# This script sets up the entire client portal application

set -e

echo "🚀 Setting up Client Portal..."

# Check if Docker is running
if ! docker info > /dev/null 2>&1; then
    echo "❌ Docker is not running. Please start Docker and try again."
    exit 1
fi

# Create environment files
echo "📝 Creating environment files..."

# Backend environment
if [ ! -f backend/.env ]; then
    cp backend/env.example backend/.env
    echo "✅ Created backend/.env from template"
    echo "⚠️  Please update backend/.env with your actual values"
else
    echo "ℹ️  backend/.env already exists"
fi

# Sync service environment
if [ ! -f sync-service/.env ]; then
    cp sync-service/env.example sync-service/.env
    echo "✅ Created sync-service/.env from template"
    echo "⚠️  Please update sync-service/.env with your NetSuite credentials"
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
echo "🎉 Setup complete!"
echo ""
echo "Next steps:"
echo "1. Update the environment files with your actual values:"
echo "   - backend/.env (OAuth credentials, JWT secrets)"
echo "   - sync-service/.env (NetSuite credentials)"
echo ""
echo "2. Start the application:"
echo "   npm run dev"
echo ""
echo "3. Access the application:"
echo "   - Frontend: http://localhost:3000"
echo "   - Backend API: http://localhost:3001"
echo "   - Database Admin: http://localhost:8080 (pgAdmin)"
echo "     - Email: admin@clientportal.com"
echo "     - Password: admin"
echo ""
echo "4. Test with sample data:"
echo "   - Email: john.doe@example.com (or jane.smith@example.com)"
echo "   - Use Google/Microsoft OAuth to login"
echo ""
echo "🔐 Security Notes:"
echo "- Change all default passwords and secrets"
echo "- Use HTTPS in production"
echo "- Configure proper CORS origins"
echo "- Set up proper OAuth applications"
echo ""
echo "Happy coding! 🚀"
