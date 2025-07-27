"""
Tests for customer recommendations service.
"""

import pytest
import pandas as pd
import numpy as np
from datetime import datetime, timedelta
from unittest.mock import AsyncMock, MagicMock, patch

from src.services.customer_recommendations import CustomerRecommendationService


@pytest.fixture
def recommendation_service():
    """Create customer recommendation service instance."""
    return CustomerRecommendationService()


@pytest.fixture
def sample_sales_data():
    """Create sample sales data for testing."""
    base_date = datetime.utcnow() - timedelta(days=60)
    
    # Create realistic customer purchase patterns
    customers = ['customer_1', 'customer_2', 'customer_3', 'customer_4', 'customer_5']
    products = ['Croissant', 'Coffee Cake', 'Sourdough Bread', 'Chocolate Muffin', 'Apple Pie']
    
    data = []
    for i in range(100):
        date = base_date + timedelta(days=np.random.randint(0, 60))
        customer = np.random.choice(customers)
        product = np.random.choice(products)
        
        # Create customer preferences (some customers prefer certain products)
        if customer == 'customer_1' and product in ['Croissant', 'Coffee Cake']:
            # Customer 1 prefers pastries
            pass
        elif customer == 'customer_2' and product in ['Sourdough Bread']:
            # Customer 2 prefers bread
            pass
        else:
            # Random selection for other cases
            if np.random.random() > 0.7:  # 30% chance to skip
                continue
        
        data.append({
            'order_id': f'order_{i}',
            'created_at': date,
            'total_amount': np.random.uniform(15, 45),
            'quantity': np.random.randint(1, 4),
            'customer_id': customer,
            'product_name': product,
            'hour_of_day': np.random.choice([8, 9, 10, 17, 18]),
            'day_of_week': date.weekday()
        })
    
    return pd.DataFrame(data)


@pytest.fixture
def sample_customer_data():
    """Create sample customer data for testing."""
    return pd.DataFrame({
        'customer_id': ['customer_1', 'customer_2', 'customer_3', 'customer_4', 'customer_5'],
        'customer_name': ['Alice Smith', 'Bob Johnson', 'Carol Davis', 'David Wilson', 'Eva Brown'],
        'customer_email': ['alice@email.com', 'bob@email.com', 'carol@email.com', 'david@email.com', 'eva@email.com'],
        'customer_since': pd.date_range('2023-01-01', periods=5, freq='30D'),
        'total_orders': [25, 15, 8, 30, 12],
        'total_spent': [750.0, 300.0, 160.0, 900.0, 240.0],
        'avg_order_value': [30.0, 20.0, 20.0, 30.0, 20.0],
        'last_order_date': pd.date_range('2024-01-01', periods=5, freq='7D'),
        'first_order_date': pd.date_range('2023-01-01', periods=5, freq='30D')
    })


class TestCustomerRecommendationService:
    """Test cases for customer recommendation service."""
    
    def test_extract_product_preferences(self, recommendation_service, sample_sales_data):
        """Test product preference extraction."""
        preferences = recommendation_service._extract_product_preferences(sample_sales_data)
        
        assert len(preferences) > 0
        
        for customer_id, profile in preferences.items():
            assert 'total_orders' in profile
            assert 'avg_order_value' in profile
            assert 'preferred_products' in profile
            assert 'preferred_time_of_day' in profile
            assert 'weekend_preference' in profile
            assert 'days_since_last_order' in profile
            assert 'order_frequency' in profile
            
            assert profile['total_orders'] > 0
            assert profile['avg_order_value'] > 0
            assert 0 <= profile['weekend_preference'] <= 1
            assert profile['order_frequency'] >= 0
            assert isinstance(profile['preferred_products'], dict)
    
    def test_extract_product_preferences_empty_data(self, recommendation_service):
        """Test preference extraction with empty data."""
        empty_df = pd.DataFrame()
        preferences = recommendation_service._extract_product_preferences(empty_df)
        
        assert preferences == {}
    
    def test_find_similar_customers(self, recommendation_service, sample_sales_data):
        """Test finding similar customers."""
        preferences = recommendation_service._extract_product_preferences(sample_sales_data)
        
        if len(preferences) > 1:
            target_customer = list(preferences.keys())[0]
            similar_customers = recommendation_service._find_similar_customers(
                target_customer, preferences, top_k=3
            )
            
            assert len(similar_customers) <= 3
            assert len(similar_customers) <= len(preferences) - 1  # Exclude target customer
            
            for customer_id, similarity_score in similar_customers:
                assert customer_id != target_customer
                assert 0 <= similarity_score <= 1
            
            # Check if results are sorted by similarity (descending)
            if len(similar_customers) > 1:
                for i in range(len(similar_customers) - 1):
                    assert similar_customers[i][1] >= similar_customers[i + 1][1]
    
    def test_find_similar_customers_nonexistent(self, recommendation_service, sample_sales_data):
        """Test finding similar customers for non-existent customer."""
        preferences = recommendation_service._extract_product_preferences(sample_sales_data)
        
        similar_customers = recommendation_service._find_similar_customers(
            "nonexistent_customer", preferences, top_k=3
        )
        
        assert similar_customers == []
    
    def test_generate_collaborative_recommendations(self, recommendation_service, sample_sales_data):
        """Test collaborative filtering recommendations."""
        preferences = recommendation_service._extract_product_preferences(sample_sales_data)
        
        if len(preferences) > 1:
            target_customer = list(preferences.keys())[0]
            recommendations = recommendation_service._generate_collaborative_recommendations(
                target_customer, preferences, top_k=5
            )
            
            for rec in recommendations:
                assert 'product_name' in rec
                assert 'recommendation_score' in rec
                assert 'recommendation_type' in rec
                assert 'reason' in rec
                
                assert rec['recommendation_type'] == 'collaborative'
                assert rec['recommendation_score'] > 0
                
                # Should not recommend products already purchased by target customer
                target_products = set(preferences[target_customer]['preferred_products'].keys())
                assert rec['product_name'] not in target_products
    
    def test_generate_content_based_recommendations(self, recommendation_service, sample_sales_data):
        """Test content-based recommendations."""
        preferences = recommendation_service._extract_product_preferences(sample_sales_data)
        all_products = sample_sales_data['product_name'].unique().tolist()
        
        if preferences:
            target_customer = list(preferences.keys())[0]
            recommendations = recommendation_service._generate_content_based_recommendations(
                target_customer, preferences, all_products, top_k=5
            )
            
            for rec in recommendations:
                assert 'product_name' in rec
                assert 'recommendation_score' in rec
                assert 'recommendation_type' in rec
                assert 'reason' in rec
                
                assert rec['recommendation_type'] == 'content_based'
                assert rec['recommendation_score'] > 0
    
    def test_find_similar_products(self, recommendation_service):
        """Test finding similar products."""
        all_products = ['Chocolate Cake', 'Vanilla Cake', 'Chocolate Muffin', 'Blueberry Muffin', 'Croissant']
        
        similar_products = recommendation_service._find_similar_products(
            'Chocolate Cake', all_products
        )
        
        # Should find products with similar keywords
        assert 'Vanilla Cake' in similar_products  # Same category (cake)
        assert 'Chocolate Muffin' in similar_products  # Same flavor (chocolate)
        assert 'Chocolate Cake' not in similar_products  # Should not include itself
    
    def test_generate_seasonal_recommendations(self, recommendation_service):
        """Test seasonal recommendations."""
        all_products = [
            'Pumpkin Bread', 'Apple Pie', 'Gingerbread Cookie', 
            'Strawberry Tart', 'Carrot Cake', 'Hot Chocolate Cake'
        ]
        
        # Test fall season
        fall_date = datetime(2024, 10, 15)
        fall_recs = recommendation_service._generate_seasonal_recommendations(
            fall_date, all_products
        )
        
        # Should recommend fall items
        fall_products = [rec['product_name'] for rec in fall_recs]
        assert any('pumpkin' in product.lower() or 'apple' in product.lower() 
                  for product in fall_products)
        
        # Test winter season
        winter_date = datetime(2024, 12, 15)
        winter_recs = recommendation_service._generate_seasonal_recommendations(
            winter_date, all_products
        )
        
        # Should recommend winter items
        winter_products = [rec['product_name'] for rec in winter_recs]
        assert any('gingerbread' in product.lower() or 'hot chocolate' in product.lower() 
                  for product in winter_products)
    
    @pytest.mark.asyncio
    async def test_generate_customer_recommendations_no_data(self, recommendation_service):
        """Test customer recommendations with no data."""
        with patch.object(recommendation_service.data_pipeline, 'extract_sales_data') as mock_extract:
            mock_extract.return_value = pd.DataFrame()  # Empty dataframe
            
            result = await recommendation_service.generate_customer_recommendations(
                tenant_id="test_tenant"
            )
            
            assert 'recommendations' in result
            assert result['recommendations'] == []
    
    @pytest.mark.asyncio
    async def test_generate_customer_recommendations_single_customer(
        self, recommendation_service, sample_sales_data
    ):
        """Test recommendations for a single customer."""
        with patch.object(recommendation_service.data_pipeline, 'extract_sales_data') as mock_extract:
            mock_extract.return_value = sample_sales_data
            
            with patch('src.services.customer_recommendations.get_db_session') as mock_session:
                mock_session.return_value.__aenter__.return_value.add = MagicMock()
                mock_session.return_value.__aenter__.return_value.commit = AsyncMock()
                mock_session.return_value.__aenter__.return_value.get_bind.return_value.url.database = "test_tenant"
                
                result = await recommendation_service.generate_customer_recommendations(
                    tenant_id="test_tenant",
                    customer_id="customer_1"
                )
                
                assert 'customer_id' in result
                assert result['customer_id'] == "customer_1"
                assert 'recommendations' in result
                assert 'generated_at' in result
                assert 'tenant_id' in result
                
                # Check recommendation structure
                for rec in result['recommendations']:
                    assert 'product_name' in rec
                    assert 'recommendation_score' in rec
                    assert 'recommendation_type' in rec
                    assert 'reason' in rec
    
    @pytest.mark.asyncio
    async def test_generate_customer_recommendations_all_customers(
        self, recommendation_service, sample_sales_data
    ):
        """Test recommendations for all customers."""
        with patch.object(recommendation_service.data_pipeline, 'extract_sales_data') as mock_extract:
            mock_extract.return_value = sample_sales_data
            
            with patch('src.services.customer_recommendations.get_db_session') as mock_session:
                mock_session.return_value.__aenter__.return_value.add = MagicMock()
                mock_session.return_value.__aenter__.return_value.commit = AsyncMock()
                mock_session.return_value.__aenter__.return_value.get_bind.return_value.url.database = "test_tenant"
                
                result = await recommendation_service.generate_customer_recommendations(
                    tenant_id="test_tenant"
                )
                
                assert 'customer_recommendations' in result
                assert 'total_customers' in result
                assert 'generated_at' in result
                assert 'tenant_id' in result
                
                assert result['total_customers'] > 0
                assert len(result['customer_recommendations']) == result['total_customers']
    
    @pytest.mark.asyncio
    async def test_analyze_customer_segments_no_data(self, recommendation_service):
        """Test customer segmentation with no data."""
        with patch.object(recommendation_service.data_pipeline, 'extract_customer_data') as mock_extract:
            mock_extract.return_value = pd.DataFrame()  # Empty dataframe
            
            result = await recommendation_service.analyze_customer_segments(
                tenant_id="test_tenant"
            )
            
            assert 'segments' in result
            assert result['segments'] == []
    
    @pytest.mark.asyncio
    async def test_analyze_customer_segments_success(
        self, recommendation_service, sample_customer_data
    ):
        """Test successful customer segmentation."""
        with patch.object(recommendation_service.data_pipeline, 'extract_customer_data') as mock_extract:
            mock_extract.return_value = sample_customer_data
            
            result = await recommendation_service.analyze_customer_segments(
                tenant_id="test_tenant"
            )
            
            assert 'segments' in result
            assert 'total_customers_analyzed' in result
            assert 'generated_at' in result
            assert 'tenant_id' in result
            
            assert result['total_customers_analyzed'] == len(sample_customer_data)
            
            # Check segment structure
            for segment in result['segments']:
                assert 'segment_name' in segment
                assert 'customer_count' in segment
                assert 'characteristics' in segment
                assert 'recommendations' in segment
                
                assert segment['customer_count'] > 0
                assert isinstance(segment['characteristics'], list)
                assert isinstance(segment['recommendations'], list)
    
    def test_generate_single_customer_recommendations_structure(self, recommendation_service):
        """Test the structure of single customer recommendations."""
        # Mock customer profiles
        customer_profiles = {
            'customer_1': {
                'total_orders': 10,
                'avg_order_value': 25.0,
                'preferred_products': {'Croissant': 5, 'Coffee': 3},
                'preferred_time_of_day': 9,
                'weekend_preference': 0.3,
                'days_since_last_order': 5,
                'order_frequency': 2.0
            },
            'customer_2': {
                'total_orders': 8,
                'avg_order_value': 30.0,
                'preferred_products': {'Muffin': 4, 'Coffee': 2},
                'preferred_time_of_day': 8,
                'weekend_preference': 0.5,
                'days_since_last_order': 3,
                'order_frequency': 2.5
            }
        }
        
        all_products = ['Croissant', 'Coffee', 'Muffin', 'Cake', 'Bread']
        
        # Mock session
        mock_session = MagicMock()
        mock_session.add = MagicMock()
        
        # Test the method (this would normally be async, but we're testing the logic)
        recommendations = []
        
        # Simulate collaborative recommendations
        collaborative_recs = recommendation_service._generate_collaborative_recommendations(
            'customer_1', customer_profiles, top_k=3
        )
        recommendations.extend(collaborative_recs)
        
        # Simulate content-based recommendations
        content_recs = recommendation_service._generate_content_based_recommendations(
            'customer_1', customer_profiles, all_products, top_k=3
        )
        recommendations.extend(content_recs)
        
        # Remove duplicates
        seen_products = set()
        unique_recommendations = []
        
        for rec in recommendations:
            if rec['product_name'] not in seen_products:
                seen_products.add(rec['product_name'])
                unique_recommendations.append(rec)
        
        # Verify structure
        for rec in unique_recommendations:
            assert 'product_name' in rec
            assert 'recommendation_score' in rec
            assert 'recommendation_type' in rec
            assert 'reason' in rec
            assert rec['recommendation_type'] in ['collaborative', 'content_based', 'seasonal']


class TestCustomerRecommendationAccuracy:
    """Test cases for customer recommendation accuracy and validation."""
    
    def test_similarity_calculation_accuracy(self, recommendation_service):
        """Test customer similarity calculation accuracy."""
        # Create customers with known similarities
        customer_profiles = {
            'customer_1': {  # High-value, frequent buyer
                'total_orders': 20,
                'avg_order_value': 40.0,
                'preferred_time_of_day': 9,
                'weekend_preference': 0.2,
                'order_frequency': 4.0,
                'preferred_products': {'Croissant': 10, 'Coffee': 8}
            },
            'customer_2': {  # Similar to customer_1
                'total_orders': 18,
                'avg_order_value': 38.0,
                'preferred_time_of_day': 8,
                'weekend_preference': 0.3,
                'order_frequency': 3.8,
                'preferred_products': {'Croissant': 9, 'Muffin': 6}
            },
            'customer_3': {  # Very different from customer_1
                'total_orders': 5,
                'avg_order_value': 15.0,
                'preferred_time_of_day': 17,
                'weekend_preference': 0.8,
                'order_frequency': 0.5,
                'preferred_products': {'Bread': 3, 'Soup': 2}
            }
        }
        
        similar_customers = recommendation_service._find_similar_customers(
            'customer_1', customer_profiles, top_k=2
        )
        
        # Customer_2 should be more similar to customer_1 than customer_3
        similarities = {customer_id: score for customer_id, score in similar_customers}
        
        if 'customer_2' in similarities and 'customer_3' in similarities:
            assert similarities['customer_2'] > similarities['customer_3']
    
    def test_recommendation_relevance(self, recommendation_service):
        """Test recommendation relevance based on customer preferences."""
        customer_profiles = {
            'customer_1': {  # Prefers pastries
                'total_orders': 15,
                'avg_order_value': 25.0,
                'preferred_products': {'Croissant': 8, 'Danish': 5, 'Muffin': 2},
                'preferred_time_of_day': 9,
                'weekend_preference': 0.3,
                'days_since_last_order': 3,
                'order_frequency': 2.0
            },
            'customer_2': {  # Also prefers pastries
                'total_orders': 12,
                'avg_order_value': 28.0,
                'preferred_products': {'Scone': 6, 'Croissant': 4, 'Tart': 2},
                'preferred_time_of_day': 8,
                'weekend_preference': 0.4,
                'days_since_last_order': 2,
                'order_frequency': 2.2
            }
        }
        
        recommendations = recommendation_service._generate_collaborative_recommendations(
            'customer_1', customer_profiles, top_k=5
        )
        
        # Should recommend pastry items that customer_2 likes but customer_1 hasn't tried
        recommended_products = [rec['product_name'] for rec in recommendations]
        
        # Should include Scone and Tart (from customer_2) but not Croissant (already purchased by customer_1)
        assert 'Scone' in recommended_products
        assert 'Tart' in recommended_products
        assert 'Croissant' not in recommended_products
    
    def test_seasonal_recommendation_timing(self, recommendation_service):
        """Test seasonal recommendations are appropriate for the time of year."""
        all_products = [
            'Pumpkin Spice Latte Cake', 'Apple Cinnamon Muffin', 'Gingerbread Cookie',
            'Strawberry Shortcake', 'Lemon Tart', 'Hot Chocolate Brownie',
            'Carrot Cake', 'Blueberry Pie'
        ]
        
        # Test different seasons
        seasons_and_dates = [
            (datetime(2024, 3, 15), 'spring'),  # March - Spring
            (datetime(2024, 7, 15), 'summer'),  # July - Summer
            (datetime(2024, 10, 15), 'fall'),   # October - Fall
            (datetime(2024, 12, 15), 'winter')  # December - Winter
        ]
        
        for test_date, expected_season in seasons_and_dates:
            recommendations = recommendation_service._generate_seasonal_recommendations(
                test_date, all_products
            )
            
            recommended_products = [rec['product_name'].lower() for rec in recommendations]
            
            if expected_season == 'spring':
                assert any('carrot' in product or 'lemon' in product for product in recommended_products)
            elif expected_season == 'summer':
                assert any('strawberry' in product or 'blueberry' in product for product in recommended_products)
            elif expected_season == 'fall':
                assert any('pumpkin' in product or 'apple' in product for product in recommended_products)
            elif expected_season == 'winter':
                assert any('gingerbread' in product or 'hot chocolate' in product for product in recommended_products)
    
    def test_recommendation_diversity(self, recommendation_service):
        """Test that recommendations provide good diversity."""
        customer_profiles = {
            'customer_1': {
                'preferred_products': {'Coffee': 10},  # Only likes coffee
                'total_orders': 10,
                'avg_order_value': 20.0,
                'preferred_time_of_day': 9,
                'weekend_preference': 0.3,
                'days_since_last_order': 3,
                'order_frequency': 2.0
            },
            'customer_2': {
                'preferred_products': {'Pastry': 5, 'Cake': 3, 'Muffin': 2},
                'total_orders': 10,
                'avg_order_value': 25.0,
                'preferred_time_of_day': 10,
                'weekend_preference': 0.4,
                'days_since_last_order': 2,
                'order_frequency': 2.1
            }
        }
        
        all_products = ['Coffee', 'Pastry', 'Cake', 'Muffin', 'Bread', 'Sandwich', 'Soup']
        
        # Get collaborative recommendations
        collaborative_recs = recommendation_service._generate_collaborative_recommendations(
            'customer_1', customer_profiles, top_k=5
        )
        
        # Get content-based recommendations
        content_recs = recommendation_service._generate_content_based_recommendations(
            'customer_1', customer_profiles, all_products, top_k=5
        )
        
        # Get seasonal recommendations
        seasonal_recs = recommendation_service._generate_seasonal_recommendations(
            datetime.utcnow(), all_products
        )
        
        # Combine and check diversity
        all_recs = collaborative_recs + content_recs + seasonal_recs
        recommended_products = [rec['product_name'] for rec in all_recs]
        
        # Should have multiple different types of recommendations
        unique_products = set(recommended_products)
        assert len(unique_products) > 1  # Should recommend more than just one type