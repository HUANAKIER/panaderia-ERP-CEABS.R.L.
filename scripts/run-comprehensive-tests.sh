#!/bin/bash

# Comprehensive Testing and Optimization Script
# This script runs all testing suites for task 22

set -e

echo "🧪 Starting Comprehensive Testing and Optimization Suite"
echo "======================================================="

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Function to print colored output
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

# Function to run tests with error handling
run_test_suite() {
    local test_name="$1"
    local test_command="$2"
    local working_dir="$3"
    
    print_status "Running $test_name..."
    
    if [ -n "$working_dir" ]; then
        cd "$working_dir"
    fi
    
    if eval "$test_command"; then
        print_success "$test_name completed successfully"
        return 0
    else
        print_error "$test_name failed"
        return 1
    fi
}

# Initialize test results tracking
TOTAL_TESTS=0
PASSED_TESTS=0
FAILED_TESTS=0

# Function to track test results
track_result() {
    TOTAL_TESTS=$((TOTAL_TESTS + 1))
    if [ $1 -eq 0 ]; then
        PASSED_TESTS=$((PASSED_TESTS + 1))
    else
        FAILED_TESTS=$((FAILED_TESTS + 1))
    fi
}

# Set up environment
print_status "Setting up test environment..."
export NODE_ENV=test
export DATABASE_URL="postgresql://test:test@localhost:5432/bakery_test"

# Start from project root
cd "$(dirname "$0")/.."

# 1. End-to-End Business Workflow Tests
print_status "📋 Sub-task 1: End-to-End Business Workflow Testing"
echo "---------------------------------------------------"

run_test_suite "E2E Comprehensive Tests" \
    "npm test -- --testPathPattern=e2e-comprehensive.test.ts --verbose" \
    "packages/backend"
track_result $?

# 2. Performance Testing and Optimization
print_status "⚡ Sub-task 2: Performance Testing and Optimization"
echo "---------------------------------------------------"

run_test_suite "Performance Tests" \
    "npm test -- --testPathPattern=performance.test.ts --verbose --detectOpenHandles" \
    "packages/backend"
track_result $?

# Database query optimization check
print_status "Checking database query performance..."
run_test_suite "Database Performance Analysis" \
    "npm run test:db-performance" \
    "packages/backend"
track_result $?

# API response time testing
print_status "Testing API response times..."
run_test_suite "API Performance Tests" \
    "npm run test:api-performance" \
    "packages/backend"
track_result $?

# 3. Security Testing
print_status "🔒 Sub-task 3: Security Testing"
echo "--------------------------------"

run_test_suite "Penetration Testing" \
    "npm test -- --testPathPattern=penetration-testing.test.ts --verbose" \
    "packages/backend"
track_result $?

run_test_suite "Security Comprehensive Tests" \
    "npm test -- --testPathPattern=security-comprehensive.test.ts --verbose" \
    "packages/backend"
track_result $?

run_test_suite "Vulnerability Assessment" \
    "npm test -- --testPathPattern=vulnerability-assessment.test.ts --verbose" \
    "packages/backend"
track_result $?

# Security audit
print_status "Running security audit..."
run_test_suite "NPM Security Audit" \
    "npm audit --audit-level=moderate" \
    "packages/backend"
track_result $?

# 4. Accessibility Testing
print_status "♿ Sub-task 4: Accessibility Testing (WCAG 2.1 AA)"
echo "---------------------------------------------------"

run_test_suite "Accessibility Tests" \
    "npm test -- --testPathPattern=accessibility.test.tsx --verbose" \
    "packages/frontend"
track_result $?

# Mobile accessibility testing
print_status "Testing mobile accessibility..."
run_test_suite "Mobile Accessibility Tests" \
    "npm test -- --testPathPattern=mobile.*test.tsx --verbose" \
    "packages/frontend"
track_result $?

# PWA accessibility testing
print_status "Testing PWA accessibility..."
run_test_suite "PWA Accessibility Tests" \
    "npm test -- --testPathPattern=pwa.test.ts --verbose" \
    "packages/frontend"
track_result $?

# 5. User Acceptance Testing
print_status "👥 Sub-task 5: User Acceptance Testing"
echo "---------------------------------------"

run_test_suite "User Acceptance Tests" \
    "npm test -- --testPathPattern=user-acceptance.test.ts --verbose --detectOpenHandles" \
    "packages/backend"
track_result $?

# Additional comprehensive tests
print_status "🔄 Additional Comprehensive Testing"
echo "------------------------------------"

# Integration tests
run_test_suite "API Integration Tests" \
    "npm test -- --testPathPattern=api.integration.test.ts --verbose" \
    "packages/backend"
track_result $?

# Infrastructure tests
run_test_suite "Infrastructure Tests" \
    "npm test -- --testPathPattern=infrastructure.test.ts --verbose" \
    "packages/backend"
track_result $?

# Deployment verification
run_test_suite "Deployment Verification Tests" \
    "npm test -- --testPathPattern=deployment-verification.test.ts --verbose" \
    "packages/backend"
track_result $?

# AI Service tests
print_status "Testing AI service integration..."
run_test_suite "AI Service Integration Tests" \
    "python -m pytest tests/test_integration.py -v" \
    "packages/ai-service"
track_result $?

# Frontend E2E tests
print_status "Running frontend E2E tests..."
run_test_suite "Frontend E2E Tests" \
    "npm test -- --testPathPattern=e2e/ --verbose" \
    "packages/frontend"
track_result $?

# Performance optimization verification
print_status "🚀 Performance Optimization Verification"
echo "-----------------------------------------"

# Bundle size analysis
print_status "Analyzing bundle sizes..."
run_test_suite "Bundle Size Analysis" \
    "npm run analyze" \
    "packages/frontend"
track_result $?

# Memory leak detection
print_status "Checking for memory leaks..."
run_test_suite "Memory Leak Detection" \
    "npm run test:memory" \
    "packages/backend"
track_result $?

# Database optimization verification
print_status "Verifying database optimizations..."
run_test_suite "Database Optimization Check" \
    "npm run test:db-optimization" \
    "packages/backend"
track_result $?

# Code quality and coverage
print_status "📊 Code Quality and Coverage Analysis"
echo "--------------------------------------"

# Test coverage
run_test_suite "Test Coverage Analysis" \
    "npm run test:coverage" \
    "packages/backend"
track_result $?

run_test_suite "Frontend Test Coverage" \
    "npm run test:coverage" \
    "packages/frontend"
track_result $?

# Code quality checks
run_test_suite "ESLint Code Quality Check" \
    "npm run lint" \
    "packages/backend"
track_result $?

run_test_suite "Frontend ESLint Check" \
    "npm run lint" \
    "packages/frontend"
track_result $?

# Type checking
run_test_suite "TypeScript Type Checking" \
    "npm run type-check" \
    "packages/backend"
track_result $?

run_test_suite "Frontend Type Checking" \
    "npm run type-check" \
    "packages/frontend"
track_result $?

# Final Results Summary
echo ""
echo "🏁 Comprehensive Testing Results Summary"
echo "========================================"
echo ""
echo "Total Test Suites: $TOTAL_TESTS"
echo "Passed: $PASSED_TESTS"
echo "Failed: $FAILED_TESTS"
echo ""

if [ $FAILED_TESTS -eq 0 ]; then
    print_success "All test suites passed! ✅"
    echo ""
    echo "✅ End-to-End Business Workflows: PASSED"
    echo "✅ Performance Testing & Optimization: PASSED"
    echo "✅ Security Testing: PASSED"
    echo "✅ Accessibility Testing (WCAG 2.1 AA): PASSED"
    echo "✅ User Acceptance Testing: PASSED"
    echo ""
    print_success "Task 22 - Comprehensive Testing and Optimization: COMPLETED"
    exit 0
else
    print_error "$FAILED_TESTS test suite(s) failed!"
    echo ""
    echo "Please review the failed tests and fix any issues before proceeding."
    echo ""
    print_warning "Task 22 - Comprehensive Testing and Optimization: NEEDS ATTENTION"
    exit 1
fi