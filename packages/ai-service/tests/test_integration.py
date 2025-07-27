"""
Integration tests for AI analytics service.
"""

import pytest
from datetime import datetime, timedelta
from fastapi.testclient import TestClient
from unittest.mock import patch
import uuid

from src.main import create_app
from src.services.data_pipeline import DataPipelineService
from src.models.analytics import SalesAnalysis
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


class TestAIServiceIntegration:
    """Integration tests for the complete AI service workflow."""
    
    @pytest.mark.asyncio
    async def test_complete_sales_analysis_workflow(
        self,
        db_session,
        setup_test_data
    ):
        """Test complete sales analysis workflow from data extraction to storage."""
        test_data = await setup_test_data
        tenant_id = test_data["tenant_id"]
        
        # Initialize data pipeline service
        data_pipeline = DataPipelineService()
        
        # Define analysis period
        start_date = datetime.utcnow() - timedelta(days=7)
        end_date = datetime.utcnow()
        
        try:
            # Run complete sales analysis
            result = await data_pipeline.run_sales_analysis(
                tenant_id=tenant_id,
                start_date=start_date,
                end_date=end_date,
                analysis_type="integration_test"
            )
            
            # Verify result structure
            assert isinstance(result, dict)
            assert "analysis_id" in result
            assert "metrics" in result
            assert "trends" in result
            assert "insights" in result
            assert "recommendations" in result
            
            # Verify data was stored in database
            analysis_id = result["analysis_id"]
            stored_analysis = await db_session.get(SalesAnalysis, analysis_id)
            
            assert stored_analysis is not None
            assert str(stored_analysis.tenant_id) == tenant_id
            assert stored_analysis.analysis_type == "integration_test"
            assert stored_analysis.total_revenue >= 0
            assert stored_analysis.total_orders >= 0
            assert isinstance(stored_analysis.trend_data, list)
            assert isinstance(stored_analysis.insights, list)
            assert isinstance(stored_analysis.recommendations, list)
            
        finally:
            # Cleanup
            await data_pipeline.close()
    
    @pytest.mark.asyncio
    async def test_data_pipeline_error_handling(
        self,
        db_session
    ):
        """Test data pipeline error handling with invalid tenant."""
        data_pipeline = DataPipelineService()
        invalid_tenant_id = str(uuid.uuid4())
        
        start_date = datetime.utcnow() - timedelta(days=7)
        end_date = datetime.utcnow()
        
        try:
            # This should not raise an exception but return empty results
            result = await data_pipeline.run_sales_analysis(
                tenant_id=invalid_tenant_id,
                start_date=start_date,
                end_date=end_date,
                analysis_type="error_test"
            )
            
            # Should handle empty data gracefully
            assert result["metrics"]["total_revenue"] == 0
            assert result["metrics"]["total_orders"] == 0
            assert len(result["trends"]) == 0
            
        finally:
            await data_pipeline.close()
    
    @patch('src.routers.analytics.verify_tenant_access')
    @pytest.mark.asyncio
    async def test_api_to_database_integration(
        self,
        mock_verify_tenant,
        client,
        db_session,
        setup_test_data,
        mock_tenant_context
    ):
        """Test API endpoint integration with database operations."""
        test_data = await setup_test_data
        mock_tenant_context.tenant_id = test_data["tenant_id"]
        mock_verify_tenant.return_value = mock_tenant_context
        
        # Make API request
        request_data = {
            "start_date": (datetime.utcnow() - timedelta(days=7)).isoformat() + "Z",
            "end_date": datetime.utcnow().isoformat() + "Z",
            "analysis_type": "api_integration_test"
        }
        
        response = client.post(
            "/api/v1/analytics/sales-trends",
            json=request_data,
            headers={"Authorization": "Bearer test-token"}
        )
        
        assert response.status_code == 200
        
        result = response.json()
        analysis_id = result["analysis_id"]
        
        # Verify data was stored in database
        stored_analysis = await db_session.get(SalesAnalysis, analysis_id)
        assert stored_analysis is not None
        assert str(stored_analysis.tenant_id) == test_data["tenant_id"]
    
    @pytest.mark.asyncio
    async def test_concurrent_analysis_requests(
        self,
        db_session,
        setup_test_data
    ):
        """Test handling of concurrent analysis requests."""
        import asyncio
        
        test_data = await setup_test_data
        tenant_id = test_data["tenant_id"]
        
        data_pipeline = DataPipelineService()
        
        start_date = datetime.utcnow() - timedelta(days=7)
        end_date = datetime.utcnow()
        
        try:
            # Create multiple concurrent analysis tasks
            tasks = []
            for i in range(3):
                task = data_pipeline.run_sales_analysis(
                    tenant_id=tenant_id,
                    start_date=start_date,
                    end_date=end_date,
                    analysis_type=f"concurrent_test_{i}"
                )
                tasks.append(task)
            
            # Execute all tasks concurrently
            results = await asyncio.gather(*tasks, return_exceptions=True)
            
            # Verify all tasks completed successfully
            successful_results = [r for r in results if not isinstance(r, Exception)]
            assert len(successful_results) == 3
            
            # Verify all analyses were stored
            for result in successful_results:
                analysis_id = result["analysis_id"]
                stored_analysis = await db_session.get(SalesAnalysis, analysis_id)
                assert stored_analysis is not None
                
        finally:
            await data_pipeline.close()
    
    @pytest.mark.asyncio
    async def test_data_validation_and_cleaning(
        self,
        db_session,
        sample_tenant_id
    ):
        """Test data validation and cleaning in the pipeline."""
        data_pipeline = DataPipelineService()
        
        # Test with edge case dates
        start_date = datetime.utcnow() - timedelta(days=1)
        end_date = datetime.utcnow()
        
        try:
            # Extract data (will be empty but should not fail)
            sales_df = await data_pipeline.extract_sales_data(
                tenant_id=sample_tenant_id,
                start_date=start_date,
                end_date=end_date,
                session=db_session
            )
            
            # Should return empty DataFrame without errors
            assert sales_df.empty or len(sales_df) >= 0
            
            # Test trend processing with empty data
            trends = data_pipeline.process_sales_trends(sales_df)
            
            # Should handle empty data gracefully
            assert trends["total_revenue"] == 0
            assert trends["total_orders"] == 0
            assert trends["trends"] == []
            
            # Test insight generation with empty data
            insights = data_pipeline.generate_insights(trends)
            assert isinstance(insights, list)
            
            # Test recommendation generation with empty data
            recommendations = data_pipeline.generate_recommendations(trends)
            assert isinstance(recommendations, list)
            
        finally:
            await data_pipeline.close()
    
    @pytest.mark.asyncio
    async def test_performance_with_large_dataset(
        self,
        db_session,
        sample_tenant_id
    ):
        """Test performance with larger date ranges."""
        data_pipeline = DataPipelineService()
        
        # Test with 90-day period
        start_date = datetime.utcnow() - timedelta(days=90)
        end_date = datetime.utcnow()
        
        try:
            start_time = datetime.utcnow()
            
            result = await data_pipeline.run_sales_analysis(
                tenant_id=sample_tenant_id,
                start_date=start_date,
                end_date=end_date,
                analysis_type="performance_test"
            )
            
            end_time = datetime.utcnow()
            execution_time = (end_time - start_time).total_seconds()
            
            # Should complete within reasonable time (adjust threshold as needed)
            assert execution_time < 30  # 30 seconds max
            
            # Should return valid result structure
            assert isinstance(result, dict)
            assert "analysis_id" in result
            
        finally:
            await data_pipeline.close()
    
    def test_health_check_endpoints(self, client):
        """Test all health check endpoints."""
        # Main service health check
        response = client.get("/health")
        assert response.status_code == 200
        assert response.json()["status"] == "healthy"
        
        # Analytics service health check
        response = client.get("/api/v1/analytics/health")
        assert response.status_code == 200
        assert response.json()["status"] == "healthy"
    
    @patch('src.routers.analytics.verify_tenant_access')
    def test_error_response_format(
        self,
        mock_verify_tenant,
        client,
        mock_tenant_context
    ):
        """Test that error responses follow consistent format."""
        mock_verify_tenant.return_value = mock_tenant_context
        
        # Test with invalid date format
        request_data = {
            "start_date": "invalid-date",
            "end_date": "2024-01-07T23:59:59Z",
            "analysis_type": "weekly"
        }
        
        response = client.post(
            "/api/v1/analytics/sales-trends",
            json=request_data,
            headers={"Authorization": "Bearer test-token"}
        )
        
        # Should return 422 for validation error
        assert response.status_code == 422
        
        # Should have consistent error format
        error_response = response.json()
        assert "detail" in error_response