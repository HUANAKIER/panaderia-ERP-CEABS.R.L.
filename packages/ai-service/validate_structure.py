#!/usr/bin/env python3
"""
Simple validation script to test the structure and imports of AI services.
"""

import sys
import os

# Add src to path
sys.path.insert(0, os.path.join(os.path.dirname(__file__), 'src'))

def test_imports():
    """Test that all services can be imported."""
    print("Testing service imports...")
    
    try:
        # Test demand forecasting import
        from services.demand_forecasting import DemandForecastingService
        service = DemandForecastingService()
        assert hasattr(service, 'generate_demand_forecast'), "Missing generate_demand_forecast method"
        assert hasattr(service, 'get_product_demand_forecast'), "Missing get_product_demand_forecast method"
        print("✓ Demand Forecasting Service imported successfully")
        
        # Test inventory optimization import
        from services.inventory_optimization import InventoryOptimizationService
        inv_service = InventoryOptimizationService()
        assert hasattr(inv_service, 'generate_inventory_recommendations'), "Missing generate_inventory_recommendations method"
        assert hasattr(inv_service, 'get_shopping_list'), "Missing get_shopping_list method"
        print("✓ Inventory Optimization Service imported successfully")
        
        # Test customer recommendations import
        from services.customer_recommendations import CustomerRecommendationService
        cust_service = CustomerRecommendationService()
        assert hasattr(cust_service, 'generate_customer_recommendations'), "Missing generate_customer_recommendations method"
        assert hasattr(cust_service, 'analyze_customer_segments'), "Missing analyze_customer_segments method"
        print("✓ Customer Recommendations Service imported successfully")
        
        # Test pricing optimization import
        from services.pricing_optimization import PricingOptimizationService
        price_service = PricingOptimizationService()
        assert hasattr(price_service, 'generate_pricing_recommendations'), "Missing generate_pricing_recommendations method"
        assert hasattr(price_service, 'analyze_pricing_trends'), "Missing analyze_pricing_trends method"
        print("✓ Pricing Optimization Service imported successfully")
        
        return True
        
    except Exception as e:
        print(f"✗ Import test failed: {e}")
        return False

def test_router_updates():
    """Test that router has been updated with new endpoints."""
    print("Testing router updates...")
    
    try:
        from routers.insights import router
        
        # Check if router has the expected routes
        routes = [route.path for route in router.routes]
        
        expected_routes = [
            '/predictions/demand',
            '/predictions/demand/product/{product_id}',
            '/inventory/optimization',
            '/inventory/shopping-list',
            '/customers/recommendations',
            '/customers/segments',
            '/pricing/optimization',
            '/pricing/trends'
        ]
        
        for expected_route in expected_routes:
            if not any(expected_route in route for route in routes):
                print(f"✗ Missing route: {expected_route}")
                return False
        
        print("✓ Router has all expected endpoints")
        return True
        
    except Exception as e:
        print(f"✗ Router test failed: {e}")
        return False

def test_model_structure():
    """Test that database models are properly structured."""
    print("Testing database models...")
    
    try:
        from models.analytics import DemandForecast, InventoryOptimization, CustomerInsight
        
        # Test DemandForecast model
        assert hasattr(DemandForecast, 'tenant_id'), "DemandForecast missing tenant_id"
        assert hasattr(DemandForecast, 'predicted_demand'), "DemandForecast missing predicted_demand"
        assert hasattr(DemandForecast, 'forecast_date'), "DemandForecast missing forecast_date"
        print("✓ DemandForecast model structure is correct")
        
        # Test InventoryOptimization model
        assert hasattr(InventoryOptimization, 'tenant_id'), "InventoryOptimization missing tenant_id"
        assert hasattr(InventoryOptimization, 'recommended_stock_level'), "InventoryOptimization missing recommended_stock_level"
        assert hasattr(InventoryOptimization, 'reorder_point'), "InventoryOptimization missing reorder_point"
        print("✓ InventoryOptimization model structure is correct")
        
        # Test CustomerInsight model
        assert hasattr(CustomerInsight, 'tenant_id'), "CustomerInsight missing tenant_id"
        assert hasattr(CustomerInsight, 'product_recommendations'), "CustomerInsight missing product_recommendations"
        assert hasattr(CustomerInsight, 'insight_type'), "CustomerInsight missing insight_type"
        print("✓ CustomerInsight model structure is correct")
        
        return True
        
    except Exception as e:
        print(f"✗ Model structure test failed: {e}")
        return False

def test_file_structure():
    """Test that all required files exist."""
    print("Testing file structure...")
    
    required_files = [
        'src/services/demand_forecasting.py',
        'src/services/inventory_optimization.py',
        'src/services/customer_recommendations.py',
        'src/services/pricing_optimization.py',
        'tests/test_demand_forecasting.py',
        'tests/test_inventory_optimization.py',
        'tests/test_customer_recommendations.py',
        'tests/test_pricing_optimization.py'
    ]
    
    missing_files = []
    for file_path in required_files:
        if not os.path.exists(file_path):
            missing_files.append(file_path)
    
    if missing_files:
        print(f"✗ Missing files: {missing_files}")
        return False
    
    print("✓ All required files exist")
    return True

def main():
    """Run all validation tests."""
    print("Validating AI Demand Forecasting and Recommendations Implementation Structure")
    print("=" * 80)
    
    tests = [
        test_file_structure,
        test_imports,
        test_model_structure,
        test_router_updates
    ]
    
    passed = 0
    total = len(tests)
    
    for test in tests:
        if test():
            passed += 1
        print()
    
    print("=" * 80)
    print(f"Structure Validation Results: {passed}/{total} tests passed")
    
    if passed == total:
        print("✓ All structure tests passed! Implementation structure is correct.")
        return 0
    else:
        print("✗ Some structure tests failed. Please check the implementation.")
        return 1

if __name__ == "__main__":
    sys.exit(main())