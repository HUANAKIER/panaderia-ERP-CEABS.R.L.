# AI Analytics Service

The AI Analytics Service provides machine learning-powered insights and analytics for the Bakery CRM/ERP system. It processes business data to generate sales trends, demand forecasts, customer insights, and automated recommendations.

## Features

### Core Analytics
- **Sales Trend Analysis**: Historical sales analysis with pattern detection
- **Demand Forecasting**: Predictive analytics for inventory planning
- **Customer Insights**: Behavior analysis and segmentation
- **Inventory Optimization**: AI-driven stock level recommendations
- **Anomaly Detection**: Automated detection of unusual business patterns

### Data Processing
- **Real-time Data Pipeline**: Extracts and processes data from the main database
- **Multi-tenant Support**: Complete data isolation between tenants
- **Scalable Architecture**: Handles large datasets efficiently
- **Error Handling**: Robust error handling and data validation

## Architecture

```
┌─────────────────┐    ┌──────────────────┐    ┌─────────────────┐
│   FastAPI       │    │  Data Pipeline   │    │   PostgreSQL    │
│   REST API      │◄──►│   Service        │◄──►│   Database      │
└─────────────────┘    └──────────────────┘    └─────────────────┘
         │                        │                       │
         ▼                        ▼                       ▼
┌─────────────────┐    ┌──────────────────┐    ┌─────────────────┐
│   ML Models     │    │  Analytics       │    │   AI Results    │
│   & Algorithms  │    │  Processing      │    │   Storage       │
└─────────────────┘    └──────────────────┘    └─────────────────┘
```

## Technology Stack

- **Framework**: FastAPI with Python 3.9+
- **Database**: PostgreSQL with AsyncPG
- **ML Libraries**: Pandas, NumPy, Scikit-learn
- **Authentication**: JWT-based with tenant isolation
- **Testing**: Pytest with async support
- **Documentation**: OpenAPI/Swagger

## Installation

### Prerequisites
- Python 3.9 or higher
- PostgreSQL database
- Access to main bakery CRM database

### Setup
1. Install dependencies:
   ```bash
   pip install -r requirements.txt
   ```

2. Set up environment variables:
   ```bash
   export AI_SERVICE_DATABASE_URL="postgresql+asyncpg://user:pass@localhost/bakery_crm"
   export AI_SERVICE_JWT_SECRET_KEY="your-secret-key"
   export AI_SERVICE_BACKEND_SERVICE_URL="http://localhost:8000"
   ```

3. Run database migrations:
   ```bash
   python3 -c "import asyncio; from src.database import init_db; asyncio.run(init_db())"
   ```

4. Start the service:
   ```bash
   python3 -m uvicorn src.main:app --host 0.0.0.0 --port 8001
   ```

## API Endpoints

### Analytics
- `POST /api/v1/analytics/sales-trends` - Generate sales trend analysis
- `GET /api/v1/analytics/sales-trends/recent` - Get recent analyses
- `GET /api/v1/analytics/dashboard/summary` - Get dashboard summary

### Insights
- `GET /api/v1/insights/business-recommendations` - Get AI recommendations
- `GET /api/v1/insights/customer-insights` - Get customer behavior insights
- `GET /api/v1/insights/anomalies` - Get detected anomalies
- `GET /api/v1/insights/predictions/demand` - Get demand predictions

### Health
- `GET /health` - Service health check
- `GET /api/v1/analytics/health` - Analytics module health check

## Usage Examples

### Sales Trend Analysis
```bash
curl -X POST "http://localhost:8001/api/v1/analytics/sales-trends" \
  -H "Authorization: Bearer YOUR_JWT_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "start_date": "2024-01-01T00:00:00Z",
    "end_date": "2024-01-31T23:59:59Z",
    "analysis_type": "monthly"
  }'
```

### Dashboard Summary
```bash
curl -X GET "http://localhost:8001/api/v1/analytics/dashboard/summary?period=last_30_days" \
  -H "Authorization: Bearer YOUR_JWT_TOKEN"
```

## Data Models

### Sales Analysis
Stores comprehensive sales trend analysis results including:
- Revenue metrics and order statistics
- Trend data points and seasonal patterns
- Peak period identification
- Business insights and recommendations

### Demand Forecast
Stores predictive analytics results:
- Product-level demand predictions
- Confidence intervals and accuracy metrics
- Feature importance analysis
- Model versioning information

### Customer Insights
Stores customer behavior analysis:
- Purchase patterns and frequency
- Customer segmentation data
- Churn probability analysis
- Personalized recommendations

### Inventory Optimization
Stores inventory management recommendations:
- Optimal stock levels and reorder points
- Consumption rate predictions
- Stockout probability analysis
- Cost impact assessments

### Anomaly Detection
Stores detected business anomalies:
- Anomaly scoring and severity levels
- Potential causes and recommended actions
- Status tracking and resolution notes
- Historical anomaly patterns

## Testing

### Run All Tests
```bash
npm run test
# or
python3 -m pytest tests/ -v
```

### Run Specific Test Categories
```bash
# Unit tests only
npm run test:unit

# Integration tests only
npm run test:integration

# API tests only
npm run test:api

# With coverage report
npm run test:coverage
```

### Test Structure
- `tests/test_models.py` - Database model tests
- `tests/test_data_pipeline.py` - Data processing tests
- `tests/test_analytics_api.py` - API endpoint tests
- `tests/test_integration.py` - End-to-end integration tests

## Development

### Code Quality
```bash
# Format code
npm run format

# Lint code
npm run lint

# Type checking
npm run type-check
```

### Development Server
```bash
npm run dev
```

### Structure Validation
```bash
python3 validate_structure.py
```

## Configuration

### Environment Variables
- `AI_SERVICE_DATABASE_URL` - Database connection string
- `AI_SERVICE_DEBUG` - Enable debug mode (default: false)
- `AI_SERVICE_JWT_SECRET_KEY` - JWT signing key
- `AI_SERVICE_BACKEND_SERVICE_URL` - Main backend service URL
- `AI_SERVICE_ALLOWED_ORIGINS` - CORS allowed origins

### Model Configuration
- `AI_SERVICE_MODEL_CACHE_TTL` - Model cache time-to-live (seconds)
- `AI_SERVICE_PREDICTION_BATCH_SIZE` - Batch size for predictions
- `AI_SERVICE_DATA_SYNC_INTERVAL` - Data synchronization interval
- `AI_SERVICE_MAX_HISTORICAL_DAYS` - Maximum historical data range

## Monitoring

### Health Checks
The service provides health check endpoints for monitoring:
- Basic service health at `/health`
- Analytics module health at `/api/v1/analytics/health`

### Logging
Structured logging is implemented using `structlog` with:
- Request/response logging
- Error tracking and debugging
- Performance metrics
- Business event logging

### Metrics
Key metrics tracked:
- Analysis execution time
- Data processing volume
- Prediction accuracy
- API response times
- Error rates by endpoint

## Security

### Authentication
- JWT-based authentication with tenant isolation
- Role-based access control (Owner, Manager, Employee)
- Token expiration and refresh handling

### Data Protection
- Multi-tenant data isolation at database level
- Input validation and sanitization
- SQL injection prevention
- Rate limiting and request throttling

## Deployment

### Docker Support
```dockerfile
FROM python:3.9-slim
WORKDIR /app
COPY requirements.txt .
RUN pip install -r requirements.txt
COPY src/ ./src/
EXPOSE 8001
CMD ["python", "-m", "uvicorn", "src.main:app", "--host", "0.0.0.0", "--port", "8001"]
```

### Production Considerations
- Use production WSGI server (Gunicorn + Uvicorn)
- Configure proper database connection pooling
- Set up monitoring and alerting
- Implement proper logging aggregation
- Configure load balancing for high availability

## Contributing

1. Follow PEP 8 style guidelines
2. Write comprehensive tests for new features
3. Update documentation for API changes
4. Use type hints for better code clarity
5. Ensure all tests pass before submitting

## License

This project is part of the Bakery CRM/ERP system and follows the same licensing terms.