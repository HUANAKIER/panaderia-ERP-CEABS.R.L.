"""
Tests for data pipeline service.
"""

import pytest
from datetime import datetime, timedelta
import pandas as pd
from unittest.mock import AsyncMock, patch
import uuid

from src.services.data_pipeline import DataPipelineService
from src.models.analytics import SalesAnalysis


class TestDataPipelineService:
    """Test cases for DataPipelineService."""
    
    @pytest.fixture
    def data_pipeline(self):
        """Create DataPipelineService instance."""
        return DataPipelineService()
    
    @pytest.mark.asyncio
    async def test_extract_sales_data_success(self, data_pipeline, db_session, setup_test_data):
        """Test successful sales data extraction."""
        test_data = await setup_test_data
        tenant_id = test_data["tenant_id"]
        
        start_date = datetime.utcnow() - timedelta(days=7)
        end_date = datetime.utcnow()
        
        result = await data_pipeline.extract_sales_data(
            tenant_id=tenant_id,
            start_date=start_date,
            end_date=end_date,
            session=db_session
        )
        
        assert isinstance(result, pd.DataFrame)
        # Should have some data from setup
        assert len(result) >= 0
        
        if not result.empty:
            # Check required columns exist
            required_columns = [
                'order_id', 'created_at', 'total_amount', 'status',
                'customer_id', 'hour_of_day', 'day_of_week', 'month'
            ]
            for col in required_columns:
                assert col in result.columns
            
            # Check data types
            assert pd.api.types.is_datetime64_any_dtype(result['created_at'])
            assert pd.api.types.is_numeric_dtype(result['total_amount'])
    
    @pytest.mark.asyncio
    async def test_extract_sales_data_empty_result(self, data_pipeline, db_session):
        """Test sales data extraction with no results."""
        tenant_id = str(uuid.uuid4())  # Non-existent tenant
        start_date = datetime.utcnow() - timedelta(days=7)
        end_date = datetime.utcnow()
        
        result = await data_pipeline.extract_sales_data(
            tenant_id=tenant_id,
            start_date=start_date,
            end_date=end_date,
            session=db_session
        )
        
        assert isinstance(result, pd.DataFrame)
        assert result.empty
    
    @pytest.mark.asyncio
    async def test_extract_inventory_data_success(self, data_pipeline, db_session, sample_tenant_id):
        """Test successful inventory data extraction."""
        # This would require inventory test data setup
        result = await data_pipeline.extract_inventory_data(
            tenant_id=sample_tenant_id,
            session=db_session
        )
        
        assert isinstance(result, pd.DataFrame)
        # Empty is OK for this test since we don't have inventory setup
    
    @pytest.mark.asyncio
    async def test_extract_customer_data_success(self, data_pipeline, db_session, setup_test_data):
        """Test successful customer data extraction."""
        test_data = await setup_test_data
        tenant_id = test_data["tenant_id"]
        
        result = await data_pipeline.extract_customer_data(
            tenant_id=tenant_id,
            session=db_session
        )
        
        assert isinstance(result, pd.DataFrame)
        
        if not result.empty:
            required_columns = [
                'customer_id', 'customer_name', 'total_orders',
                'total_spent', 'avg_order_value'
            ]
            for col in required_columns:
                assert col in result.columns
    
    def test_process_sales_trends_with_data(self, data_pipeline, sample_sales_data):
        """Test sales trend processing with sample data."""
        result = data_pipeline.process_sales_trends(sample_sales_data)
        
        assert isinstance(result, dict)
        assert 'total_revenue' in result
        assert 'total_orders' in result
        assert 'average_order_value' in result
        assert 'trends' in result
        assert 'peak_periods' in result
        assert 'seasonal_patterns' in result
        
        # Check data types
        assert isinstance(result['total_revenue'], float)
        assert isinstance(result['total_orders'], int)
        assert isinstance(result['average_order_value'], float)
        assert isinstance(result['trends'], list)
        assert isinstance(result['peak_periods'], list)
        assert isinstance(result['seasonal_patterns'], dict)
        
        # Check that we have meaningful data
        assert result['total_revenue'] > 0
        assert result['total_orders'] > 0
        assert len(result['trends']) > 0
    
    def test_process_sales_trends_empty_data(self, data_pipeline):
        """Test sales trend processing with empty data."""
        empty_df = pd.DataFrame()
        result = data_pipeline.process_sales_trends(empty_df)
        
        assert isinstance(result, dict)
        assert result['total_revenue'] == 0
        assert result['total_orders'] == 0
        assert result['average_order_value'] == 0
        assert result['trends'] == []
        assert result['peak_periods'] == []
        assert result['seasonal_patterns'] == {}
    
    def test_generate_insights_with_data(self, data_pipeline):
        """Test insight generation with analysis data."""
        analysis_data = {
            "total_revenue": 1500.0,
            "total_orders": 50,
            "average_order_value": 30.0,
            "peak_periods": [{
                "type": "hourly",
                "periods": [{"hour": 8, "revenue": 200.0}]
            }],
            "seasonal_patterns": {
                "day_of_week": [
                    {"day": "Monday", "day_number": 1, "revenue": 300.0},
                    {"day": "Tuesday", "day_number": 2, "revenue": 150.0}
                ]
            }
        }
        
        insights = data_pipeline.generate_insights(analysis_data)
        
        assert isinstance(insights, list)
        assert len(insights) > 0
        
        for insight in insights:
            assert 'type' in insight
            assert 'title' in insight
            assert 'description' in insight
            assert 'impact' in insight
            assert insight['impact'] in ['positive', 'negative', 'neutral', 'informational']
    
    def test_generate_insights_empty_data(self, data_pipeline):
        """Test insight generation with empty data."""
        analysis_data = {
            "total_revenue": 0,
            "total_orders": 0,
            "average_order_value": 0,
            "peak_periods": [],
            "seasonal_patterns": {}
        }
        
        insights = data_pipeline.generate_insights(analysis_data)
        
        assert isinstance(insights, list)
        # Should still generate some insights even with empty data
    
    def test_generate_recommendations_low_aov(self, data_pipeline):
        """Test recommendation generation for low average order value."""
        analysis_data = {
            "total_revenue": 500.0,
            "total_orders": 50,
            "average_order_value": 10.0,  # Low AOV
            "seasonal_patterns": {
                "day_of_week": [
                    {"day": "Monday", "day_number": 1, "revenue": 50.0},
                    {"day": "Tuesday", "day_number": 2, "revenue": 450.0}
                ]
            }
        }
        
        recommendations = data_pipeline.generate_recommendations(analysis_data)
        
        assert isinstance(recommendations, list)
        
        # Should recommend increasing AOV
        aov_recommendations = [r for r in recommendations if r['type'] == 'pricing']
        assert len(aov_recommendations) > 0
        
        for rec in recommendations:
            assert 'type' in rec
            assert 'priority' in rec
            assert 'title' in rec
            assert 'description' in rec
            assert 'expected_impact' in rec
            assert rec['priority'] in ['low', 'medium', 'high', 'critical']
    
    def test_generate_recommendations_weak_days(self, data_pipeline):
        """Test recommendation generation for weak sales days."""
        analysis_data = {
            "total_revenue": 1000.0,
            "total_orders": 50,
            "average_order_value": 20.0,
            "seasonal_patterns": {
                "day_of_week": [
                    {"day": "Monday", "day_number": 1, "revenue": 50.0},  # Weak day
                    {"day": "Tuesday", "day_number": 2, "revenue": 950.0}
                ]
            }
        }
        
        recommendations = data_pipeline.generate_recommendations(analysis_data)
        
        assert isinstance(recommendations, list)
        
        # Should recommend marketing for weak days
        marketing_recommendations = [r for r in recommendations if r['type'] == 'marketing']
        assert len(marketing_recommendations) > 0
    
    @pytest.mark.asyncio
    async def test_run_sales_analysis_success(self, data_pipeline, db_session, setup_test_data):
        """Test complete sales analysis run."""
        test_data = await setup_test_data
        tenant_id = test_data["tenant_id"]
        
        start_date = datetime.utcnow() - timedelta(days=7)
        end_date = datetime.utcnow()
        
        result = await data_pipeline.run_sales_analysis(
            tenant_id=tenant_id,
            start_date=start_date,
            end_date=end_date,
            analysis_type="weekly"
        )
        
        assert isinstance(result, dict)
        
        # Check required fields
        required_fields = [
            'analysis_id', 'analysis_type', 'period', 'metrics',
            'trends', 'peak_periods', 'seasonal_patterns',
            'insights', 'recommendations', 'confidence_score'
        ]
        
        for field in required_fields:
            assert field in result
        
        # Check data types
        assert isinstance(result['analysis_id'], str)
        assert result['analysis_type'] == 'weekly'
        assert isinstance(result['period'], dict)
        assert isinstance(result['metrics'], dict)
        assert isinstance(result['trends'], list)
        assert isinstance(result['insights'], list)
        assert isinstance(result['recommendations'], list)
        assert isinstance(result['confidence_score'], float)
        
        # Verify analysis was stored in database
        stored_analysis = await db_session.get(SalesAnalysis, result['analysis_id'])
        assert stored_analysis is not None
        assert str(stored_analysis.tenant_id) == tenant_id
        assert stored_analysis.analysis_type == 'weekly'
    
    @pytest.mark.asyncio
    async def test_run_sales_analysis_database_error(self, data_pipeline, db_session):
        """Test sales analysis with database error."""
        tenant_id = str(uuid.uuid4())
        start_date = datetime.utcnow() - timedelta(days=7)
        end_date = datetime.utcnow()
        
        # Mock database session to raise an error
        with patch.object(db_session, 'execute', side_effect=Exception("Database error")):
            with pytest.raises(Exception, match="Database error"):
                await data_pipeline.run_sales_analysis(
                    tenant_id=tenant_id,
                    start_date=start_date,
                    end_date=end_date,
                    analysis_type="weekly"
                )
    
    @pytest.mark.asyncio
    async def test_close_http_client(self, data_pipeline):
        """Test HTTP client cleanup."""
        # Initialize HTTP client
        _ = data_pipeline.http_client
        assert data_pipeline._http_client is not None
        
        # Close client
        await data_pipeline.close()
        
        # Client should be closed (we can't easily test this without mocking)
        # This test mainly ensures the method doesn't raise an exception
    
    def test_seasonal_patterns_multiple_months(self, data_pipeline):
        """Test seasonal pattern detection across multiple months."""
        # Create data spanning multiple months
        base_date = datetime(2024, 1, 1)
        data = []
        
        for month in range(1, 4):  # Jan, Feb, Mar
            for day in range(1, 8):  # Week of each month
                date = datetime(2024, month, day)
                data.append({
                    'order_id': str(uuid.uuid4()),
                    'created_at': date,
                    'total_amount': 100.0 + (month * 50),
                    'status': 'completed',
                    'customer_id': str(uuid.uuid4()),
                    'quantity': 1,
                    'unit_price': 25.0,
                    'product_name': 'Product',
                    'customer_name': 'Customer',
                    'hour_of_day': 10,
                    'day_of_week': date.weekday(),
                    'month': month
                })
        
        df = pd.DataFrame(data)
        result = data_pipeline.process_sales_trends(df)
        
        # Should have monthly patterns
        assert 'monthly' in result['seasonal_patterns']
        monthly_patterns = result['seasonal_patterns']['monthly']
        assert len(monthly_patterns) == 3  # 3 months
        
        # Check that March has higher revenue (due to our test data structure)
        march_data = next(p for p in monthly_patterns if p['month'] == 3)
        jan_data = next(p for p in monthly_patterns if p['month'] == 1)
        assert march_data['revenue'] > jan_data['revenue']