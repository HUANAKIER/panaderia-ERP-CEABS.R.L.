"""
Tests for inventory optimization service.
"""

import pytest
import pandas as pd
import numpy as np
from datetime import datetime, timedelta
from unittest.mock import AsyncMock, MagicMock, patch

from src.services.inventory_optimization import InventoryOptimizationService


@pytest.fixture
def inventory_service():
    """Create inventory optimization service instance."""
    return InventoryOptimizationService()


@pytest.fixture
def sample_inventory_data():
    """Create sample inventory data for testing."""
    return pd.DataFrame({
        'id': ['inv_1', 'inv_2', 'inv_3', 'inv_4'],
        'name': ['Flour', 'Sugar', 'Butter', 'Chocolate Chips'],
        'category': ['Baking', 'Baking', 'Dairy', 'Specialty'],
        'current_stock': [50.0, 25.0, 10.0, 5.0],
        'minimum_threshold': [20.0, 15.0, 8.0, 3.0],
        'unit': ['lbs', 'lbs', 'lbs', 'lbs'],
        'unit_cost': [0.50, 0.60, 3.00, 4.00],
        'last_updated': [datetime.utcnow()] * 4
    })


@pytest.fixture
def sample_sales_data():
    """Create sample sales data for consumption analysis."""
    base_date = datetime.utcnow() - timedelta(days=30)
    dates = [base_date + timedelta(days=i) for i in range(30)]
    
    data = []
    for i, date in enumerate(dates):
        data.append({
            'order_id': f'order_{i}',
            'created_at': date,
            'total_amount': 100 + np.random.normal(0, 20),
            'quantity': 5 + np.random.randint(-2, 3),
            'customer_id': f'customer_{i % 10}',
            'product_name': f'Product_{i % 3}',
            'hour_of_day': 9 + (i % 12),
            'day_of_week': date.weekday()
        })
    
    return pd.DataFrame(data)


class TestInventoryOptimizationService:
    """Test cases for inventory optimization service."""
    
    def test_calculate_safety_stock(self, inventory_service):
        """Test safety stock calculation."""
        # Test normal case
        safety_stock = inventory_service._calculate_safety_stock(
            avg_consumption=10.0,
            consumption_std=2.0,
            lead_time_days=3,
            service_level=0.95
        )
        
        assert safety_stock > 0
        assert safety_stock < 20  # Should be reasonable
        
        # Test with higher variability
        high_var_safety = inventory_service._calculate_safety_stock(
            avg_consumption=10.0,
            consumption_std=5.0,
            lead_time_days=3,
            service_level=0.95
        )
        
        assert high_var_safety > safety_stock  # Higher variability = more safety stock
        
        # Test with longer lead time
        long_lead_safety = inventory_service._calculate_safety_stock(
            avg_consumption=10.0,
            consumption_std=2.0,
            lead_time_days=7,
            service_level=0.95
        )
        
        assert long_lead_safety > safety_stock  # Longer lead time = more safety stock
    
    def test_calculate_economic_order_quantity(self, inventory_service):
        """Test EOQ calculation."""
        # Test normal case
        eoq = inventory_service._calculate_economic_order_quantity(
            annual_demand=1000,
            ordering_cost=50.0,
            holding_cost_rate=0.25,
            unit_cost=2.0
        )
        
        assert eoq > 0
        assert eoq < 1000  # Should be less than annual demand
        
        # Test with zero demand
        zero_eoq = inventory_service._calculate_economic_order_quantity(
            annual_demand=0,
            ordering_cost=50.0,
            holding_cost_rate=0.25,
            unit_cost=2.0
        )
        
        assert zero_eoq == 0
        
        # Test with higher demand
        high_demand_eoq = inventory_service._calculate_economic_order_quantity(
            annual_demand=5000,
            ordering_cost=50.0,
            holding_cost_rate=0.25,
            unit_cost=2.0
        )
        
        assert high_demand_eoq > eoq  # Higher demand = larger order quantity
    
    def test_analyze_consumption_patterns(self, inventory_service, sample_sales_data):
        """Test consumption pattern analysis."""
        analysis = inventory_service._analyze_consumption_patterns(
            sample_sales_data, "Flour"
        )
        
        assert 'avg_daily_consumption' in analysis
        assert 'consumption_std' in analysis
        assert 'max_daily_consumption' in analysis
        assert 'trend_factor' in analysis
        
        assert analysis['avg_daily_consumption'] >= 0
        assert analysis['consumption_std'] >= 0
        assert analysis['max_daily_consumption'] >= analysis['avg_daily_consumption']
        assert analysis['trend_factor'] > 0
    
    def test_analyze_consumption_patterns_empty_data(self, inventory_service):
        """Test consumption analysis with empty data."""
        empty_df = pd.DataFrame()
        analysis = inventory_service._analyze_consumption_patterns(empty_df, "Flour")
        
        assert analysis['avg_daily_consumption'] == 0
        assert analysis['consumption_std'] == 0
        assert analysis['max_daily_consumption'] == 0
        assert analysis['trend_factor'] == 1.0
    
    def test_estimate_item_usage_rate(self, inventory_service):
        """Test item usage rate estimation."""
        # Test known ingredients
        flour_rate = inventory_service._estimate_item_usage_rate("All-Purpose Flour")
        assert flour_rate == 0.8  # Flour is used in most products
        
        sugar_rate = inventory_service._estimate_item_usage_rate("Granulated Sugar")
        assert sugar_rate == 0.6  # Sugar is used in many products
        
        chocolate_rate = inventory_service._estimate_item_usage_rate("Dark Chocolate")
        assert chocolate_rate == 0.2  # Chocolate is specialty
        
        # Test unknown ingredient
        unknown_rate = inventory_service._estimate_item_usage_rate("Unknown Ingredient")
        assert unknown_rate == 0.2  # Default rate
    
    def test_calculate_stockout_probability(self, inventory_service):
        """Test stockout probability calculation."""
        # Test normal case
        prob = inventory_service._calculate_stockout_probability(
            current_stock=20.0,
            avg_consumption=5.0,
            consumption_std=1.0,
            days_ahead=7
        )
        
        assert 0 <= prob <= 1
        
        # Test with very low stock
        high_prob = inventory_service._calculate_stockout_probability(
            current_stock=5.0,
            avg_consumption=5.0,
            consumption_std=1.0,
            days_ahead=7
        )
        
        assert high_prob > prob  # Lower stock = higher stockout probability
        
        # Test with very high stock
        low_prob = inventory_service._calculate_stockout_probability(
            current_stock=100.0,
            avg_consumption=5.0,
            consumption_std=1.0,
            days_ahead=7
        )
        
        assert low_prob < prob  # Higher stock = lower stockout probability
        
        # Test with zero consumption
        zero_consumption_prob = inventory_service._calculate_stockout_probability(
            current_stock=20.0,
            avg_consumption=0.0,
            consumption_std=0.0,
            days_ahead=7
        )
        
        assert zero_consumption_prob == 0.0
    
    def test_calculate_carrying_cost_impact(self, inventory_service):
        """Test carrying cost impact calculation."""
        # Test increasing stock
        increase_impact = inventory_service._calculate_carrying_cost_impact(
            current_stock=50.0,
            recommended_stock=60.0,
            unit_cost=2.0,
            holding_cost_rate=0.25
        )
        
        assert increase_impact > 0  # Increasing stock increases costs
        
        # Test decreasing stock
        decrease_impact = inventory_service._calculate_carrying_cost_impact(
            current_stock=50.0,
            recommended_stock=40.0,
            unit_cost=2.0,
            holding_cost_rate=0.25
        )
        
        assert decrease_impact < 0  # Decreasing stock reduces costs
        
        # Test no change
        no_change_impact = inventory_service._calculate_carrying_cost_impact(
            current_stock=50.0,
            recommended_stock=50.0,
            unit_cost=2.0,
            holding_cost_rate=0.25
        )
        
        assert no_change_impact == 0  # No change = no impact
    
    @pytest.mark.asyncio
    async def test_generate_inventory_recommendations_no_data(self, inventory_service):
        """Test inventory recommendations with no data."""
        with patch.object(inventory_service.data_pipeline, 'extract_inventory_data') as mock_inventory:
            mock_inventory.return_value = pd.DataFrame()  # Empty dataframe
            
            recommendations = await inventory_service.generate_inventory_recommendations(
                tenant_id="test_tenant"
            )
            
            assert recommendations == []
    
    @pytest.mark.asyncio
    async def test_generate_inventory_recommendations_success(
        self, inventory_service, sample_inventory_data, sample_sales_data
    ):
        """Test successful inventory recommendations generation."""
        with patch.object(inventory_service.data_pipeline, 'extract_inventory_data') as mock_inventory:
            with patch.object(inventory_service.data_pipeline, 'extract_sales_data') as mock_sales:
                mock_inventory.return_value = sample_inventory_data
                mock_sales.return_value = sample_sales_data
                
                with patch('src.services.inventory_optimization.get_db_session') as mock_session:
                    mock_session.return_value.__aenter__.return_value.add = MagicMock()
                    mock_session.return_value.__aenter__.return_value.commit = AsyncMock()
                    
                    recommendations = await inventory_service.generate_inventory_recommendations(
                        tenant_id="test_tenant"
                    )
                    
                    assert len(recommendations) == len(sample_inventory_data)
                    
                    for rec in recommendations:
                        assert 'item_id' in rec
                        assert 'item_name' in rec
                        assert 'current_stock' in rec
                        assert 'recommended_stock_level' in rec
                        assert 'reorder_point' in rec
                        assert 'optimal_order_quantity' in rec
                        assert 'stockout_probability' in rec
                        assert 'priority' in rec
                        assert 'recommendations' in rec
                        
                        assert rec['current_stock'] >= 0
                        assert rec['recommended_stock_level'] >= 0
                        assert rec['reorder_point'] >= 0
                        assert 0 <= rec['stockout_probability'] <= 1
                        assert rec['priority'] in ['critical', 'high', 'medium', 'low']
    
    def test_calculate_priority(self, inventory_service):
        """Test priority calculation."""
        # Test critical priority
        critical = inventory_service._calculate_priority(
            stockout_prob=0.9,
            current_stock=5.0,
            minimum_threshold=10.0
        )
        assert critical == "critical"
        
        # Test high priority
        high = inventory_service._calculate_priority(
            stockout_prob=0.6,
            current_stock=8.0,
            minimum_threshold=10.0
        )
        assert high == "high"
        
        # Test medium priority
        medium = inventory_service._calculate_priority(
            stockout_prob=0.3,
            current_stock=15.0,
            minimum_threshold=10.0
        )
        assert medium == "medium"
        
        # Test low priority
        low = inventory_service._calculate_priority(
            stockout_prob=0.1,
            current_stock=25.0,
            minimum_threshold=10.0
        )
        assert low == "low"
    
    def test_priority_score(self, inventory_service):
        """Test priority score conversion."""
        assert inventory_service._priority_score("critical") == 4
        assert inventory_service._priority_score("high") == 3
        assert inventory_service._priority_score("medium") == 2
        assert inventory_service._priority_score("low") == 1
        assert inventory_service._priority_score("unknown") == 0
    
    def test_generate_item_recommendations(self, inventory_service):
        """Test item-specific recommendation generation."""
        recommendations = inventory_service._generate_item_recommendations(
            current_stock=5.0,
            recommended_stock=15.0,
            reorder_point=10.0,
            stockout_prob=0.8,
            item_name="Flour"
        )
        
        assert len(recommendations) > 0
        assert any("reorder" in rec.lower() for rec in recommendations)
        assert any("stockout" in rec.lower() for rec in recommendations)
    
    @pytest.mark.asyncio
    async def test_get_shopping_list(
        self, inventory_service, sample_inventory_data, sample_sales_data
    ):
        """Test shopping list generation."""
        with patch.object(inventory_service, 'generate_inventory_recommendations') as mock_recs:
            mock_recs.return_value = [
                {
                    'item_name': 'Flour',
                    'current_stock': 5.0,
                    'reorder_point': 20.0,
                    'optimal_order_quantity': 50.0,
                    'priority': 'critical',
                    'recommendations': ['Reorder immediately']
                },
                {
                    'item_name': 'Sugar',
                    'current_stock': 25.0,
                    'reorder_point': 15.0,
                    'optimal_order_quantity': 30.0,
                    'priority': 'low',
                    'recommendations': ['Stock level optimal']
                }
            ]
            
            result = await inventory_service.get_shopping_list(
                tenant_id="test_tenant",
                days_ahead=7
            )
            
            assert 'shopping_list' in result
            assert 'total_items' in result
            assert 'total_estimated_cost' in result
            
            # Should only include items that need reordering
            shopping_list = result['shopping_list']
            assert len(shopping_list) == 1  # Only flour needs reordering
            assert shopping_list[0]['item_name'] == 'Flour'
            assert shopping_list[0]['priority'] == 'critical'
    
    def test_estimate_unit_cost(self, inventory_service):
        """Test unit cost estimation."""
        # Test known ingredients
        flour_cost = inventory_service._estimate_unit_cost("All-Purpose Flour")
        assert flour_cost == 0.50
        
        butter_cost = inventory_service._estimate_unit_cost("Unsalted Butter")
        assert butter_cost == 3.00
        
        chocolate_cost = inventory_service._estimate_unit_cost("Dark Chocolate")
        assert chocolate_cost == 4.00
        
        # Test unknown ingredient
        unknown_cost = inventory_service._estimate_unit_cost("Unknown Ingredient")
        assert unknown_cost == 1.00  # Default cost


class TestInventoryOptimizationAccuracy:
    """Test cases for inventory optimization accuracy and validation."""
    
    def test_safety_stock_service_levels(self, inventory_service):
        """Test safety stock calculation with different service levels."""
        base_safety = inventory_service._calculate_safety_stock(
            avg_consumption=10.0,
            consumption_std=2.0,
            lead_time_days=3,
            service_level=0.95
        )
        
        higher_service_safety = inventory_service._calculate_safety_stock(
            avg_consumption=10.0,
            consumption_std=2.0,
            lead_time_days=3,
            service_level=0.99
        )
        
        # Higher service level should require more safety stock
        assert higher_service_safety > base_safety
    
    def test_eoq_sensitivity_analysis(self, inventory_service):
        """Test EOQ sensitivity to parameter changes."""
        base_eoq = inventory_service._calculate_economic_order_quantity(
            annual_demand=1000,
            ordering_cost=50.0,
            holding_cost_rate=0.25,
            unit_cost=2.0
        )
        
        # Test ordering cost sensitivity
        high_ordering_eoq = inventory_service._calculate_economic_order_quantity(
            annual_demand=1000,
            ordering_cost=100.0,  # Double ordering cost
            holding_cost_rate=0.25,
            unit_cost=2.0
        )
        
        assert high_ordering_eoq > base_eoq  # Higher ordering cost = larger orders
        
        # Test holding cost sensitivity
        high_holding_eoq = inventory_service._calculate_economic_order_quantity(
            annual_demand=1000,
            ordering_cost=50.0,
            holding_cost_rate=0.50,  # Double holding cost
            unit_cost=2.0
        )
        
        assert high_holding_eoq < base_eoq  # Higher holding cost = smaller orders
    
    def test_stockout_probability_edge_cases(self, inventory_service):
        """Test stockout probability calculation edge cases."""
        # Test with zero variability
        zero_var_prob = inventory_service._calculate_stockout_probability(
            current_stock=35.0,
            avg_consumption=5.0,
            consumption_std=0.0,  # No variability
            days_ahead=7
        )
        
        # With no variability and sufficient stock, probability should be 0
        assert zero_var_prob == 0.0
        
        # Test with insufficient stock and no variability
        insufficient_prob = inventory_service._calculate_stockout_probability(
            current_stock=30.0,
            avg_consumption=5.0,
            consumption_std=0.0,
            days_ahead=7
        )
        
        # Expected consumption = 35, stock = 30, so stockout is certain
        assert insufficient_prob == 1.0
    
    def test_consumption_trend_detection(self, inventory_service):
        """Test trend detection in consumption patterns."""
        # Create sales data with increasing trend
        dates = pd.date_range('2024-01-01', periods=14)
        
        data = []
        for i, date in enumerate(dates):
            # Increasing trend: more orders over time
            quantity = 10 + i * 0.5  # Gradual increase
            data.append({
                'order_id': f'order_{i}',
                'created_at': date,
                'total_amount': quantity * 20,
                'quantity': quantity,
                'customer_id': f'customer_{i % 5}',
                'product_name': 'Test Product',
                'hour_of_day': 10,
                'day_of_week': date.weekday()
            })
        
        sales_df = pd.DataFrame(data)
        
        analysis = inventory_service._analyze_consumption_patterns(sales_df, "Test Item")
        
        # Should detect upward trend
        assert analysis['trend_factor'] > 1.0