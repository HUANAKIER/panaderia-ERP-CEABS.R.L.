# Bakery CRM/ERP System - Setup and Installation Guide

## Overview

This is a comprehensive Bakery Customer Relationship Management and Enterprise Resource Planning system built with modern technologies. The system includes:

- **Backend**: Node.js with TypeScript, Express.js, PostgreSQL
- **Frontend**: React with TypeScript, Vite, Tailwind CSS
- **AI Service**: Python with FastAPI, machine learning capabilities
- **Testing**: Comprehensive test suites including security, performance, and accessibility testing

## Prerequisites

Before setting up the project, ensure you have the following installed:

### Required Software

1. **Node.js** (v18 or higher)
   ```bash
   # Check version
   node --version
   npm --version
   ```

2. **PostgreSQL** (v13 or higher)
   ```bash
   # Check version
   psql --version
   ```

3. **Python** (v3.9 or higher)
   ```bash
   # Check version
   python --version
   pip --version
   ```

4. **Git**
   ```bash
   # Check version
   git --version
   ```

### Optional but Recommended

- **Docker** and **Docker Compose** (for containerized setup)
- **Redis** (for caching and session management)

## Installation Steps

### 1. Clone the Repository

```bash
git clone <repository-url>
cd bakery-crm-erp
```

### 2. Database Setup

#### Option A: Local PostgreSQL Installation

1. **Install PostgreSQL** (if not already installed):
   ```bash
   # macOS with Homebrew
   brew install postgresql
   brew services start postgresql
   
   # Ubuntu/Debian
   sudo apt update
   sudo apt install postgresql postgresql-contrib
   sudo systemctl start postgresql
   sudo systemctl enable postgresql
   
   # Windows
   # Download and install from https://www.postgresql.org/download/windows/
   ```

2. **Create Database and User**:
   ```bash
   # Connect to PostgreSQL
   psql -U postgres
   
   # Create database and user
   CREATE DATABASE bakery_crm_erp;
   CREATE USER bakery_user WITH PASSWORD 'your_secure_password';
   GRANT ALL PRIVILEGES ON DATABASE bakery_crm_erp TO bakery_user;
   
   # Create test database
   CREATE DATABASE bakery_test;
   GRANT ALL PRIVILEGES ON DATABASE bakery_test TO bakery_user;
   
   # Exit psql
   \q
   ```

#### Option B: Docker PostgreSQL

```bash
# Run PostgreSQL in Docker
docker run --name bakery-postgres \
  -e POSTGRES_DB=bakery_crm_erp \
  -e POSTGRES_USER=bakery_user \
  -e POSTGRES_PASSWORD=your_secure_password \
  -p 5432:5432 \
  -d postgres:13
```

### 3. Environment Configuration

#### Backend Environment

Create `.env` file in `packages/backend/`:

```bash
cd packages/backend
cp .env.example .env
```

Edit `.env` with your configuration:

```env
# Database Configuration
DB_HOST=localhost
DB_PORT=5432
DB_NAME=bakery_crm_erp
DB_USER=bakery_user
DB_PASSWORD=your_secure_password
DB_POOL_SIZE=20

# Test Database
TEST_DB_NAME=bakery_test

# Application Configuration
NODE_ENV=development
PORT=3000
JWT_SECRET=your_jwt_secret_key_here_make_it_long_and_secure
JWT_EXPIRES_IN=24h

# Security Configuration
BCRYPT_ROUNDS=12
RATE_LIMIT_WINDOW_MS=900000
RATE_LIMIT_MAX_REQUESTS=100

# Email Configuration (optional)
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=your_email@gmail.com
SMTP_PASS=your_app_password

# Redis Configuration (optional)
REDIS_URL=redis://localhost:6379

# File Upload Configuration
UPLOAD_MAX_SIZE=10485760
UPLOAD_ALLOWED_TYPES=image/jpeg,image/png,image/gif,application/pdf

# Monitoring and Logging
LOG_LEVEL=info
ENABLE_REQUEST_LOGGING=true
```

#### Frontend Environment

Create `.env` file in `packages/frontend/`:

```bash
cd packages/frontend
cp .env.example .env
```

Edit `.env`:

```env
VITE_API_BASE_URL=http://localhost:3000/api
VITE_APP_NAME=Bakery CRM/ERP
VITE_APP_VERSION=1.0.0
VITE_ENABLE_PWA=true
```

#### AI Service Environment

Create `.env` file in `packages/ai-service/`:

```bash
cd packages/ai-service
cp .env.example .env
```

Edit `.env`:

```env
DATABASE_URL=postgresql://bakery_user:your_secure_password@localhost:5432/bakery_crm_erp
BACKEND_API_URL=http://localhost:3000/api
AI_SERVICE_PORT=8000
REDIS_URL=redis://localhost:6379
LOG_LEVEL=INFO
```

### 4. Install Dependencies

#### Install Root Dependencies

```bash
# From project root
npm install
```

#### Install Backend Dependencies

```bash
cd packages/backend
npm install
```

#### Install Frontend Dependencies

```bash
cd packages/frontend
npm install
```

#### Install AI Service Dependencies

```bash
cd packages/ai-service
pip install -r requirements.txt
```

### 5. Database Migration

Run database migrations to set up the schema:

```bash
cd packages/backend
npm run migrate
```

If migration script doesn't exist, you can run migrations programmatically:

```bash
npm run dev
# The migrations will run automatically on startup
```

### 6. Build the Project

#### Build Backend

```bash
cd packages/backend
npm run build
```

#### Build Frontend

```bash
cd packages/frontend
npm run build
```

## Running the Application

### Development Mode

#### Start Backend (Terminal 1)

```bash
cd packages/backend
npm run dev
```

The backend will start on `http://localhost:3000`

#### Start Frontend (Terminal 2)

```bash
cd packages/frontend
npm run dev
```

The frontend will start on `http://localhost:5173`

#### Start AI Service (Terminal 3)

```bash
cd packages/ai-service
python -m uvicorn src.main:app --reload --port 8000
```

The AI service will start on `http://localhost:8000`

### Production Mode

#### Build All Services

```bash
# From project root
npm run build:all
```

#### Start Backend

```bash
cd packages/backend
npm start
```

#### Serve Frontend

```bash
cd packages/frontend
npm run preview
# Or use a web server like nginx to serve the dist folder
```

#### Start AI Service

```bash
cd packages/ai-service
python -m uvicorn src.main:app --host 0.0.0.0 --port 8000
```

## Testing

### Run All Tests

```bash
# From project root
npm run test:all
```

### Run Specific Test Suites

#### Backend Tests

```bash
cd packages/backend

# Unit tests
npm test

# Integration tests
npm run test:integration

# Security tests
npm run test:security

# Performance tests
npm run test:performance

# Comprehensive test suite
./scripts/run-comprehensive-tests.sh
```

#### Frontend Tests

```bash
cd packages/frontend

# Unit tests
npm test

# Accessibility tests
npm run test:accessibility

# E2E tests
npm run test:e2e
```

#### AI Service Tests

```bash
cd packages/ai-service

# Python tests
python -m pytest tests/ -v

# Integration tests
python -m pytest tests/test_integration.py -v
```

## Verification

### 1. Health Checks

Check if all services are running:

```bash
# Backend health
curl http://localhost:3000/health

# AI Service health
curl http://localhost:8000/health

# Frontend (open in browser)
open http://localhost:5173
```

### 2. API Documentation

Access API documentation:

- Backend API: `http://localhost:3000/api-docs`
- AI Service API: `http://localhost:8000/docs`

### 3. Database Connection

Verify database connection:

```bash
cd packages/backend
npm run db:check
```

## Troubleshooting

### Common Issues

#### 1. Database Connection Issues

```bash
# Check if PostgreSQL is running
pg_isready -h localhost -p 5432

# Check database exists
psql -U bakery_user -d bakery_crm_erp -c "SELECT version();"
```

#### 2. Port Already in Use

```bash
# Find process using port 3000
lsof -i :3000

# Kill process
kill -9 <PID>
```

#### 3. Node Modules Issues

```bash
# Clear node modules and reinstall
rm -rf node_modules package-lock.json
npm install
```

#### 4. TypeScript Compilation Errors

```bash
# Check TypeScript configuration
npx tsc --noEmit

# Clear TypeScript cache
rm -rf dist/
npm run build
```

#### 5. Test Failures

```bash
# Run tests with verbose output
npm test -- --verbose

# Run specific test file
npm test -- --testPathPattern=penetration-testing.test.ts
```

### Environment-Specific Issues

#### macOS

```bash
# If you encounter permission issues
sudo chown -R $(whoami) ~/.npm
```

#### Windows

```bash
# Use PowerShell or Git Bash
# Ensure Windows Subsystem for Linux (WSL) is set up for better compatibility
```

#### Linux

```bash
# Install build essentials if needed
sudo apt-get install build-essential
```

## Development Workflow

### 1. Code Style and Linting

```bash
# Backend linting
cd packages/backend
npm run lint
npm run lint:fix

# Frontend linting
cd packages/frontend
npm run lint
npm run lint:fix
```

### 2. Pre-commit Hooks

Set up pre-commit hooks:

```bash
# Install husky
npm install --save-dev husky

# Set up pre-commit hook
npx husky add .husky/pre-commit "npm run lint && npm test"
```

### 3. Database Migrations

Create new migration:

```bash
cd packages/backend
npm run migration:create -- --name add_new_feature
```

### 4. Adding New Features

1. Create feature branch
2. Implement feature with tests
3. Run comprehensive test suite
4. Update documentation
5. Create pull request

## Deployment

### Docker Deployment

```bash
# Build Docker images
docker-compose build

# Start all services
docker-compose up -d

# Check logs
docker-compose logs -f
```

### Manual Deployment

1. Set up production environment variables
2. Build all services
3. Set up reverse proxy (nginx)
4. Configure SSL certificates
5. Set up monitoring and logging
6. Configure automated backups

## Security Considerations

1. **Environment Variables**: Never commit `.env` files
2. **Database Security**: Use strong passwords and limit access
3. **JWT Secrets**: Use cryptographically secure random strings
4. **HTTPS**: Always use HTTPS in production
5. **Rate Limiting**: Configure appropriate rate limits
6. **Input Validation**: All inputs are validated and sanitized
7. **SQL Injection**: Use parameterized queries
8. **XSS Protection**: Content Security Policy headers are set

## Performance Optimization

1. **Database Indexing**: Proper indexes are created
2. **Caching**: Redis caching for frequently accessed data
3. **Connection Pooling**: Database connection pooling configured
4. **Asset Optimization**: Frontend assets are minified and compressed
5. **CDN**: Use CDN for static assets in production

## Monitoring and Logging

1. **Application Logs**: Structured logging with Winston
2. **Error Tracking**: Comprehensive error handling
3. **Performance Monitoring**: Built-in performance metrics
4. **Health Checks**: Automated health monitoring
5. **Audit Logging**: All user actions are logged

## Support

For issues and questions:

1. Check this documentation
2. Review error logs
3. Run diagnostic scripts
4. Check GitHub issues
5. Contact development team

## License

This project is licensed under the MIT License. See LICENSE file for details.