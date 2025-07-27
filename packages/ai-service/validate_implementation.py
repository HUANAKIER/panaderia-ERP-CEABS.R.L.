#!/usr/bin/env python3
"""
Simple validation script to test the AI demand forecasting and recommendations implementation.
"""

import sys
import os
import pandas as pd
import numpy as np
from datetime import datetime, timedelta

# Add src to path
sys.path.insert(0, os.path.join(os.path.dirname(__file__), 'src'))

def test_demand_forecasting():
    """Test demand forecasting service."""
    print("Testing Demand Forecasting Service...")
    
    try:
        from services.demand_forecasting import DemandForecastingService
        
        service = DemandForecastingService()
        
        # Test feature preparation
        sample_data = pd.DataFrame({
            'order_id': ['1', '2', '3'],
            'created_at': pd.date_range('2024-01-01', periods=3),
            'total_amount': [100, 150, 120],
            'quantity': [5, 7, 6],
            'customer_id': ['c1', 'c2', 'c3'],
            'product_name': ['Product A'] * 3,
            'hour_of_day': [9, 10, 11],
            'day_of_week': [0, 1, 2]
        })
        
        features_df = service._prepare_features(sample_data)
        assert not features_df.empty, "Features should not be empty"
        assert 'year' in features_df.columns, "Year feature missing"
        assert 'is_weekend' in features_df.columns, "Weekend feature missing"
        
        # Test daily aggregation
        daily_data = service._create_daily_aggregates(sample_data)
        assert not daily_data.empty, "Daily data should not be empty"
        assert 'orders' in daily_data.columns, "Orders column missing"
        
        # Test fallback forecast
        fallback = service._generate_fallback_forecast(7)
        assert len(fallback['predictions']) == 7, "Should generate 7 predictions"
        assert fallback['model_version'] == 'fallback_v1.0.0', "Wrong model version"
        
        print("✓ Demand Forecasting Service tests passed")
        return True
        
    except Exception as e:
        print(f"✗ Demand Forecasting Service test failed: {e}")
        return False

def test_inventory_optimization():
    """Test inventory optimization service."""
    print("Testing Inventory Optimization Service...")
    
    try:
        from services.inventory_optimization import InventoryOptimizationService
        
        service = InventoryOptimizationService()
        
        # Test safety stock calculation
        safety_stock = service._calculate_safety_stock(10.0, 2.0, 3, 0.95)
        assert safety_stock > 0, "Safety stock should be positive"
        
        # Test EOQ calculation
        eoq = service._calculate_economic_order_quantity(1000, 50.0, 0.25, 2.0)
        assert eoq > 0, "EOQ should be positive"
        
        # Test usage rate estimation
        flour_rate = service._estimate_item_usage_rate("All-Purpose Flour")
        assert flour_rate == 0.8, "Flour usage rate should be 0.8"
        
        # Test stockout probability
        prob = service._calculate_stockout_probability(20.0, 5.0, 1.0, 7)
        assert 0 <= prob <= 1, "Stockout probability should be between 0 and 1"
        
        print("✓ Inventory Optimization Service tests passed")
        return True
        
    except Exception as e:
        print(f"✗ Inventory Optimization Service test failed: {e}")
        return False

def test_customer_recommendations():
    """Test customer recommendations service."""
    print("Testing Customer Recommendations Service...")
    
    try:
        from services.customer_recommendations import CustomerRecommendationService
        
        service = CustomerRecommendationService()
        
        # Test product preference extraction
        sample_data = pd.DataFrame({
            'customer_id': ['c1', 'c1', 'c2'],
            'product_name': ['Croissant', 'Coffee', 'Muffin'],
            'created_at': pd.date_range('2024-01-01', periods=3),
            'total_amount': [5.0, 3.0, 4.0],
            'hour_of_day': [9, 9, 10],
            'day_of_week': [0, 0, 1]
        })
        
        preferences = service._extract_product_preferences(sample_data)
        assert len(preferences) > 0, "Should extract preferences"
        assert 'c1' in preferences, "Customer c1 should be in preferences"
        
        # Test similar product finding
        products = ['Chocolate Cake', 'Vanilla Cake', 'Chocolate Muffin']
        similar = service._find_similar_products('Chocolate Cake', products)
        assert 'Vanilla Cake' in similar, "Should find similar products"
        
        # Test seasonal recommendations
        seasonal = service._generate_seasonal_recommendations(
            datetime(2024, 10, 15), 
            ['Pumpkin Bread', 'Apple Pie', 'Strawberry Tart']
        )
        assert len(seasonal) > 0, "Should generate seasonal recommendations"
        
        print("✓ Customer Recommendations Service tests passed")
        return True
        
    except Exception as e:
        print(f"✗ Customer Recommendations Service test failed: {e}")
        return False

def test_pricing_optimization():
    """Test pricing optimization service."""
    print("Testing Pricing Optimization Service...")
    
    try:
        from services.pricing_optimization import PricingOptimizationService
        
        service = PricingOptimizationService()
        
        # Test marginal cost estimation
        bread_cost = service._estimate_marginal_cost('Sourdough Bread', 5.00)
        assert bread_cost == 2.0, "Bread cost should be 40% of price"
        
        # Test optimal price calculation
        optimal_price, expected_demand = service._calculate_optimal_price(
            10.0, 4.0, -1.5, 20.0
        )
        assert optimal_price > 0, "Optimal price should be positive"
        assert expected_demand > 0, "Expected demand should be positive"
        
        # Test competitor analysis
        analysis = service._analyze_competitor_pricing('Chocolate Cake', 25.0)
        assert 'market_price_range' in analysis, "Should have market price range"
        assert 'current_position' in analysis, "Should have current position"
        
        # Test revenue impact calculation
        impact = service._calculate_revenue_impact(10.0, 12.0, 100.0, 90.0, 4.0)
        assert 'current_revenue' in impact, "Should calculate current revenue"
        assert 'optimal_revenue' in impact, "Should calculate optimal revenue"
        
        print("✓ Pricing Optimization Service tests passed")
        return True
        
    except Exception as e:
        print(f"✗ Pricing Optimization Service test failed: {e}")
        return False

def main():
    """Run all validation tests."""
    print("Validating AI Demand Forecasting and Recommendations Implementation")
    print("=" * 70)
    
    tests = [
        test_demand_forecasting,
        test_inventory_optimization,
        test_customer_recommendations,
        test_pricing_optimization
    ]
    
    passed = 0
    total = len(tests)
    
    for test in tests:
        if test():
            passed += 1
        print()
    
    print("=" * 70)
    print(f"Validation Results: {passed}/{total} tests passed")
    
    if passed == total:
        print("✓ All tests passed! Implementation is working correctly.")
        return 0
    else:
        print("✗ Some tests failed. Please check the implementation.")
        return 1

if __name__ == "__main__":
    sys.exit(main())