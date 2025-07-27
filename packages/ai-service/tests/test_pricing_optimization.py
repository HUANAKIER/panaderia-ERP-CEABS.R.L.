"""
Tests for pricing optimization service.
"""

import pytest
import pandas as pd
import numpy as np
from datetime import datetime, timedelta
from unittest.mock import AsyncMock, MagicMock, patch

from src.services.pricing_optimization import PricingOptimizationService


@pytest.fixture
def pricing_service():
    """Create pricing optimization service instance."""
    return PricingOptimizationService()


@pytest.fixture
def sample_sales_data():
    """Create sample sales data with price variations for testing."""
    base_date = datetime.utcnow() - timedelta(days=60)
    
    data = []
    products = ['Croissant', 'Coffee Cake', 'Sourdough Bread']
    
    for i in range(200):
        date = base_date + timedelta(days=np.random.randint(0, 60))
        product = np.random.choice(products)
        
        # Create price variations for testing elasticity
        base_prices = {'Croissant': 3.50, 'Coffee Cake': 18.00, 'Sourdough Bread': 6.00}
        base_price = base_prices[product]
        
        # Add some price variation (±20%)
        price_variation = np.random.uniform(0.8, 1.2)
        unit_price = base_price * price_variation
        
        # Simulate demand response to price (higher price = lower quantity, with some noise)
        price_elasticity = -1.2  # Typical elasticity
        quantity_multiplier = (base_price / unit_price) ** abs(price_elasticity)
        base_quantity = 5
        quantity = max(1, int(base_quantity * quantity_multiplier * np.random.uniform(0.8, 1.2)))
        
        data.append({
            'order_id': f'order_{i}',
            'created_at': date,
            'product_name': product,
            'unit_price': round(unit_price, 2),
            'quantity': quantity,
            'total_amount': round(unit_price * quantity, 2),
            'customer_id': f'customer_{i % 20}',
            'hour_of_day': np.random.choice([8, 9, 10, 17, 18]),
            'day_of_week': date.weekday()
        })
    
    return pd.DataFrame(data)


class TestPricingOptimizationService:
    """Test cases for pricing optimization service."""
    
    def test_calculate_price_elasticity_sufficient_data(self, pricing_service, sample_sales_data):
        """Test price elasticity calculation with sufficient data."""
        elasticity, confidence = pricing_service._calculate_price_elasticity(
            sample_sales_data, 'Croissant'
        )
        
        assert elasticity <= 0  # Should be negative for normal goods
        assert elasticity >= -5  # Should be within reasonable bounds
        assert 0 <= confidence <= 1
    
    def test_calculate_price_elasticity_insufficient_data(self, pricing_service):
        """Test price elasticity calculation with insufficient data."""
        # Create minimal data
        minimal_data = pd.DataFrame({
            'product_name': ['Croissant'] * 3,
            'created_at': pd.date_range('2024-01-01', periods=3),
            'unit_price': [3.50, 3.60, 3.40],
            'quantity': [5, 4, 6],
            'total_amount': [17.50, 14.40, 20.40]
        })
        
        elasticity, confidence = pricing_service._calculate_price_elasticity(
            minimal_data, 'Croissant'
        )
        
        # Should return default values
        assert elasticity == -1.0
        assert confidence == 0.5
    
    def test_calculate_price_elasticity_empty_data(self, pricing_service):
        """Test price elasticity calculation with empty data."""
        empty_df = pd.DataFrame()
        
        elasticity, confidence = pricing_service._calculate_price_elasticity(
            empty_df, 'Croissant'
        )
        
        assert elasticity == 0.0
        assert confidence == 0.0
    
    def test_calculate_optimal_price_normal_elasticity(self, pricing_service):
        """Test optimal price calculation with normal elasticity."""
        optimal_price, expected_demand = pricing_service._calculate_optimal_price(
            current_price=10.0,
            marginal_cost=4.0,
            elasticity=-1.5,
            current_demand=20.0
        )
        
        assert optimal_price > 0
        assert optimal_price >= 4.0 * 1.2  # At least 20% markup over marginal cost
        assert optimal_price <= 10.0 * 2   # Max 2x current price
        assert expected_demand > 0
    
    def test_calculate_optimal_price_inelastic_demand(self, pricing_service):
        """Test optimal price calculation with inelastic demand."""
        optimal_price, expected_demand = pricing_service._calculate_optimal_price(
            current_price=10.0,
            marginal_cost=4.0,
            elasticity=-0.05,  # Very inelastic
            current_demand=20.0
        )
        
        # For inelastic goods, should suggest price increase
        assert optimal_price > 10.0
        assert expected_demand > 0
        assert expected_demand < 20.0  # Some demand reduction expected
    
    def test_analyze_competitor_pricing(self, pricing_service):
        """Test competitor pricing analysis."""
        analysis = pricing_service._analyze_competitor_pricing('Chocolate Cake', 25.0)
        
        assert 'market_price_range' in analysis
        assert 'average_market_price' in analysis
        assert 'competitor_prices' in analysis
        assert 'current_position' in analysis
        assert 'price_percentile' in analysis
        
        assert analysis['market_price_range']['min'] > 0
        assert analysis['market_price_range']['max'] > analysis['market_price_range']['min']
        assert len(analysis['competitor_prices']) > 0
        assert analysis['current_position'] in ['below_market', 'competitive', 'above_market']
        assert 0 <= analysis['price_percentile'] <= 100
    
    def test_calculate_revenue_impact(self, pricing_service):
        """Test revenue impact calculation."""
        impact = pricing_service._calculate_revenue_impact(
            current_price=10.0,
            optimal_price=12.0,
            current_demand=100.0,
            expected_demand=90.0,
            marginal_cost=4.0
        )
        
        assert 'current_revenue' in impact
        assert 'optimal_revenue' in impact
        assert 'revenue_change' in impact
        assert 'revenue_change_percent' in impact
        assert 'current_profit' in impact
        assert 'optimal_profit' in impact
        assert 'profit_change' in impact
        assert 'profit_change_percent' in impact
        
        # Check calculations
        assert impact['current_revenue'] == 1000.0  # 10 * 100
        assert impact['optimal_revenue'] == 1080.0  # 12 * 90
        assert impact['current_profit'] == 600.0    # (10 - 4) * 100
        assert impact['optimal_profit'] == 720.0    # (12 - 4) * 90
    
    def test_estimate_marginal_cost(self, pricing_service):
        """Test marginal cost estimation."""
        # Test known product categories
        bread_cost = pricing_service._estimate_marginal_cost('Sourdough Bread', 5.00)
        assert bread_cost == 5.00 * 0.4  # 40% of selling price
        
        cake_cost = pricing_service._estimate_marginal_cost('Chocolate Cake', 20.00)
        assert cake_cost == 20.00 * 0.3  # 30% of selling price
        
        croissant_cost = pricing_service._estimate_marginal_cost('Butter Croissant', 4.00)
        assert croissant_cost == 4.00 * 0.5  # 50% of selling price
        
        # Test unknown product
        unknown_cost = pricing_service._estimate_marginal_cost('Unknown Product', 10.00)
        assert unknown_cost == 10.00 * 0.4  # Default 40%
    
    def test_generate_pricing_recommendations(self, pricing_service):
        """Test pricing recommendation generation."""
        recommendations = pricing_service._generate_pricing_recommendations(
            product_name='Croissant',
            current_price=3.50,
            optimal_price=4.00,
            market_analysis={
                'current_position': 'below_market',
                'average_market_price': 4.25
            },
            revenue_impact={
                'profit_change_percent': 15.0
            },
            elasticity=-1.2,
            confidence=0.8
        )
        
        assert len(recommendations) > 0
        assert all(isinstance(rec, str) for rec in recommendations)
        
        # Should suggest price increase
        assert any('increase' in rec.lower() for rec in recommendations)
    
    @pytest.mark.asyncio
    async def test_generate_pricing_recommendations_no_data(self, pricing_service):
        """Test pricing recommendations with no data."""
        with patch.object(pricing_service.data_pipeline, 'extract_sales_data') as mock_extract:
            mock_extract.return_value = pd.DataFrame()  # Empty dataframe
            
            result = await pricing_service.generate_pricing_recommendations(
                tenant_id="test_tenant"
            )
            
            assert 'pricing_recommendations' in result
            assert result['pricing_recommendations'] == []
    
    @pytest.mark.asyncio
    async def test_generate_pricing_recommendations_success(self, pricing_service, sample_sales_data):
        """Test successful pricing recommendations generation."""
        with patch.object(pricing_service.data_pipeline, 'extract_sales_data') as mock_extract:
            mock_extract.return_value = sample_sales_data
            
            result = await pricing_service.generate_pricing_recommendations(
                tenant_id="test_tenant"
            )
            
            assert 'pricing_recommendations' in result
            assert 'total_products_analyzed' in result
            assert 'analysis_period' in result
            assert 'generated_at' in result
            assert 'tenant_id' in result
            
            recommendations = result['pricing_recommendations']
            assert len(recommendations) > 0
            
            for rec in recommendations:
                assert 'product_name' in rec
                assert 'current_price' in rec
                assert 'optimal_price' in rec
                assert 'price_change' in rec
                assert 'price_change_percent' in rec
                assert 'elasticity' in rec
                assert 'confidence_score' in rec
                assert 'market_analysis' in rec
                assert 'revenue_impact' in rec
                assert 'recommendations' in rec
                assert 'priority' in rec
                
                assert rec['current_price'] > 0
                assert rec['optimal_price'] > 0
                assert rec['elasticity'] <= 0
                assert 0 <= rec['confidence_score'] <= 1
                assert rec['priority'] in ['high', 'medium', 'low', 'monitor']
    
    @pytest.mark.asyncio
    async def test_generate_pricing_recommendations_specific_product(
        self, pricing_service, sample_sales_data
    ):
        """Test pricing recommendations for specific product."""
        with patch.object(pricing_service.data_pipeline, 'extract_sales_data') as mock_extract:
            mock_extract.return_value = sample_sales_data
            
            result = await pricing_service.generate_pricing_recommendations(
                tenant_id="test_tenant",
                product_name="Croissant"
            )
            
            recommendations = result['pricing_recommendations']
            
            # Should only analyze the specified product
            assert len(recommendations) <= 1
            if recommendations:
                assert recommendations[0]['product_name'] == "Croissant"
    
    def test_calculate_priority(self, pricing_service):
        """Test priority calculation."""
        # Test high priority
        high_priority = pricing_service._calculate_priority(
            profit_impact=20.0,
            confidence=0.9
        )
        assert high_priority == "high"
        
        # Test medium priority
        medium_priority = pricing_service._calculate_priority(
            profit_impact=8.0,
            confidence=0.7
        )
        assert medium_priority == "medium"
        
        # Test low priority
        low_priority = pricing_service._calculate_priority(
            profit_impact=3.0,
            confidence=0.6
        )
        assert low_priority == "low"
        
        # Test monitor priority
        monitor_priority = pricing_service._calculate_priority(
            profit_impact=-2.0,
            confidence=0.8
        )
        assert monitor_priority == "monitor"
    
    def test_priority_score(self, pricing_service):
        """Test priority score conversion."""
        assert pricing_service._priority_score("high") == 3
        assert pricing_service._priority_score("medium") == 2
        assert pricing_service._priority_score("low") == 1
        assert pricing_service._priority_score("monitor") == 0
        assert pricing_service._priority_score("unknown") == 0
    
    @pytest.mark.asyncio
    async def test_analyze_pricing_trends_no_data(self, pricing_service):
        """Test pricing trend analysis with no data."""
        with patch.object(pricing_service.data_pipeline, 'extract_sales_data') as mock_extract:
            mock_extract.return_value = pd.DataFrame()  # Empty dataframe
            
            result = await pricing_service.analyze_pricing_trends(
                tenant_id="test_tenant"
            )
            
            assert 'pricing_trends' in result
            assert result['pricing_trends'] == []
    
    @pytest.mark.asyncio
    async def test_analyze_pricing_trends_success(self, pricing_service, sample_sales_data):
        """Test successful pricing trend analysis."""
        with patch.object(pricing_service.data_pipeline, 'extract_sales_data') as mock_extract:
            mock_extract.return_value = sample_sales_data
            
            result = await pricing_service.analyze_pricing_trends(
                tenant_id="test_tenant",
                days_back=30
            )
            
            assert 'pricing_trends' in result
            assert 'analysis_period_days' in result
            assert 'generated_at' in result
            assert 'tenant_id' in result
            
            assert result['analysis_period_days'] == 30
            
            trends = result['pricing_trends']
            for trend in trends:
                assert 'product_name' in trend
                assert 'trend_direction' in trend
                assert 'price_change_per_week' in trend
                assert 'current_price' in trend
                assert 'price_volatility' in trend
                assert 'weeks_analyzed' in trend
                
                assert trend['trend_direction'] in ['increasing', 'decreasing', 'stable']
                assert trend['current_price'] > 0
                assert trend['price_volatility'] >= 0
                assert trend['weeks_analyzed'] > 0


class TestPricingOptimizationAccuracy:
    """Test cases for pricing optimization accuracy and validation."""
    
    def test_elasticity_calculation_accuracy(self, pricing_service):
        """Test price elasticity calculation with known data patterns."""
        # Create synthetic data with known elasticity
        dates = pd.date_range('2024-01-01', periods=50)
        
        data = []
        for i, date in enumerate(dates):
            # Create price pattern: alternating between $3.00 and $4.00
            price = 3.00 if i % 2 == 0 else 4.00
            
            # Create demand response with known elasticity of -1.5
            base_quantity = 10
            if price == 4.00:  # Higher price
                quantity = int(base_quantity * (3.00/4.00)**1.5)  # Apply elasticity
            else:
                quantity = base_quantity
            
            # Add some noise
            quantity = max(1, quantity + np.random.randint(-1, 2))
            
            data.append({
                'product_name': 'Test Product',
                'created_at': date,
                'unit_price': price,
                'quantity': quantity,
                'total_amount': price * quantity
            })
        
        test_df = pd.DataFrame(data)
        
        elasticity, confidence = pricing_service._calculate_price_elasticity(
            test_df, 'Test Product'
        )
        
        # Should detect negative elasticity (normal good)
        assert elasticity < 0
        # Should be reasonably close to -1.5 (within reasonable bounds due to noise)
        assert -3.0 <= elasticity <= -0.5
        assert confidence > 0.3  # Should have reasonable confidence
    
    def test_optimal_pricing_bounds(self, pricing_service):
        """Test that optimal pricing stays within reasonable bounds."""
        test_cases = [
            # (current_price, marginal_cost, elasticity, current_demand)
            (10.0, 4.0, -1.5, 100.0),
            (5.0, 2.0, -0.8, 50.0),
            (20.0, 8.0, -2.0, 25.0),
        ]
        
        for current_price, marginal_cost, elasticity, current_demand in test_cases:
            optimal_price, expected_demand = pricing_service._calculate_optimal_price(
                current_price, marginal_cost, elasticity, current_demand
            )
            
            # Optimal price should be above marginal cost
            assert optimal_price >= marginal_cost * 1.2
            
            # Optimal price should not be more than 2x current price
            assert optimal_price <= current_price * 2
            
            # Expected demand should be positive
            assert expected_demand > 0
            
            # For normal goods with negative elasticity, higher price should mean lower demand
            if elasticity < -0.1 and optimal_price > current_price:
                assert expected_demand <= current_demand
    
    def test_revenue_optimization_logic(self, pricing_service):
        """Test that pricing optimization actually improves revenue/profit."""
        # Test case where price increase should improve profit
        current_price = 10.0
        marginal_cost = 4.0
        elasticity = -0.8  # Relatively inelastic
        current_demand = 100.0
        
        optimal_price, expected_demand = pricing_service._calculate_optimal_price(
            current_price, marginal_cost, elasticity, current_demand
        )
        
        # Calculate profits
        current_profit = (current_price - marginal_cost) * current_demand
        optimal_profit = (optimal_price - marginal_cost) * expected_demand
        
        # For inelastic goods, optimal pricing should improve profit
        if elasticity > -1.0:  # Inelastic
            assert optimal_profit >= current_profit * 0.95  # Allow for small rounding errors
    
    def test_market_position_accuracy(self, pricing_service):
        """Test market position analysis accuracy."""
        # Test below market position
        below_market = pricing_service._analyze_competitor_pricing('Bread', 2.0)
        # For bread with low price, should likely be below market
        assert below_market['price_percentile'] < 50
        
        # Test above market position
        above_market = pricing_service._analyze_competitor_pricing('Cookie', 5.0)
        # For cookie with high price, should likely be above market
        assert above_market['price_percentile'] > 30  # Reasonable threshold
    
    def test_recommendation_consistency(self, pricing_service):
        """Test that recommendations are consistent with analysis."""
        # Test case where price should increase
        recommendations = pricing_service._generate_pricing_recommendations(
            product_name='Test Product',
            current_price=3.00,
            optimal_price=3.50,  # Higher optimal price
            market_analysis={'current_position': 'below_market'},
            revenue_impact={'profit_change_percent': 12.0},
            elasticity=-0.8,
            confidence=0.85
        )
        
        # Should recommend price increase
        recommendation_text = ' '.join(recommendations).lower()
        assert 'increase' in recommendation_text or 'raise' in recommendation_text
        
        # Test case where price should decrease
        decrease_recommendations = pricing_service._generate_pricing_recommendations(
            product_name='Test Product',
            current_price=5.00,
            optimal_price=4.50,  # Lower optimal price
            market_analysis={'current_position': 'above_market'},
            revenue_impact={'profit_change_percent': 8.0},
            elasticity=-2.0,  # Elastic demand
            confidence=0.75
        )
        
        # Should recommend price decrease or mention elastic demand
        decrease_text = ' '.join(decrease_recommendations).lower()
        assert 'decrease' in decrease_text or 'reduce' in decrease_text or 'sensitive' in decrease_text
    
    def test_confidence_impact_on_recommendations(self, pricing_service):
        """Test that confidence level affects recommendations."""
        # High confidence recommendations
        high_confidence_recs = pricing_service._generate_pricing_recommendations(
            product_name='Test Product',
            current_price=3.00,
            optimal_price=3.50,
            market_analysis={'current_position': 'competitive'},
            revenue_impact={'profit_change_percent': 10.0},
            elasticity=-1.2,
            confidence=0.95  # High confidence
        )
        
        # Low confidence recommendations
        low_confidence_recs = pricing_service._generate_pricing_recommendations(
            product_name='Test Product',
            current_price=3.00,
            optimal_price=3.50,
            market_analysis={'current_position': 'competitive'},
            revenue_impact={'profit_change_percent': 10.0},
            elasticity=-1.2,
            confidence=0.45  # Low confidence
        )
        
        # Low confidence should mention testing or caution
        low_confidence_text = ' '.join(low_confidence_recs).lower()
        assert 'test' in low_confidence_text or 'moderate' in low_confidence_text or 'caution' in low_confidence_text