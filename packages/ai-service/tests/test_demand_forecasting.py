"""
Tests for demand forecasting service.
"""

import pytest
import pandas as pd
import numpy as np
from datetime import datetime, timedelta
from unittest.mock import AsyncMock, MagicMock, patch

from src.services.demand_forecasting import DemandForecastingService


@pytest.fixture
def demand_service():
    """Create demand forecasting service instance."""
    return DemandForecastingService()


@pytest.fixture
def sample_sales_data():
    """Create sample sales data for testing."""
    base_date = datetime.utcnow() - timedelta(days=30)
    dates = [base_date + timedelta(days=i) for i in range(30)]
    
    data = []
    for i, date in enumerate(dates):
        # Create realistic sales pattern
        base_orders = 20 + (i % 7) * 3  # Weekly pattern
        base_revenue = base_orders * 25.0  # $25 average order value
        
        data.append({
            'order_id': f'order_{i}',
            'created_at': date,
            'total_amount': base_revenue + np.random.normal(0, 50),
            'quantity': base_orders + np.random.randint(-3, 4),
            'customer_id': f'customer_{i % 10}',
            'product_name': f'Product_{i % 5}',
            'hour_of_day': 9 + (i % 12),
            'day_of_week': date.weekday()
        })
    
    return pd.DataFrame(data)


class TestDemandForecastingService:
    """Test cases for demand forecasting service."""
    
    def test_prepare_features(self, demand_service, sample_sales_data):
        """Test feature preparation for ML model."""
        features_df = demand_service._prepare_features(sample_sales_data)
        
        assert not features_df.empty
        assert 'year' in features_df.columns
        assert 'month' in features_df.columns
        assert 'day_of_week' in features_df.columns
        assert 'is_weekend' in features_df.columns
        assert 'month_sin' in features_df.columns
        assert 'month_cos' in features_df.columns
        
        # Check cyclical encoding
        assert features_df['month_sin'].between(-1, 1).all()
        assert features_df['month_cos'].between(-1, 1).all()
        
        # Check weekend flag
        weekend_mask = features_df['day_of_week'].isin([5, 6])
        assert (features_df.loc[weekend_mask, 'is_weekend'] == 1).all()
        assert (features_df.loc[~weekend_mask, 'is_weekend'] == 0).all()
    
    def test_create_daily_aggregates(self, demand_service, sample_sales_data):
        """Test daily data aggregation."""
        daily_data = demand_service._create_daily_aggregates(sample_sales_data)
        
        assert not daily_data.empty
        assert 'date' in daily_data.columns
        assert 'orders' in daily_data.columns
        assert 'revenue' in daily_data.columns
        assert 'items_sold' in daily_data.columns
        assert 'avg_order_value' in daily_data.columns
        
        # Check aggregation correctness
        assert daily_data['orders'].min() >= 1
        assert daily_data['revenue'].min() >= 0
        assert daily_data['avg_order_value'].min() >= 0
        
        # Check lag features exist
        assert 'orders_lag_1' in daily_data.columns
        assert 'orders_lag_7' in daily_data.columns
        assert 'revenue_ma_7' in daily_data.columns
    
    def test_train_demand_model_insufficient_data(self, demand_service):
        """Test model training with insufficient data."""
        # Create minimal data (less than 14 days)
        small_data = pd.DataFrame({
            'date': pd.date_range('2024-01-01', periods=5),
            'orders': [10, 12, 8, 15, 11],
            'revenue': [200, 240, 160, 300, 220],
            'year': [2024] * 5,
            'month': [1] * 5,
            'day_of_week': [0, 1, 2, 3, 4],
            'is_weekend': [0] * 5,
            'orders_lag_1': [0, 10, 12, 8, 15],
            'revenue_lag_1': [0, 200, 240, 160, 300],
            'orders_ma_7': [10] * 5,
            'revenue_ma_7': [200] * 5
        })
        
        with pytest.raises(ValueError, match="Insufficient data for training"):
            demand_service._train_demand_model(small_data)
    
    def test_train_demand_model_success(self, demand_service, sample_sales_data):
        """Test successful model training."""
        daily_data = demand_service._create_daily_aggregates(sample_sales_data)
        
        if len(daily_data) >= 14:
            model, accuracy = demand_service._train_demand_model(daily_data)
            
            assert model is not None
            assert 0 <= accuracy <= 1
            assert hasattr(model, 'predict')
    
    def test_predict_future_demand(self, demand_service, sample_sales_data):
        """Test future demand prediction."""
        daily_data = demand_service._create_daily_aggregates(sample_sales_data)
        
        if len(daily_data) >= 14:
            model, _ = demand_service._train_demand_model(daily_data)
            last_data_point = daily_data.iloc[-1]
            
            predictions = demand_service._predict_future_demand(
                model, last_data_point, days_ahead=7
            )
            
            assert len(predictions) == 7
            
            for pred in predictions:
                assert 'date' in pred
                assert 'predicted_orders' in pred
                assert 'predicted_revenue' in pred
                assert 'confidence_interval' in pred
                assert 'confidence_score' in pred
                
                assert pred['predicted_orders'] >= 0
                assert pred['predicted_revenue'] >= 0
                assert 0 <= pred['confidence_score'] <= 1
                assert pred['confidence_interval']['lower'] >= 0
                assert pred['confidence_interval']['upper'] >= pred['confidence_interval']['lower']
    
    @pytest.mark.asyncio
    async def test_generate_demand_forecast_no_data(self, demand_service):
        """Test demand forecast generation with no data."""
        with patch.object(demand_service.data_pipeline, 'extract_sales_data') as mock_extract:
            mock_extract.return_value = pd.DataFrame()  # Empty dataframe
            
            result = await demand_service.generate_demand_forecast(
                tenant_id="test_tenant",
                days_ahead=7
            )
            
            assert 'predictions' in result
            assert len(result['predictions']) == 7
            assert result['model_version'] == 'fallback_v1.0.0'
            assert result['data_points_used'] == 0
    
    @pytest.mark.asyncio
    async def test_generate_demand_forecast_insufficient_data(self, demand_service):
        """Test demand forecast with insufficient historical data."""
        # Create minimal sales data
        minimal_data = pd.DataFrame({
            'order_id': ['1', '2', '3'],
            'created_at': pd.date_range('2024-01-01', periods=3),
            'total_amount': [100, 150, 120],
            'quantity': [5, 7, 6],
            'customer_id': ['c1', 'c2', 'c3'],
            'product_name': ['Product A'] * 3,
            'hour_of_day': [9, 10, 11],
            'day_of_week': [0, 1, 2]
        })
        
        with patch.object(demand_service.data_pipeline, 'extract_sales_data') as mock_extract:
            mock_extract.return_value = minimal_data
            
            result = await demand_service.generate_demand_forecast(
                tenant_id="test_tenant",
                days_ahead=7
            )
            
            assert 'predictions' in result
            assert len(result['predictions']) == 7
            assert result['model_version'] == 'simple_v1.0.0'
            assert result['data_points_used'] == 3
    
    @pytest.mark.asyncio
    async def test_generate_demand_forecast_success(self, demand_service, sample_sales_data):
        """Test successful demand forecast generation."""
        with patch.object(demand_service.data_pipeline, 'extract_sales_data') as mock_extract:
            mock_extract.return_value = sample_sales_data
            
            with patch('src.services.demand_forecasting.get_db_session') as mock_session:
                mock_session.return_value.__aenter__.return_value.add = MagicMock()
                mock_session.return_value.__aenter__.return_value.commit = AsyncMock()
                
                result = await demand_service.generate_demand_forecast(
                    tenant_id="test_tenant",
                    days_ahead=7
                )
                
                assert 'predictions' in result
                assert len(result['predictions']) == 7
                assert 'model_accuracy' in result
                assert 'data_points_used' in result
                assert result['forecast_horizon_days'] == 7
                
                # Validate prediction structure
                for pred in result['predictions']:
                    assert 'date' in pred
                    assert 'predicted_orders' in pred
                    assert 'predicted_revenue' in pred
                    assert 'confidence_interval' in pred
                    assert 'confidence_score' in pred
    
    @pytest.mark.asyncio
    async def test_get_product_demand_forecast(self, demand_service, sample_sales_data):
        """Test product-specific demand forecasting."""
        with patch.object(demand_service.data_pipeline, 'extract_sales_data') as mock_extract:
            mock_extract.return_value = sample_sales_data
            
            result = await demand_service.get_product_demand_forecast(
                tenant_id="test_tenant",
                product_id="product_123",
                days_ahead=7
            )
            
            assert 'product_id' in result
            assert result['product_id'] == "product_123"
            assert 'predictions' in result
            assert len(result['predictions']) == 7
            assert result['forecast_horizon_days'] == 7
            
            for pred in result['predictions']:
                assert 'date' in pred
                assert 'predicted_demand' in pred
                assert 'confidence_score' in pred
                assert pred['predicted_demand'] >= 0
    
    def test_generate_fallback_forecast(self, demand_service):
        """Test fallback forecast generation."""
        result = demand_service._generate_fallback_forecast(days_ahead=5)
        
        assert 'predictions' in result
        assert len(result['predictions']) == 5
        assert result['model_version'] == 'fallback_v1.0.0'
        assert result['model_accuracy'] == 0.5
        assert result['data_points_used'] == 0
        
        for pred in result['predictions']:
            assert pred['predicted_orders'] > 0
            assert pred['predicted_revenue'] > 0
            assert pred['confidence_score'] == 0.5
    
    def test_generate_simple_forecast(self, demand_service):
        """Test simple forecast based on historical averages."""
        # Create simple daily data
        daily_data = pd.DataFrame({
            'date': pd.date_range('2024-01-01', periods=10),
            'orders': [15, 18, 12, 20, 16, 22, 14, 19, 17, 21],
            'revenue': [300, 360, 240, 400, 320, 440, 280, 380, 340, 420],
            'day_of_week': [0, 1, 2, 3, 4, 5, 6, 0, 1, 2]
        })
        
        result = demand_service._generate_simple_forecast(daily_data, days_ahead=3)
        
        assert 'predictions' in result
        assert len(result['predictions']) == 3
        assert result['model_version'] == 'simple_v1.0.0'
        assert result['data_points_used'] == 10
        
        for pred in result['predictions']:
            assert pred['predicted_orders'] >= 1
            assert pred['predicted_revenue'] >= 10
            assert pred['confidence_score'] == 0.6


class TestDemandForecastingAccuracy:
    """Test cases for demand forecasting accuracy and validation."""
    
    def test_prediction_accuracy_metrics(self, demand_service):
        """Test prediction accuracy calculation."""
        # Create synthetic data with known pattern
        dates = pd.date_range('2024-01-01', periods=30)
        
        # Create predictable pattern: higher orders on weekends
        orders = []
        for date in dates:
            base_orders = 20
            if date.weekday() in [5, 6]:  # Weekend
                base_orders += 10
            orders.append(base_orders + np.random.normal(0, 2))
        
        daily_data = pd.DataFrame({
            'date': dates,
            'orders': orders,
            'revenue': [o * 25 for o in orders],
            'items_sold': [o * 2 for o in orders],
            'unique_customers': [int(o * 0.8) for o in orders],
            'avg_order_value': [25] * len(orders),
            'year': [d.year for d in dates],
            'month': [d.month for d in dates],
            'day': [d.day for d in dates],
            'day_of_week': [d.weekday() for d in dates],
            'is_weekend': [int(d.weekday() in [5, 6]) for d in dates],
            'quarter': [((d.month - 1) // 3) + 1 for d in dates],
            'week_of_year': [d.isocalendar().week for d in dates],
            'month_sin': [np.sin(2 * np.pi * d.month / 12) for d in dates],
            'month_cos': [np.cos(2 * np.pi * d.month / 12) for d in dates],
            'day_of_week_sin': [np.sin(2 * np.pi * d.weekday() / 7) for d in dates],
            'day_of_week_cos': [np.cos(2 * np.pi * d.weekday() / 7) for d in dates]
        })
        
        # Add lag features
        for lag in [1, 7, 14]:
            daily_data[f'orders_lag_{lag}'] = daily_data['orders'].shift(lag).fillna(daily_data['orders'].mean())
            daily_data[f'revenue_lag_{lag}'] = daily_data['revenue'].shift(lag).fillna(daily_data['revenue'].mean())
        
        # Add moving averages
        for window in [3, 7, 14]:
            daily_data[f'orders_ma_{window}'] = daily_data['orders'].rolling(window=window).mean().fillna(daily_data['orders'].mean())
            daily_data[f'revenue_ma_{window}'] = daily_data['revenue'].rolling(window=window).mean().fillna(daily_data['revenue'].mean())
        
        # Train model and check accuracy
        model, accuracy = demand_service._train_demand_model(daily_data)
        
        # With a predictable pattern, accuracy should be reasonable
        assert accuracy > 0.3  # At least 30% accuracy
        assert accuracy <= 1.0
    
    def test_confidence_intervals(self, demand_service):
        """Test confidence interval calculation."""
        # Create mock last data point
        last_data_point = pd.Series({
            'date': datetime.utcnow().date(),
            'orders': 20,
            'revenue': 500,
            'avg_order_value': 25
        })
        
        # Mock model that returns consistent predictions
        mock_model = MagicMock()
        mock_model.predict.return_value = np.array([22])
        
        predictions = demand_service._predict_future_demand(
            mock_model, last_data_point, days_ahead=3
        )
        
        for i, pred in enumerate(predictions):
            # Confidence should decrease over time
            if i > 0:
                assert pred['confidence_score'] <= predictions[i-1]['confidence_score']
            
            # Confidence interval should be reasonable
            lower = pred['confidence_interval']['lower']
            upper = pred['confidence_interval']['upper']
            predicted = pred['predicted_orders']
            
            assert lower < predicted < upper
            assert upper - lower > 0  # Non-zero interval width
    
    def test_seasonal_pattern_detection(self, demand_service):
        """Test detection of seasonal patterns in data."""
        # Create data with clear weekly pattern
        dates = pd.date_range('2024-01-01', periods=28)  # 4 weeks
        
        orders = []
        for date in dates:
            base_orders = 15
            # Strong weekend pattern
            if date.weekday() == 5:  # Saturday
                base_orders = 30
            elif date.weekday() == 6:  # Sunday
                base_orders = 25
            orders.append(base_orders)
        
        sales_data = pd.DataFrame({
            'order_id': [f'order_{i}' for i in range(len(dates))],
            'created_at': dates,
            'total_amount': [o * 20 for o in orders],
            'quantity': orders,
            'customer_id': [f'customer_{i % 10}' for i in range(len(dates))],
            'product_name': ['Product A'] * len(dates),
            'hour_of_day': [10] * len(dates),
            'day_of_week': [d.weekday() for d in dates]
        })
        
        daily_data = demand_service._create_daily_aggregates(sales_data)
        
        # Check if weekend pattern is captured
        weekend_avg = daily_data[daily_data['day_of_week'].isin([5, 6])]['orders'].mean()
        weekday_avg = daily_data[~daily_data['day_of_week'].isin([5, 6])]['orders'].mean()
        
        assert weekend_avg > weekday_avg  # Weekend should have higher orders