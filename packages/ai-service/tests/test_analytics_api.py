"""
Tests for analytics API endpoints.
"""

import pytest
from datetime import datetime, timedelta
from unittest.mock import AsyncMock, patch
from fastapi.testclient import TestClient
import json

from src.main import create_app
from src.middleware.auth import TenantContext


@pytest.fixture
def app():
    """Create test FastAPI app."""
    return create_app()


@pytest.fixture
def client(app):
    """Create test client."""
    return TestClient(app)


@pytest.fixture
def mock_tenant_context(sample_tenant_id):
    """Mock tenant context for authentication."""
    return TenantContext(
        tenant_id=sample_tenant_id,
        user_id="test-user-id",
        user_role="owner"
    )


@pytest.fixture
def auth_headers():
    """Mock authentication headers."""
    return {"Authorization": "Bearer test-token"}


class TestAnalyticsAPI:
    """Test cases for analytics API endpoints."""
    
    @patch('src.routers.analytics.verify_tenant_access')
    @patch('src.services.data_pipeline.DataPipelineService.run_sales_analysis')
    def test_analyze_sales_trends_success(
        self,
        mock_run_analysis,
        mock_verify_tenant,
        client,
        mock_tenant_context,
        auth_headers
    ):
        """Test successful sales trends analysis."""
        # Mock authentication
        mock_verify_tenant.return_value = mock_tenant_context
        
        # Mock analysis result
        mock_analysis_result = {
            "analysis_id": "test-analysis-id",
            "analysis_type": "weekly",
            "period": {
                "start": "2024-01-01T00:00:00",
                "end": "2024-01-07T23:59:59"
            },
            "metrics": {
                "total_revenue": 1500.0,
                "total_orders": 50,
                "average_order_value": 30.0
            },
            "trends": [
                {"date": "2024-01-01", "revenue": 200.0, "orders": 8}
            ],
            "peak_periods": [
                {
                    "type": "hourly",
                    "periods": [{"hour": 8, "revenue": 150.0}]
                }
            ],
            "seasonal_patterns": {
                "day_of_week": [
                    {"day": "Monday", "day_number": 1, "revenue": 300.0}
                ]
            },
            "insights": [
                {
                    "type": "revenue",
                    "title": "Strong Performance",
                    "description": "Revenue exceeded expectations",
                    "impact": "positive"
                }
            ],
            "recommendations": [
                {
                    "type": "inventory",
                    "priority": "medium",
                    "title": "Stock Management",
                    "description": "Consider increasing popular item inventory",
                    "expected_impact": "5-10% revenue increase"
                }
            ],
            "confidence_score": 0.85
        }
        
        mock_run_analysis.return_value = mock_analysis_result
        
        # Make request
        request_data = {
            "start_date": "2024-01-01T00:00:00Z",
            "end_date": "2024-01-07T23:59:59Z",
            "analysis_type": "weekly"
        }
        
        response = client.post(
            "/api/v1/analytics/sales-trends",
            json=request_data,
            headers=auth_headers
        )
        
        assert response.status_code == 200
        
        result = response.json()
        assert result["analysis_id"] == "test-analysis-id"
        assert result["analysis_type"] == "weekly"
        assert result["metrics"]["total_revenue"] == 1500.0
        assert len(result["trends"]) == 1
        assert len(result["insights"]) == 1
        assert len(result["recommendations"]) == 1
    
    @patch('src.routers.analytics.verify_tenant_access')
    def test_analyze_sales_trends_invalid_date_range(
        self,
        mock_verify_tenant,
        client,
        mock_tenant_context,
        auth_headers
    ):
        """Test sales trends analysis with invalid date range."""
        mock_verify_tenant.return_value = mock_tenant_context
        
        # Start date after end date
        request_data = {
            "start_date": "2024-01-07T00:00:00Z",
            "end_date": "2024-01-01T23:59:59Z",
            "analysis_type": "weekly"
        }
        
        response = client.post(
            "/api/v1/analytics/sales-trends",
            json=request_data,
            headers=auth_headers
        )
        
        assert response.status_code == 400
        assert "Start date must be before end date" in response.json()["detail"]
    
    @patch('src.routers.analytics.verify_tenant_access')
    def test_analyze_sales_trends_date_range_too_large(
        self,
        mock_verify_tenant,
        client,
        mock_tenant_context,
        auth_headers
    ):
        """Test sales trends analysis with date range exceeding limit."""
        mock_verify_tenant.return_value = mock_tenant_context
        
        # Date range > 365 days
        start_date = datetime.utcnow() - timedelta(days=400)
        end_date = datetime.utcnow()
        
        request_data = {
            "start_date": start_date.isoformat() + "Z",
            "end_date": end_date.isoformat() + "Z",
            "analysis_type": "weekly"
        }
        
        response = client.post(
            "/api/v1/analytics/sales-trends",
            json=request_data,
            headers=auth_headers
        )
        
        assert response.status_code == 400
        assert "Date range cannot exceed 365 days" in response.json()["detail"]
    
    @patch('src.routers.analytics.verify_tenant_access')
    @patch('src.services.data_pipeline.DataPipelineService.run_sales_analysis')
    def test_analyze_sales_trends_service_error(
        self,
        mock_run_analysis,
        mock_verify_tenant,
        client,
        mock_tenant_context,
        auth_headers
    ):
        """Test sales trends analysis with service error."""
        mock_verify_tenant.return_value = mock_tenant_context
        mock_run_analysis.side_effect = Exception("Service error")
        
        request_data = {
            "start_date": "2024-01-01T00:00:00Z",
            "end_date": "2024-01-07T23:59:59Z",
            "analysis_type": "weekly"
        }
        
        response = client.post(
            "/api/v1/analytics/sales-trends",
            json=request_data,
            headers=auth_headers
        )
        
        assert response.status_code == 500
        assert "Analysis failed" in response.json()["detail"]
    
    @patch('src.routers.analytics.verify_tenant_access')
    def test_get_recent_sales_analyses(
        self,
        mock_verify_tenant,
        client,
        mock_tenant_context,
        auth_headers
    ):
        """Test getting recent sales analyses."""
        mock_verify_tenant.return_value = mock_tenant_context
        
        response = client.get(
            "/api/v1/analytics/sales-trends/recent",
            headers=auth_headers
        )
        
        assert response.status_code == 200
        result = response.json()
        assert isinstance(result, list)
        # Currently returns empty list as placeholder
    
    @patch('src.routers.analytics.verify_tenant_access')
    @patch('src.services.data_pipeline.DataPipelineService.run_sales_analysis')
    def test_get_dashboard_summary_default_period(
        self,
        mock_run_analysis,
        mock_verify_tenant,
        client,
        mock_tenant_context,
        auth_headers
    ):
        """Test dashboard summary with default period."""
        mock_verify_tenant.return_value = mock_tenant_context
        
        mock_analysis_result = {
            "metrics": {
                "total_revenue": 2500.0,
                "total_orders": 75,
                "average_order_value": 33.33
            },
            "insights": [
                {
                    "type": "revenue",
                    "title": "Strong Month",
                    "description": "Revenue up 15%",
                    "impact": "positive"
                },
                {
                    "type": "timing",
                    "title": "Peak Hours",
                    "description": "Morning rush identified",
                    "impact": "informational"
                }
            ],
            "recommendations": [
                {
                    "type": "inventory",
                    "priority": "high",
                    "title": "Stock Alert",
                    "description": "Low flour inventory",
                    "expected_impact": "Prevent stockouts"
                },
                {
                    "type": "marketing",
                    "priority": "medium",
                    "title": "Promotion Opportunity",
                    "description": "Boost afternoon sales",
                    "expected_impact": "10% revenue increase"
                }
            ]
        }
        
        mock_run_analysis.return_value = mock_analysis_result
        
        response = client.get(
            "/api/v1/analytics/dashboard/summary",
            headers=auth_headers
        )
        
        assert response.status_code == 200
        
        result = response.json()
        assert "period" in result
        assert "metrics" in result
        assert "top_insights" in result
        assert "priority_recommendations" in result
        
        # Should limit insights to top 3
        assert len(result["top_insights"]) <= 3
        
        # Should only include high/critical priority recommendations
        for rec in result["priority_recommendations"]:
            assert rec["priority"] in ["high", "critical"]
    
    @patch('src.routers.analytics.verify_tenant_access')
    @patch('src.services.data_pipeline.DataPipelineService.run_sales_analysis')
    def test_get_dashboard_summary_custom_period(
        self,
        mock_run_analysis,
        mock_verify_tenant,
        client,
        mock_tenant_context,
        auth_headers
    ):
        """Test dashboard summary with custom period."""
        mock_verify_tenant.return_value = mock_tenant_context
        
        mock_analysis_result = {
            "metrics": {
                "total_revenue": 500.0,
                "total_orders": 25,
                "average_order_value": 20.0
            },
            "insights": [],
            "recommendations": []
        }
        
        mock_run_analysis.return_value = mock_analysis_result
        
        response = client.get(
            "/api/v1/analytics/dashboard/summary?period=last_7_days",
            headers=auth_headers
        )
        
        assert response.status_code == 200
        
        result = response.json()
        assert result["period"]["days"] == 7
        assert result["metrics"]["total_revenue"] == 500.0
    
    def test_analytics_health_check(self, client):
        """Test analytics health check endpoint."""
        response = client.get("/api/v1/analytics/health")
        
        assert response.status_code == 200
        
        result = response.json()
        assert result["status"] == "healthy"
        assert result["service"] == "analytics"
        assert "timestamp" in result
    
    def test_unauthorized_request(self, client):
        """Test request without authentication."""
        request_data = {
            "start_date": "2024-01-01T00:00:00Z",
            "end_date": "2024-01-07T23:59:59Z",
            "analysis_type": "weekly"
        }
        
        response = client.post(
            "/api/v1/analytics/sales-trends",
            json=request_data
        )
        
        # Should return 403 due to missing authentication
        assert response.status_code == 403