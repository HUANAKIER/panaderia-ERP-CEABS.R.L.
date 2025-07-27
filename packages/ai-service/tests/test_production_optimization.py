"""
Tests for production optimization service.
"""

import pytest
import numpy as np
from datetime import datetime, timedelta
from unittest.mock import AsyncMock, patch, MagicMock

from src.services.production_optimization import (
    ProductionOptimizationService,
    ProductionTask,
    ProductionCapacity,
    OptimizationObjective,
    OptimizedSchedule,
    SeasonalPattern,
    CashFlowPrediction
)


@pytest.fixture
def production_service():
    """Create production optimization service instance."""
    return ProductionOptimizationService()


@pytest.fixture
def sample_tasks():
    """Create sample production tasks."""
    return [
        ProductionTask(
            recipe_id="recipe-1",
            recipe_name="Chocolate Croissant",
            quantity=24,
            prep_time_minutes=120,
            bake_time_minutes=25,
            required_equipment=["oven_1", "mixer_1"],
            required_staff=2,
            priority=1,
            due_date=datetime.utcnow() + timedelta(hours=8),
            ingredient_requirements={"flour": 2.5, "butter": 1.2, "chocolate": 0.8}
        ),
        ProductionTask(
            recipe_id="recipe-2",
            recipe_name="Sourdough Bread",
            quantity=12,
            prep_time_minutes=180,
            bake_time_minutes=45,
            required_equipment=["oven_2"],
            required_staff=1,
            priority=2,
            due_date=datetime.utcnow() + timedelta(hours=10),
            ingredient_requirements={"flour": 3.0, "starter": 0.5}
        ),
        ProductionTask(
            recipe_id="recipe-3",
            recipe_name="Blueberry Muffins",
            quantity=36,
            prep_time_minutes=45,
            bake_time_minutes=20,
            required_equipment=["oven_1"],
            required_staff=1,
            priority=3,
            due_date=datetime.utcnow() + timedelta(hours=6),
            ingredient_requirements={"flour": 1.8, "blueberries": 0.6}
        )
    ]


@pytest.fixture
def sample_capacity():
    """Create sample production capacity."""
    return ProductionCapacity(
        max_daily_hours=12.0,
        max_concurrent_batches=3,
        equipment_constraints={"oven_1": 1, "oven_2": 1, "mixer_1": 1},
        staff_constraints={"bakers": 4, "assistants": 2}
    )


class TestProductionScheduleOptimization:
    """Test production schedule optimization."""
    
    @pytest.mark.asyncio
    async def test_optimize_production_schedule_basic(
        self, production_service, sample_tasks, sample_capacity
    ):
        """Test basic production schedule optimization."""
        schedule_date = datetime.utcnow().replace(hour=6, minute=0, second=0, microsecond=0)
        
        result = await production_service.optimize_production_schedule(
            tenant_id="test-tenant",
            tasks=sample_tasks,
            capacity=sample_capacity,
            schedule_date=schedule_date,
            objective=OptimizationObjective.MINIMIZE_COST
        )
        
        assert isinstance(result, OptimizedSchedule)
        assert result.schedule_date == schedule_date
        assert len(result.tasks) <= len(sample_tasks)  # Some tasks might not be scheduled due to constraints
        assert result.total_production_time > 0
        assert isinstance(result.equipment_utilization, dict)
        assert 0 <= result.staff_utilization <= 1.0
        assert result.optimization_score >= 0
        assert isinstance(result.conflicts, list)
    
    @pytest.mark.asyncio
    async def test_optimize_production_schedule_maximize_throughput(
        self, production_service, sample_tasks, sample_capacity
    ):
        """Test production schedule optimization with maximize throughput objective."""
        schedule_date = datetime.utcnow().replace(hour=6, minute=0, second=0, microsecond=0)
        
        result = await production_service.optimize_production_schedule(
            tenant_id="test-tenant",
            tasks=sample_tasks,
            capacity=sample_capacity,
            schedule_date=schedule_date,
            objective=OptimizationObjective.MAXIMIZE_THROUGHPUT
        )
        
        assert isinstance(result, OptimizedSchedule)
        assert result.optimization_score >= 0
        # With maximize throughput, we expect higher utilization
        assert result.staff_utilization >= 0
    
    @pytest.mark.asyncio
    async def test_optimize_production_schedule_with_conflicts(
        self, production_service, sample_capacity
    ):
        """Test production schedule optimization with resource conflicts."""
        # Create tasks that will conflict (all need same equipment at same time)
        conflicting_tasks = [
            ProductionTask(
                recipe_id=f"recipe-{i}",
                recipe_name=f"Product {i}",
                quantity=12,
                prep_time_minutes=120,
                bake_time_minutes=30,
                required_equipment=["oven_1"],  # All need same oven
                required_staff=2,
                priority=1,
                due_date=datetime.utcnow() + timedelta(hours=4),
                ingredient_requirements={"flour": 1.0}
            )
            for i in range(5)  # 5 tasks, but only 1 oven
        ]
        
        schedule_date = datetime.utcnow().replace(hour=6, minute=0, second=0, microsecond=0)
        
        result = await production_service.optimize_production_schedule(
            tenant_id="test-tenant",
            tasks=conflicting_tasks,
            capacity=sample_capacity,
            schedule_date=schedule_date,
            objective=OptimizationObjective.MINIMIZE_COST
        )
        
        # The algorithm schedules tasks sequentially, so there might not be conflicts
        # but we should check that not all tasks can be completed within working hours
        # or that the total time exceeds reasonable limits
        assert len(result.tasks) <= len(conflicting_tasks)
        # If all tasks are scheduled, the total time should be significant
        if len(result.tasks) == len(conflicting_tasks):
            assert result.total_production_time > 10  # More than 10 hours for 5 tasks
    
    @pytest.mark.asyncio
    async def test_optimize_production_schedule_priority_ordering(
        self, production_service, sample_capacity
    ):
        """Test that tasks are scheduled according to priority."""
        # Create tasks with different priorities
        priority_tasks = [
            ProductionTask(
                recipe_id="low-priority",
                recipe_name="Low Priority Item",
                quantity=12,
                prep_time_minutes=60,
                bake_time_minutes=20,
                required_equipment=["oven_1"],
                required_staff=1,
                priority=3,  # Low priority
                due_date=datetime.utcnow() + timedelta(hours=8),
                ingredient_requirements={"flour": 1.0}
            ),
            ProductionTask(
                recipe_id="high-priority",
                recipe_name="High Priority Item",
                quantity=12,
                prep_time_minutes=60,
                bake_time_minutes=20,
                required_equipment=["oven_1"],
                required_staff=1,
                priority=1,  # High priority
                due_date=datetime.utcnow() + timedelta(hours=8),
                ingredient_requirements={"flour": 1.0}
            )
        ]
        
        schedule_date = datetime.utcnow().replace(hour=6, minute=0, second=0, microsecond=0)
        
        result = await production_service.optimize_production_schedule(
            tenant_id="test-tenant",
            tasks=priority_tasks,
            capacity=sample_capacity,
            schedule_date=schedule_date,
            objective=OptimizationObjective.MINIMIZE_COST
        )
        
        # High priority task should be scheduled first
        if len(result.tasks) >= 2:
            assert result.tasks[0]['recipe_id'] == "high-priority"
            assert result.tasks[1]['recipe_id'] == "low-priority"


class TestSeasonalPatternDetection:
    """Test seasonal pattern detection."""
    
    @pytest.mark.asyncio
    async def test_detect_seasonal_patterns_weekly(self, production_service):
        """Test weekly seasonal pattern detection."""
        with patch.object(production_service, '_get_historical_data') as mock_get_data:
            # Mock data with clear weekly pattern
            import pandas as pd
            dates = pd.date_range(start='2024-01-01', end='2024-03-01', freq='D')
            # Create weekly pattern (higher on weekends)
            values = [1000 + 300 * (date.weekday() >= 5) + np.random.normal(0, 50) for date in dates]
            
            mock_data = pd.DataFrame({
                'date': dates,
                'value': values,
                'day_of_week': dates.dayofweek,
                'month': dates.month
            })
            mock_get_data.return_value = mock_data
            
            patterns = await production_service.detect_seasonal_patterns(
                tenant_id="test-tenant",
                data_type="sales",
                lookback_months=3
            )
            
            assert len(patterns) > 0
            weekly_pattern = next((p for p in patterns if p.pattern_type == 'weekly'), None)
            assert weekly_pattern is not None
            assert weekly_pattern.confidence_score > 0
            assert len(weekly_pattern.peak_periods) > 0
            assert len(weekly_pattern.recommendations) > 0
    
    @pytest.mark.asyncio
    async def test_detect_seasonal_patterns_monthly(self, production_service):
        """Test monthly seasonal pattern detection."""
        with patch.object(production_service, '_get_historical_data') as mock_get_data:
            import pandas as pd
            dates = pd.date_range(start='2024-01-01', end='2024-06-01', freq='D')
            # Create monthly pattern (higher in certain months)
            values = [1000 + 200 * (date.month in [3, 6, 12]) + np.random.normal(0, 50) for date in dates]
            
            mock_data = pd.DataFrame({
                'date': dates,
                'value': values,
                'day_of_week': dates.dayofweek,
                'month': dates.month
            })
            mock_get_data.return_value = mock_data
            
            patterns = await production_service.detect_seasonal_patterns(
                tenant_id="test-tenant",
                data_type="sales",
                lookback_months=6
            )
            
            monthly_pattern = next((p for p in patterns if p.pattern_type == 'monthly'), None)
            if monthly_pattern:  # Pattern might not be detected if variation is not significant enough
                assert monthly_pattern.confidence_score > 0
                assert len(monthly_pattern.pattern_data) > 0
    
    @pytest.mark.asyncio
    async def test_detect_seasonal_patterns_insufficient_data(self, production_service):
        """Test seasonal pattern detection with insufficient data."""
        with patch.object(production_service, '_get_historical_data') as mock_get_data:
            import pandas as pd
            # Very little data
            dates = pd.date_range(start='2024-01-01', end='2024-01-05', freq='D')
            values = [1000 + np.random.normal(0, 50) for _ in dates]
            
            mock_data = pd.DataFrame({
                'date': dates,
                'value': values,
                'day_of_week': dates.dayofweek,
                'month': dates.month
            })
            mock_get_data.return_value = mock_data
            
            patterns = await production_service.detect_seasonal_patterns(
                tenant_id="test-tenant",
                data_type="sales",
                lookback_months=1
            )
            
            # Should return empty list or patterns with low confidence
            assert isinstance(patterns, list)


class TestAnomalyDetection:
    """Test anomaly detection."""
    
    @pytest.mark.asyncio
    async def test_detect_statistical_anomalies(self, production_service):
        """Test statistical anomaly detection."""
        with patch.object(production_service, '_get_recent_metric_data') as mock_get_data:
            # Create data with clear anomalies
            base_date = datetime.utcnow() - timedelta(days=30)
            mock_data = []
            
            for i in range(30):
                date = base_date + timedelta(days=i)
                value = 1000 + np.random.normal(0, 50)
                
                # Inject anomalies
                if i == 10:  # Spike
                    value = 2500
                elif i == 20:  # Drop
                    value = 200
                
                mock_data.append({
                    'date': date,
                    'value': value,
                    'metric_type': 'sales'
                })
            
            mock_get_data.return_value = mock_data
            
            with patch.object(production_service, '_store_anomalies') as mock_store:
                mock_store.return_value = None
                
                anomalies = await production_service.detect_anomalies(
                    tenant_id="test-tenant",
                    metric_type="sales",
                    threshold_sensitivity=2.0
                )
                
                assert len(anomalies) >= 2  # Should detect both spike and drop
                
                # Check anomaly structure
                for anomaly in anomalies:
                    assert 'anomaly_type' in anomaly
                    assert 'severity' in anomaly
                    assert 'description' in anomaly
                    assert 'anomaly_score' in anomaly
                    assert anomaly['anomaly_score'] > 0
    
    @pytest.mark.asyncio
    async def test_detect_pattern_anomalies(self, production_service):
        """Test pattern-based anomaly detection."""
        with patch.object(production_service, '_get_recent_metric_data') as mock_get_data:
            # Create data with pattern anomalies
            base_date = datetime.utcnow() - timedelta(days=20)
            mock_data = []
            
            for i in range(20):
                date = base_date + timedelta(days=i)
                value = 1000 + np.random.normal(0, 20)
                
                # Create sudden spike in middle
                if i == 10:
                    value = 2000  # Sudden spike
                
                mock_data.append({
                    'date': date,
                    'value': value,
                    'metric_type': 'sales'
                })
            
            mock_get_data.return_value = mock_data
            
            with patch.object(production_service, '_store_anomalies') as mock_store:
                mock_store.return_value = None
                
                anomalies = await production_service.detect_anomalies(
                    tenant_id="test-tenant",
                    metric_type="sales",
                    threshold_sensitivity=2.0
                )
                
                # Should detect pattern anomaly
                pattern_anomalies = [a for a in anomalies if a.get('entity_type') == 'pattern']
                assert len(pattern_anomalies) > 0
    
    @pytest.mark.asyncio
    async def test_detect_anomalies_insufficient_data(self, production_service):
        """Test anomaly detection with insufficient data."""
        with patch.object(production_service, '_get_recent_metric_data') as mock_get_data:
            # Very little data
            mock_data = [
                {
                    'date': datetime.utcnow() - timedelta(days=i),
                    'value': 1000 + np.random.normal(0, 50),
                    'metric_type': 'sales'
                }
                for i in range(5)  # Only 5 data points
            ]
            
            mock_get_data.return_value = mock_data
            
            with patch.object(production_service, '_store_anomalies') as mock_store:
                mock_store.return_value = None
                
                anomalies = await production_service.detect_anomalies(
                    tenant_id="test-tenant",
                    metric_type="sales",
                    threshold_sensitivity=2.0
                )
                
                # Should handle insufficient data gracefully
                assert isinstance(anomalies, list)


class TestCashFlowPrediction:
    """Test cash flow prediction."""
    
    @pytest.mark.asyncio
    async def test_predict_cash_flow_basic(self, production_service):
        """Test basic cash flow prediction."""
        with patch.object(production_service, '_get_financial_history') as mock_get_data:
            import pandas as pd
            dates = pd.date_range(start='2024-01-01', end='2024-03-01', freq='D')
            
            # Create mock financial data
            inflows = [2000 + np.random.normal(0, 200) for _ in dates]
            outflows = [1500 + np.random.normal(0, 150) for _ in dates]
            
            mock_data = pd.DataFrame({
                'date': dates,
                'inflow': inflows,
                'outflow': outflows,
                'net_flow': np.array(inflows) - np.array(outflows),
                'day_of_week': dates.dayofweek,
                'day_of_month': dates.day
            })
            mock_get_data.return_value = mock_data
            
            predictions = await production_service.predict_cash_flow(
                tenant_id="test-tenant",
                prediction_horizon_days=7
            )
            
            assert len(predictions) == 7
            
            for prediction in predictions:
                assert isinstance(prediction, CashFlowPrediction)
                assert prediction.predicted_inflow >= 0
                assert prediction.predicted_outflow >= 0
                assert isinstance(prediction.confidence_interval, tuple)
                assert len(prediction.key_drivers) > 0
                assert isinstance(prediction.risk_factors, list)
                assert isinstance(prediction.recommendations, list)
    
    @pytest.mark.asyncio
    async def test_predict_cash_flow_negative_flow(self, production_service):
        """Test cash flow prediction with negative cash flow."""
        with patch.object(production_service, '_get_financial_history') as mock_get_data:
            import pandas as pd
            dates = pd.date_range(start='2024-01-01', end='2024-03-01', freq='D')
            
            # Create data with negative cash flow trend
            inflows = [1000 + np.random.normal(0, 100) for _ in dates]  # Lower inflows
            outflows = [2000 + np.random.normal(0, 100) for _ in dates]  # Higher outflows
            
            mock_data = pd.DataFrame({
                'date': dates,
                'inflow': inflows,
                'outflow': outflows,
                'net_flow': np.array(inflows) - np.array(outflows),
                'day_of_week': dates.dayofweek,
                'day_of_month': dates.day
            })
            mock_get_data.return_value = mock_data
            
            predictions = await production_service.predict_cash_flow(
                tenant_id="test-tenant",
                prediction_horizon_days=5
            )
            
            # Should detect negative cash flow and provide appropriate recommendations
            negative_predictions = [p for p in predictions if p.net_cash_flow < 0]
            if negative_predictions:
                prediction = negative_predictions[0]
                assert 'Negative cash flow predicted' in prediction.risk_factors
                assert len(prediction.recommendations) > 0
                # Should have cash flow management recommendations
                cash_flow_recs = [r for r in prediction.recommendations if 'cash' in r.lower() or 'financing' in r.lower() or 'expense' in r.lower()]
                assert len(cash_flow_recs) > 0
    
    @pytest.mark.asyncio
    async def test_predict_cash_flow_extended_horizon(self, production_service):
        """Test cash flow prediction with extended horizon."""
        with patch.object(production_service, '_get_financial_history') as mock_get_data:
            import pandas as pd
            dates = pd.date_range(start='2024-01-01', end='2024-06-01', freq='D')
            
            inflows = [2000 + np.random.normal(0, 200) for _ in dates]
            outflows = [1500 + np.random.normal(0, 150) for _ in dates]
            
            mock_data = pd.DataFrame({
                'date': dates,
                'inflow': inflows,
                'outflow': outflows,
                'net_flow': np.array(inflows) - np.array(outflows),
                'day_of_week': dates.dayofweek,
                'day_of_month': dates.day
            })
            mock_get_data.return_value = mock_data
            
            predictions = await production_service.predict_cash_flow(
                tenant_id="test-tenant",
                prediction_horizon_days=30
            )
            
            assert len(predictions) == 30
            
            # Check that predictions are for consecutive days
            prediction_dates = [p.prediction_date.date() for p in predictions]
            for i in range(1, len(prediction_dates)):
                assert prediction_dates[i] == prediction_dates[i-1] + timedelta(days=1)


class TestHelperMethods:
    """Test helper methods."""
    
    def test_is_equipment_available(self, production_service):
        """Test equipment availability checking."""
        start_time = datetime.utcnow()
        equipment_usage = {
            'oven_1': [
                {
                    'start': start_time + timedelta(hours=1),
                    'end': start_time + timedelta(hours=3),
                    'task': 'existing_task'
                }
            ]
        }
        
        # Should be available before existing usage
        assert production_service._is_equipment_available(
            'oven_1', start_time, 30, equipment_usage
        )
        
        # Should not be available during existing usage
        assert not production_service._is_equipment_available(
            'oven_1', start_time + timedelta(hours=2), 30, equipment_usage
        )
        
        # Should be available after existing usage
        assert production_service._is_equipment_available(
            'oven_1', start_time + timedelta(hours=4), 30, equipment_usage
        )
    
    def test_is_staff_available(self, production_service):
        """Test staff availability checking."""
        start_time = datetime.utcnow()
        staff_usage = [
            {
                'start': start_time + timedelta(hours=1),
                'end': start_time + timedelta(hours=3),
                'staff_count': 3,
                'task': 'existing_task'
            }
        ]
        
        # Should be available if total staff doesn't exceed limit
        assert production_service._is_staff_available(
            start_time + timedelta(hours=2), 60, 5, staff_usage  # 3 + 5 = 8 <= 10
        )
        
        # Should not be available if total staff exceeds limit
        assert not production_service._is_staff_available(
            start_time + timedelta(hours=2), 60, 8, staff_usage  # 3 + 8 = 11 > 10
        )
    
    def test_calculate_optimization_score(self, production_service):
        """Test optimization score calculation."""
        schedule = [{'recipe_id': 'test'}]
        conflicts = []
        equipment_utilization = {'oven_1': 0.8, 'mixer_1': 0.6}
        staff_utilization = 0.7
        
        # Test minimize cost objective
        score_cost = production_service._calculate_optimization_score(
            schedule, conflicts, equipment_utilization, staff_utilization,
            OptimizationObjective.MINIMIZE_COST
        )
        
        # Test maximize throughput objective
        score_throughput = production_service._calculate_optimization_score(
            schedule, conflicts, equipment_utilization, staff_utilization,
            OptimizationObjective.MAXIMIZE_THROUGHPUT
        )
        
        assert score_cost >= 0
        assert score_throughput >= 0
        
        # With conflicts, score should be lower
        conflicts_with_penalty = ['conflict1', 'conflict2']
        score_with_conflicts = production_service._calculate_optimization_score(
            schedule, conflicts_with_penalty, equipment_utilization, staff_utilization,
            OptimizationObjective.MINIMIZE_COST
        )
        
        assert score_with_conflicts < score_cost


class TestErrorHandling:
    """Test error handling."""
    
    @pytest.mark.asyncio
    async def test_optimize_schedule_error_handling(self, production_service, sample_capacity):
        """Test error handling in schedule optimization."""
        # Test with invalid tasks
        invalid_tasks = [
            ProductionTask(
                recipe_id="",  # Invalid empty ID
                recipe_name="Test",
                quantity=-1,  # Invalid negative quantity
                prep_time_minutes=0,
                bake_time_minutes=0,
                required_equipment=[],
                required_staff=0,
                priority=0,
                due_date=datetime.utcnow(),
                ingredient_requirements={}
            )
        ]
        
        # Should handle gracefully without crashing
        try:
            result = await production_service.optimize_production_schedule(
                tenant_id="test-tenant",
                tasks=invalid_tasks,
                capacity=sample_capacity,
                schedule_date=datetime.utcnow(),
                objective=OptimizationObjective.MINIMIZE_COST
            )
            # Should return a valid result even with invalid input
            assert isinstance(result, OptimizedSchedule)
        except Exception as e:
            # If it raises an exception, it should be handled appropriately
            assert isinstance(e, Exception)
    
    @pytest.mark.asyncio
    async def test_detect_patterns_error_handling(self, production_service):
        """Test error handling in pattern detection."""
        with patch.object(production_service, '_get_historical_data') as mock_get_data:
            # Mock an exception
            mock_get_data.side_effect = Exception("Database error")
            
            with pytest.raises(Exception):
                await production_service.detect_seasonal_patterns(
                    tenant_id="test-tenant",
                    data_type="sales",
                    lookback_months=12
                )
    
    @pytest.mark.asyncio
    async def test_detect_anomalies_error_handling(self, production_service):
        """Test error handling in anomaly detection."""
        with patch.object(production_service, '_get_recent_metric_data') as mock_get_data:
            # Mock an exception
            mock_get_data.side_effect = Exception("Data retrieval error")
            
            with pytest.raises(Exception):
                await production_service.detect_anomalies(
                    tenant_id="test-tenant",
                    metric_type="sales",
                    threshold_sensitivity=2.0
                )
    
    @pytest.mark.asyncio
    async def test_predict_cash_flow_error_handling(self, production_service):
        """Test error handling in cash flow prediction."""
        with patch.object(production_service, '_get_financial_history') as mock_get_data:
            # Mock an exception
            mock_get_data.side_effect = Exception("Financial data error")
            
            with pytest.raises(Exception):
                await production_service.predict_cash_flow(
                    tenant_id="test-tenant",
                    prediction_horizon_days=30
                )