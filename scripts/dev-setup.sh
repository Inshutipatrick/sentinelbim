#!/bin/bash
# SentinelBIM — Development Setup Script
# Author: T. Inshuti Abed Patrick · Nankai University
# Usage: bash scripts/dev-setup.sh

set -e

echo "=== SentinelBIM Dev Setup ==="

# Check prerequisites
command -v node  >/dev/null || { echo "ERROR: Node.js not installed"; exit 1; }
command -v docker>/dev/null || { echo "ERROR: Docker not installed"; exit 1; }

# Copy env if not exists
[ -f .env ] || { cp .env.example .env; echo "Created .env from example — fill in secrets"; }

# Start DB + Redis
echo "Starting PostgreSQL and Redis..."
docker-compose -f docker/docker-compose.yml up -d postgres redis

# Wait for postgres
echo "Waiting for PostgreSQL..."
until docker exec sentinelbim-db pg_isready -U sentinel -d sentinelbim 2>/dev/null; do
  sleep 1
done

# Run migrations
echo "Running migrations..."
docker exec -i sentinelbim-db psql -U sentinel -d sentinelbim \
  < database/migrations/001_initial_schema.sql

# Run seeds
echo "Seeding development data..."
docker exec -i sentinelbim-db psql -U sentinel -d sentinelbim \
  < database/seeds/dev_seed.sql

# Install backend deps
echo "Installing backend dependencies..."
cd backend && npm install && cd ..

echo ""
echo "=== Setup complete! ==="
echo "Run 'cd backend && npm run dev' to start the API server"
echo "Open frontend/public/index.html in your browser (or serve with: npx serve frontend/public)"
echo "API: http://localhost:4000  |  Sensor ingest: TCP :4001"
echo ""
echo "Demo credentials:"
echo "  Admin:   admin@sentinelbim.io / demo1234"
echo "  Safety:  safety@sentinelbim.io / demo1234"
echo "  Engineer:engineer@sentinelbim.io / demo1234"
