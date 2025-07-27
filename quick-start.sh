#!/bin/bash

# Bakery CRM/ERP Quick Start Script
# This script helps you get the project running quickly

set -e

echo "🥖 Bakery CRM/ERP System - Quick Start"
echo "======================================"

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

print_status() {
    echo -e "${BLUE}[INFO]${NC} $1"
}

print_success() {
    echo -e "${GREEN}[SUCCESS]${NC} $1"
}

print_warning() {
    echo -e "${YELLOW}[WARNING]${NC} $1"
}

print_error() {
    echo -e "${RED}[ERROR]${NC} $1"
}

# Check prerequisites
check_prerequisites() {
    print_status "Checking prerequisites..."
    
    # Check Node.js
    if ! command -v node &> /dev/null; then
        print_error "Node.js is not installed. Please install Node.js 18 or higher."
        exit 1
    fi
    
    NODE_VERSION=$(node --version | cut -d'v' -f2 | cut -d'.' -f1)
    if [ "$NODE_VERSION" -lt 18 ]; then
        print_error "Node.js version 18 or higher is required. Current version: $(node --version)"
        exit 1
    fi
    
    # Check npm
    if ! command -v npm &> /dev/null; then
        print_error "npm is not installed."
        exit 1
    fi
    
    # Check PostgreSQL
    if ! command -v psql &> /dev/null; then
        print_warning "PostgreSQL client not found. Make sure PostgreSQL is installed and running."
    fi
    
    # Check Python
    if ! command -v python &> /dev/null && ! command -v python3 &> /dev/null; then
        print_warning "Python is not installed. AI service will not be available."
    fi
    
    print_success "Prerequisites check completed"
}

# Setup environment files
setup_environment() {
    print_status "Setting up environment files..."
    
    # Backend environment
    if [ ! -f "packages/backend/.env" ]; then
        cp packages/backend/.env.example packages/backend/.env
        print_success "Created packages/backend/.env"
        print_warning "Please edit packages/backend/.env with your database credentials"
    fi
    
    # Frontend environment
    if [ ! -f "packages/frontend/.env" ]; then
        cp packages/frontend/.env.example packages/frontend/.env
        print_success "Created packages/frontend/.env"
    fi
    
    # AI service environment
    if [ ! -f "packages/ai-service/.env" ]; then
        cp packages/ai-service/.env.example packages/ai-service/.env
        print_success "Created packages/ai-service/.env"
        print_warning "Please edit packages/ai-service/.env with your database credentials"
    fi
}

# Install dependencies
install_dependencies() {
    print_status "Installing dependencies..."
    
    # Install root dependencies
    npm install
    
    # Install backend dependencies
    print_status "Installing backend dependencies..."
    cd packages/backend && npm install && cd ../..
    
    # Install frontend dependencies
    print_status "Installing frontend dependencies..."
    cd packages/frontend && npm install && cd ../..
    
    # Install AI service dependencies (if Python is available)
    if command -v python &> /dev/null || command -v python3 &> /dev/null; then
        print_status "Installing AI service dependencies..."
        cd packages/ai-service
        if command -v python3 &> /dev/null; then
            python3 -m pip install -r requirements.txt
        else
            python -m pip install -r requirements.txt
        fi
        cd ../..
    fi
    
    print_success "Dependencies installed successfully"
}

# Database setup
setup_database() {
    print_status "Setting up database..."
    
    # Check if PostgreSQL is running
    if pg_isready -h localhost -p 5432 &> /dev/null; then
        print_success "PostgreSQL is running"
        
        # Try to create database (this might fail if it already exists, which is fine)
        print_status "Creating database (if it doesn't exist)..."
        createdb -h localhost -U postgres bakery_crm_erp 2>/dev/null || true
        createdb -h localhost -U postgres bakery_test 2>/dev/null || true
        
        print_success "Database setup completed"
    else
        print_warning "PostgreSQL is not running or not accessible"
        print_warning "Please start PostgreSQL and create the database manually:"
        echo "  createdb bakery_crm_erp"
        echo "  createdb bakery_test"
    fi
}

# Build the project
build_project() {
    print_status "Building the project..."
    
    # Build backend
    cd packages/backend && npm run build && cd ../..
    
    # Build frontend
    cd packages/frontend && npm run build && cd ../..
    
    print_success "Project built successfully"
}

# Start services
start_services() {
    print_status "Starting services..."
    
    print_success "Quick start completed! 🎉"
    echo ""
    echo "To start the development servers:"
    echo "1. Backend:  cd packages/backend && npm run dev"
    echo "2. Frontend: cd packages/frontend && npm run dev"
    echo "3. AI Service: cd packages/ai-service && python -m uvicorn src.main:app --reload --port 8000"
    echo ""
    echo "Or run all services at once:"
    echo "npm run dev"
    echo ""
    echo "Access the application:"
    echo "- Frontend: http://localhost:5173"
    echo "- Backend API: http://localhost:3000"
    echo "- AI Service: http://localhost:8000"
    echo ""
    echo "For more detailed setup instructions, see SETUP_GUIDE.md"
}

# Main execution
main() {
    check_prerequisites
    setup_environment
    install_dependencies
    setup_database
    build_project
    start_services
}

# Run main function
main