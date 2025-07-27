"""
Customer recommendations service for personalized product suggestions.
"""

import asyncio
from datetime import datetime, timedelta
from typing import List, Dict, Any, Optional, Tuple
import pandas as pd
import numpy as np
from sklearn.metrics.pairwise import cosine_similarity
from sklearn.feature_extraction.text import TfidfVectorizer
from collections import defaultdict, Counter
from sqlalchemy.ext.asyncio import AsyncSession
import structlog

from ..database import get_db_session
from ..models.analytics import CustomerInsight
from .data_pipeline import DataPipelineService

logger = structlog.get_logger()


class CustomerRecommendationService:
    """Service for generating personalized customer recommendations."""
    
    def __init__(self):
        self.data_pipeline = DataPipelineService()
        
    def _calculate_customer_similarity(self, customer_profiles: pd.DataFrame) -> np.ndarray:
        """Calculate similarity between customers based on purchase behavior."""
        if customer_profiles.empty:
            return np.array([])
        
        # Create feature matrix for similarity calculation
        features = []
        for _, customer in customer_profiles.iterrows():
            # Use purchase patterns as features
            feature_vector = [
                customer.get('total_orders', 0),
                customer.get('avg_order_value', 0),
                customer.get('days_since_last_order', 0),
                customer.get('preferred_time_of_day', 12),  # Default to noon
                customer.get('weekend_preference', 0.5),    # 0-1 scale
            ]
            features.append(feature_vector)
        
        features_array = np.array(features)
        
        # Normalize features
        from sklearn.preprocessing import StandardScaler
        scaler = StandardScaler()
        features_normalized = scaler.fit_transform(features_array)
        
        # Calculate cosine similarity
        similarity_matrix = cosine_similarity(features_normalized)
        
        return similarity_matrix
    
    def _extract_product_preferences(self, sales_df: pd.DataFrame) -> Dict[str, Dict[str, Any]]:
        """Extract product preferences for each customer."""
        if sales_df.empty:
            return {}
        
        customer_preferences = {}
        
        # Group by customer
        for customer_id in sales_df['customer_id'].unique():
            if pd.isna(customer_id):
                continue
                
            customer_orders = sales_df[sales_df['customer_id'] == customer_id]
            
            # Product frequency
            product_counts = customer_orders['product_name'].value_counts()
            total_orders = len(customer_orders)
            
            # Time preferences
            hour_preferences = customer_orders['hour_of_day'].value_counts()
            preferred_hour = hour_preferences.index[0] if not hour_preferences.empty else 12
            
            # Day of week preferences
            dow_preferences = customer_orders['day_of_week'].value_counts()
            weekend_orders = customer_orders[customer_orders['day_of_week'].isin([5, 6])]
            weekend_preference = len(weekend_orders) / total_orders if total_orders > 0 else 0.5
            
            # Calculate recency
            last_order = customer_orders['created_at'].max()
            days_since_last = (datetime.utcnow() - last_order).days if pd.notna(last_order) else 999
            
            customer_preferences[str(customer_id)] = {
                'total_orders': total_orders,
                'avg_order_value': float(customer_orders['total_amount'].mean()),
                'preferred_products': product_counts.head(5).to_dict(),
                'preferred_time_of_day': int(preferred_hour),
                'weekend_preference': float(weekend_preference),
                'days_since_last_order': days_since_last,
                'order_frequency': total_orders / max(1, days_since_last / 30),  # orders per month
                'last_order_date': last_order.isoformat() if pd.notna(last_order) else None
            }
        
        return customer_preferences
    
    def _find_similar_customers(
        self,
        target_customer_id: str,
        customer_profiles: Dict[str, Dict[str, Any]],
        top_k: int = 5
    ) -> List[Tuple[str, float]]:
        """Find customers similar to the target customer."""
        if target_customer_id not in customer_profiles:
            return []
        
        target_profile = customer_profiles[target_customer_id]
        similarities = []
        
        for customer_id, profile in customer_profiles.items():
            if customer_id == target_customer_id:
                continue
            
            # Calculate similarity based on multiple factors
            similarity_score = 0
            
            # Order frequency similarity
            freq_diff = abs(target_profile['order_frequency'] - profile['order_frequency'])
            freq_similarity = 1 / (1 + freq_diff)
            similarity_score += freq_similarity * 0.3
            
            # Average order value similarity
            aov_diff = abs(target_profile['avg_order_value'] - profile['avg_order_value'])
            aov_similarity = 1 / (1 + aov_diff / 100)  # Normalize by $100
            similarity_score += aov_similarity * 0.2
            
            # Time preference similarity
            time_diff = abs(target_profile['preferred_time_of_day'] - profile['preferred_time_of_day'])
            time_similarity = 1 / (1 + time_diff / 12)  # Normalize by 12 hours
            similarity_score += time_similarity * 0.2
            
            # Weekend preference similarity
            weekend_diff = abs(target_profile['weekend_preference'] - profile['weekend_preference'])
            weekend_similarity = 1 - weekend_diff
            similarity_score += weekend_similarity * 0.1
            
            # Product preference similarity (Jaccard similarity)
            target_products = set(target_profile['preferred_products'].keys())
            customer_products = set(profile['preferred_products'].keys())
            if target_products or customer_products:
                jaccard_sim = len(target_products & customer_products) / len(target_products | customer_products)
                similarity_score += jaccard_sim * 0.2
            
            similarities.append((customer_id, similarity_score))
        
        # Sort by similarity and return top k
        similarities.sort(key=lambda x: x[1], reverse=True)
        return similarities[:top_k]
    
    def _generate_collaborative_recommendations(
        self,
        target_customer_id: str,
        customer_profiles: Dict[str, Dict[str, Any]],
        top_k: int = 5
    ) -> List[Dict[str, Any]]:
        """Generate recommendations using collaborative filtering."""
        similar_customers = self._find_similar_customers(target_customer_id, customer_profiles, top_k)
        
        if not similar_customers:
            return []
        
        target_products = set(customer_profiles[target_customer_id]['preferred_products'].keys())
        
        # Aggregate recommendations from similar customers
        product_scores = defaultdict(float)
        
        for similar_customer_id, similarity_score in similar_customers:
            similar_profile = customer_profiles[similar_customer_id]
            
            for product, frequency in similar_profile['preferred_products'].items():
                if product not in target_products:  # Don't recommend already purchased products
                    # Weight by similarity and frequency
                    product_scores[product] += similarity_score * frequency
        
        # Sort and format recommendations
        recommendations = []
        sorted_products = sorted(product_scores.items(), key=lambda x: x[1], reverse=True)
        
        for product, score in sorted_products[:top_k]:
            recommendations.append({
                'product_name': product,
                'recommendation_score': round(score, 3),
                'recommendation_type': 'collaborative',
                'reason': f'Customers with similar preferences often order {product}'
            })
        
        return recommendations
    
    def _generate_content_based_recommendations(
        self,
        target_customer_id: str,
        customer_profiles: Dict[str, Dict[str, Any]],
        all_products: List[str],
        top_k: int = 5
    ) -> List[Dict[str, Any]]:
        """Generate recommendations based on customer's own preferences."""
        if target_customer_id not in customer_profiles:
            return []
        
        target_profile = customer_profiles[target_customer_id]
        target_products = target_profile['preferred_products']
        
        if not target_products:
            return []
        
        # Simple content-based approach using product name similarity
        recommendations = []
        
        # Get most frequently ordered product
        top_product = max(target_products.items(), key=lambda x: x[1])[0]
        
        # Find similar products (simplified - would use more sophisticated matching)
        similar_products = self._find_similar_products(top_product, all_products)
        
        for product in similar_products:
            if product not in target_products:
                recommendations.append({
                    'product_name': product,
                    'recommendation_score': 0.8,  # Base score for content-based
                    'recommendation_type': 'content_based',
                    'reason': f'Similar to your favorite item: {top_product}'
                })
        
        return recommendations[:top_k]
    
    def _find_similar_products(self, target_product: str, all_products: List[str]) -> List[str]:
        """Find products similar to target product based on name."""
        target_lower = target_product.lower()
        similar_products = []
        
        # Simple keyword-based similarity
        keywords = target_lower.split()
        
        for product in all_products:
            if product == target_product:
                continue
                
            product_lower = product.lower()
            
            # Check for common keywords
            common_keywords = sum(1 for keyword in keywords if keyword in product_lower)
            
            if common_keywords > 0:
                similar_products.append(product)
        
        return similar_products
    
    def _generate_seasonal_recommendations(
        self,
        current_date: datetime,
        all_products: List[str]
    ) -> List[Dict[str, Any]]:
        """Generate seasonal product recommendations."""
        recommendations = []
        month = current_date.month
        
        # Seasonal product mapping
        seasonal_products = {
            'spring': ['carrot cake', 'lemon tart', 'strawberry pastry'],
            'summer': ['fruit tart', 'ice cream cake', 'berry muffin'],
            'fall': ['pumpkin bread', 'apple pie', 'cinnamon roll'],
            'winter': ['gingerbread', 'hot chocolate cake', 'holiday cookies']
        }
        
        # Determine season
        if month in [3, 4, 5]:
            season = 'spring'
        elif month in [6, 7, 8]:
            season = 'summer'
        elif month in [9, 10, 11]:
            season = 'fall'
        else:
            season = 'winter'
        
        seasonal_items = seasonal_products.get(season, [])
        
        for product in all_products:
            product_lower = product.lower()
            for seasonal_item in seasonal_items:
                if seasonal_item in product_lower:
                    recommendations.append({
                        'product_name': product,
                        'recommendation_score': 0.7,
                        'recommendation_type': 'seasonal',
                        'reason': f'Perfect for {season} season'
                    })
                    break
        
        return recommendations[:3]  # Limit seasonal recommendations
    
    async def generate_customer_recommendations(
        self,
        tenant_id: str,
        customer_id: Optional[str] = None,
        session: AsyncSession = None
    ) -> Dict[str, Any]:
        """Generate personalized recommendations for a customer or all customers."""
        if session is None:
            async with get_db_session() as session:
                return await self.generate_customer_recommendations(tenant_id, customer_id, session)
        
        try:
            # Get sales data for analysis
            end_date = datetime.utcnow()
            start_date = end_date - timedelta(days=90)
            
            sales_df = await self.data_pipeline.extract_sales_data(
                tenant_id, start_date, end_date, session
            )
            
            if sales_df.empty:
                logger.warning("No sales data for recommendations", tenant_id=tenant_id)
                return {'recommendations': [], 'generated_at': datetime.utcnow().isoformat()}
            
            # Extract customer preferences
            customer_profiles = self._extract_product_preferences(sales_df)
            all_products = sales_df['product_name'].unique().tolist()
            
            if customer_id:
                # Generate recommendations for specific customer
                recommendations = await self._generate_single_customer_recommendations(
                    customer_id, customer_profiles, all_products, session
                )
                
                return {
                    'customer_id': customer_id,
                    'recommendations': recommendations,
                    'generated_at': datetime.utcnow().isoformat(),
                    'tenant_id': tenant_id
                }
            else:
                # Generate recommendations for all customers
                all_recommendations = {}
                
                for cust_id in customer_profiles.keys():
                    recommendations = await self._generate_single_customer_recommendations(
                        cust_id, customer_profiles, all_products, session
                    )
                    all_recommendations[cust_id] = recommendations
                
                return {
                    'customer_recommendations': all_recommendations,
                    'total_customers': len(all_recommendations),
                    'generated_at': datetime.utcnow().isoformat(),
                    'tenant_id': tenant_id
                }
                
        except Exception as e:
            logger.error("Customer recommendations failed", tenant_id=tenant_id, error=str(e))
            raise
    
    async def _generate_single_customer_recommendations(
        self,
        customer_id: str,
        customer_profiles: Dict[str, Dict[str, Any]],
        all_products: List[str],
        session: AsyncSession
    ) -> List[Dict[str, Any]]:
        """Generate recommendations for a single customer."""
        recommendations = []
        
        # Collaborative filtering recommendations
        collaborative_recs = self._generate_collaborative_recommendations(
            customer_id, customer_profiles, top_k=3
        )
        recommendations.extend(collaborative_recs)
        
        # Content-based recommendations
        content_recs = self._generate_content_based_recommendations(
            customer_id, customer_profiles, all_products, top_k=3
        )
        recommendations.extend(content_recs)
        
        # Seasonal recommendations
        seasonal_recs = self._generate_seasonal_recommendations(
            datetime.utcnow(), all_products
        )
        recommendations.extend(seasonal_recs)
        
        # Remove duplicates and sort by score
        seen_products = set()
        unique_recommendations = []
        
        for rec in recommendations:
            if rec['product_name'] not in seen_products:
                seen_products.add(rec['product_name'])
                unique_recommendations.append(rec)
        
        # Sort by recommendation score
        unique_recommendations.sort(key=lambda x: x['recommendation_score'], reverse=True)
        
        # Store customer insights
        if customer_id in customer_profiles:
            profile = customer_profiles[customer_id]
            
            insight = CustomerInsight(
                tenant_id=session.get_bind().url.database,  # Get tenant_id from session
                customer_id=customer_id,
                insight_type='recommendation',
                analysis_period_start=datetime.utcnow() - timedelta(days=90),
                analysis_period_end=datetime.utcnow(),
                purchase_frequency=profile['order_frequency'],
                average_order_value=profile['avg_order_value'],
                preferred_products=profile['preferred_products'],
                product_recommendations=[rec['product_name'] for rec in unique_recommendations[:5]],
                confidence_score=0.8
            )
            
            session.add(insight)
        
        return unique_recommendations[:10]  # Return top 10 recommendations
    
    async def analyze_customer_segments(
        self,
        tenant_id: str,
        session: AsyncSession = None
    ) -> Dict[str, Any]:
        """Analyze customer segments for targeted recommendations."""
        if session is None:
            async with get_db_session() as session:
                return await self.analyze_customer_segments(tenant_id, session)
        
        try:
            # Get customer data
            customer_df = await self.data_pipeline.extract_customer_data(tenant_id, session)
            
            if customer_df.empty:
                return {'segments': [], 'generated_at': datetime.utcnow().isoformat()}
            
            # Simple segmentation based on purchase behavior
            segments = []
            
            # High-value customers
            high_value = customer_df[customer_df['total_spent'] > customer_df['total_spent'].quantile(0.8)]
            if not high_value.empty:
                segments.append({
                    'segment_name': 'high_value',
                    'customer_count': len(high_value),
                    'avg_order_value': float(high_value['avg_order_value'].mean()),
                    'avg_total_spent': float(high_value['total_spent'].mean()),
                    'characteristics': ['High spending', 'Loyal customers', 'Premium products'],
                    'recommendations': ['Exclusive offers', 'Premium product launches', 'VIP treatment']
                })
            
            # Frequent customers
            frequent = customer_df[customer_df['total_orders'] > customer_df['total_orders'].quantile(0.7)]
            if not frequent.empty:
                segments.append({
                    'segment_name': 'frequent_buyers',
                    'customer_count': len(frequent),
                    'avg_order_value': float(frequent['avg_order_value'].mean()),
                    'avg_total_orders': float(frequent['total_orders'].mean()),
                    'characteristics': ['Regular customers', 'Consistent orders', 'Brand loyal'],
                    'recommendations': ['Loyalty rewards', 'Bulk discounts', 'Early access']
                })
            
            # At-risk customers (haven't ordered recently)
            recent_threshold = datetime.utcnow() - timedelta(days=30)
            at_risk = customer_df[
                pd.to_datetime(customer_df['last_order_date']) < recent_threshold
            ]
            if not at_risk.empty:
                segments.append({
                    'segment_name': 'at_risk',
                    'customer_count': len(at_risk),
                    'avg_days_since_last_order': float(
                        (datetime.utcnow() - pd.to_datetime(at_risk['last_order_date'])).dt.days.mean()
                    ),
                    'characteristics': ['Inactive', 'Potential churn', 'Need re-engagement'],
                    'recommendations': ['Win-back campaigns', 'Special offers', 'Personal outreach']
                })
            
            return {
                'segments': segments,
                'total_customers_analyzed': len(customer_df),
                'generated_at': datetime.utcnow().isoformat(),
                'tenant_id': tenant_id
            }
            
        except Exception as e:
            logger.error("Customer segmentation failed", tenant_id=tenant_id, error=str(e))
            raise