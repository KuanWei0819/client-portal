#!/bin/bash

# Generate secure secrets for the client portal
echo "🔐 Generating secure secrets for Client Portal..."
echo ""

# Generate secrets
SESSION_SECRET=$(openssl rand -base64 32)
JWT_SECRET=$(openssl rand -base64 32)

echo "Generated Secrets:"
echo "=================="
echo ""
echo "SESSION_SECRET=${SESSION_SECRET}"
echo ""
echo "JWT_SECRET=${JWT_SECRET}"
echo ""
echo "📝 Copy these values to your backend/.env file"
echo ""
echo "⚠️  Keep these secrets secure and don't share them!"
echo ""
echo "💡 You can also run: ./generate-secrets.sh > secrets.txt"
echo "   to save them to a file"
