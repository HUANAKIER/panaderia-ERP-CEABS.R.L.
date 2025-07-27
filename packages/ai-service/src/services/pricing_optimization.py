"""
Pricing optimization service for AI-powered pricing recommendations.
"""

import asyncio
from datetime import datetime, timedelta
from typing import List, Dict, Any, Optional, Tuple
import pandas as pd
import numpy as np
from sklearn.linear_model import LinearRegression
from sklearn.preprocessing import StandardScaler
from scipy.optimize import minimize_scalar
from sqlalchemy.ext.asyncio import AsyncSession
import structlog

from ..database import get_db_session
from .data_pipeline import DataPipelineService

logger = structlog.get_logger()


class PricingOptimizationService:
    """Service for pricing optimization and recommendations."""
    
    def __init__(self):
        self.data_pipeline = DataPipelineService()
        
    def _calculate_price_elasticity(
        self,
        sales_df: pd.DataFrame,
        product_name: str
    ) -> Tuple[float, float]:
        """Calculate price elasticity of demand for a product."""
        if sales_df.empty:
            return 0.0, 0.0
        
        # Filter for specific product
        product_sales = sales_df[sales_df['product_name'] == product_name].copy()
        
        if len(product_sales) < 10:  # Need sufficient data points
            return -1.0, 0.5  # Default elasticity and confidence
        
        # Group by date and calculate daily metrics
        daily_data = product_sales.groupby(product_sales['created_at'].dt.date).agg({
            'quantity': 'sum',
            'unit_price': 'mean',
            'total_amount': 'sum'
        }).reset_index()
        
        if len(daily_data) < 5:
            return -1.0, 0.5
        
        # Calculate log values for elasticity calculation
        daily_data['log_quantity'] = np.log(daily_data['quantity'] + 1)
        daily_data['log_price'] = np.log(daily_data['unit_price'] + 0.01)
        
        # Remove infinite values
        daily_data = daily_data.replace([np.inf, -np.inf], np.nan).dropna()
        
        if len(daily_data) < 5:
            return -1.0, 0.5
        
        # Linear regression: log(quantity) = a + b * log(price)
        # Elasticity = b
        X = daily_data[['log_price']].values
        y = daily_data['log_quantity'].values
        
        try:
            model = LinearRegression()
            model.fit(X, y)
            
            elasticity = model.coef_[0]
            r_squared = model.score(X, y)
            confidence = min(0.9, max(0.1, r_squared))
            
            # Ensure elasticity is negative (normal goods)
            elasticity = min(elasticity, -0.1)
            
            return float(elasticity), float(confidence)
            
        except Exception as e:
            logger.warning(f"Failed to calculate elasticity for {product_name}: {e}")
            return -1.0, 0.5
    
    def _calculate_optimal_price(
        self,
        current_price: float,
        marginal_cost: float,
        elasticity: float,
        current_demand: float
    ) -> Tuple[float, float]:
        """Calculate optimal price using elasticity and cost data."""
        if elasticity >= -0.1:  # Very inelastic or positive elasticity
            # For inelastic goods, increase price moderately
            optimal_price = current_price * 1.1
            expected_demand = current_demand * 0.95
        else:
            # Use profit maximization formula: P = MC / (1 + 1/elasticity)
            try:
                optimal_price = marginal_cost / (1 + 1/elasticity)
                
                # Ensure reasonable bounds
                optimal_price = max(marginal_cost * 1.2, optimal_price)  # At least 20% markup
                optimal_price = min(current_price * 2, optimal_price)    # Max 2x current price
                
                # Calculate expected demand change
                price_change_ratio = optimal_price / current_price
                demand_change_ratio = price_change_ratio ** elasticity
                expected_demand = current_demand * demand_change_ratio
                
            except (ZeroDivisionError, OverflowError):
                optimal_price = current_price * 1.05
                expected_demand = current_demand * 0.98
        
        return float(optimal_price), float(expected_demand)
    
    def _analyze_competitor_pricing(
        self,
        product_name: str,
        current_price: float
    ) -> Dict[str, Any]:
        """Analyze competitor pricing (simplified simulation)."""
        # In a real implementation, this would integrate with competitor price APIs
        # For now, simulate based on product type and current price
        
        product_lower = product_name.lower()
        
        # Estimated market price ranges for common bakery items
        market_ranges = {
            'bread': (2.0, 6.0),
            'cake': (15.0, 50.0),
            'cookie': (1.0, 3.0),
            'pastry': (3.0, 8.0),
            'muffin': (2.0, 5.0),
            'croissant': (2.5, 6.0),
            'pie': (12.0, 30.0),
            'tart': (8.0, 25.0),
        }
        
        # Find matching category
        market_range = None
        for category, price_range in market_ranges.items():
            if category in product_lower:
                market_range = price_range
                break
        
        if not market_range:
            # Default range based on current price
            market_range = (current_price * 0.7, current_price * 1.5)
        
        # Simulate competitor prices
        min_price, max_price = market_range
        avg_market_price = (min_price + max_price) / 2
        
        # Add some randomness to simulate real market conditions
        competitor_prices = [
            avg_market_price * np.random.uniform(0.9, 1.1) for _ in range(3)
        ]
        
        position = "competitive"
        if current_price < min(competitor_prices):
            position = "below_market"
        elif current_price > max(competitor_prices):
            position = "above_market"
        
        return {
            'market_price_range': {'min': min_price, 'max': max_price},
            'average_market_price': avg_market_price,
            'competitor_prices': competitor_prices,
            'current_position': position,
            'price_percentile': min(100, max(0, 
                (current_price - min_price) / (max_price - min_price) * 100
            ))
        }
    
    def _calculate_revenue_impact(
        self,
        current_price: float,
        optimal_price: float,
        current_demand: float,
        expected_demand: float,
        marginal_cost: float
    ) -> Dict[str, float]:
        """Calculate the revenue and profit impact of price change."""
        current_revenue = current_price * current_demand
        current_profit = (current_price - marginal_cost) * current_demand
        
        optimal_revenue = optimal_price * expected_demand
        optimal_profit = (optimal_price - marginal_cost) * expected_demand
        
        revenue_change = optimal_revenue - current_revenue
        profit_change = optimal_profit - current_profit
        
        revenue_change_pct = (revenue_change / current_revenue * 100) if current_revenue > 0 else 0
        profit_change_pct = (profit_change / current_profit * 100) if current_profit > 0 else 0
        
        return {
            'current_revenue': current_revenue,
            'optimal_revenue': optimal_revenue,
            'revenue_change': revenue_change,
            'revenue_change_percent': revenue_change_pct,
            'current_profit': current_profit,
            'optimal_profit': optimal_profit,
            'profit_change': profit_change,
            'profit_change_percent': profit_change_pct
        }
    
    def _estimate_marginal_cost(self, product_name: str, current_price: float) -> float:
        """Estimate marginal cost for a product."""
        product_lower = product_name.lower()
        
        # Estimated cost ratios for different bakery products
        cost_ratios = {
            'bread': 0.4,      # 40% of selling price
            'cake': 0.3,       # 30% of selling price
            'cookie': 0.35,    # 35% of selling price
            'pastry': 0.45,    # 45% of selling price
            'muffin': 0.4,     # 40% of selling price
            'croissant': 0.5,  # 50% of selling price
            'pie': 0.35,       # 35% of selling price
            'tart': 0.4,       # 40% of selling price
        }
        
        # Find matching category
        cost_ratio = 0.4  # Default 40%
        for category, ratio in cost_ratios.items():
            if category in product_lower:
                cost_ratio = ratio
                break
        
        return current_price * cost_ratio
    
    def _generate_pricing_recommendations(
        self,
        product_name: str,
        current_price: float,
        optimal_price: float,
        market_analysis: Dict[str, Any],
        revenue_impact: Dict[str, float],
        elasticity: float,
        confidence: float
    ) -> List[str]:
        """Generate actionable pricing recommendations."""
        recommendations = []
        
        price_diff = optimal_price - current_price
        price_diff_pct = (price_diff / current_price * 100) if current_price > 0 else 0
        
        # Price adjustment recommendations
        if abs(price_diff_pct) > 5:  # Significant price change needed
            if price_diff > 0:
                recommendations.append(
                    f"Consider increasing price by ${price_diff:.2f} ({price_diff_pct:.1f}%) "
                    f"to optimize profit"
                )
            else:
                recommendations.append(
                    f"Consider decreasing price by ${abs(price_diff):.2f} ({abs(price_diff_pct):.1f}%) "
                    f"to increase demand"
                )
        else:
            recommendations.append(f"Current pricing for {product_name} is near optimal")
        
        # Market position recommendations
        position = market_analysis['current_position']
        if position == "below_market":
            recommendations.append(
                f"Price is below market average - opportunity to increase margins"
            )
        elif position == "above_market":
            recommendations.append(
                f"Price is above market average - monitor competitor response"
            )
        
        # Revenue impact recommendations
        if revenue_impact['profit_change_percent'] > 10:
            recommendations.append(
                f"Pricing optimization could increase profit by {revenue_impact['profit_change_percent']:.1f}%"
            )
        elif revenue_impact['profit_change_percent'] < -5:
            recommendations.append(
                f"Current pricing may be reducing profit by {abs(revenue_impact['profit_change_percent']):.1f}%"
            )
        
        # Elasticity-based recommendations
        if elasticity > -0.5:  # Inelastic demand
            recommendations.append(
                f"Demand is relatively inelastic - price increases will have minimal impact on sales"
            )
        elif elasticity < -2.0:  # Elastic demand
            recommendations.append(
                f"Demand is price-sensitive - consider promotional pricing or value bundles"
            )
        
        # Confidence-based recommendations
        if confidence < 0.6:
            recommendations.append(
                f"Recommendation confidence is moderate - consider A/B testing price changes"
            )
        
        return recommendations
    
    async def generate_pricing_recommendations(
        self,
        tenant_id: str,
        product_name: Optional[str] = None,
        session: AsyncSession = None
    ) -> Dict[str, Any]:
        """Generate pricing optimization recommendations."""
        if session is None:
            async with get_db_session() as session:
                return await self.generate_pricing_recommendations(tenant_id, product_name, session)
        
        try:
            # Get sales data for analysis
            end_date = datetime.utcnow()
            start_date = end_date - timedelta(days=60)
            
            sales_df = await self.data_pipeline.extract_sales_data(
                tenant_id, start_date, end_date, session
            )
            
            if sales_df.empty:
                logger.warning("No sales data for pricing analysis", tenant_id=tenant_id)
                return {'recommendations': [], 'generated_at': datetime.utcnow().isoformat()}
            
            # Get unique products or analyze specific product
            if product_name:
                products_to_analyze = [product_name]
            else:
                # Analyze top products by volume
                product_volumes = sales_df.groupby('product_name')['quantity'].sum()
                products_to_analyze = product_volumes.nlargest(10).index.tolist()
            
            recommendations = []
            
            for product in products_to_analyze:
                try:
                    product_sales = sales_df[sales_df['product_name'] == product]
                    
                    if product_sales.empty:
                        continue
                    
                    # Calculate current metrics
                    current_price = product_sales['unit_price'].mean()
                    current_demand = product_sales.groupby(
                        product_sales['created_at'].dt.date
                    )['quantity'].sum().mean()
                    
                    # Estimate marginal cost
                    marginal_cost = self._estimate_marginal_cost(product, current_price)
                    
                    # Calculate price elasticity
                    elasticity, confidence = self._calculate_price_elasticity(sales_df, product)
                    
                    # Calculate optimal price
                    optimal_price, expected_demand = self._calculate_optimal_price(
                        current_price, marginal_cost, elasticity, current_demand
                    )
                    
                    # Analyze market position
                    market_analysis = self._analyze_competitor_pricing(product, current_price)
                    
                    # Calculate revenue impact
                    revenue_impact = self._calculate_revenue_impact(
                        current_price, optimal_price, current_demand, 
                        expected_demand, marginal_cost
                    )
                    
                    # Generate recommendations
                    pricing_recommendations = self._generate_pricing_recommendations(
                        product, current_price, optimal_price, market_analysis,
                        revenue_impact, elasticity, confidence
                    )
                    
                    recommendation = {
                        'product_name': product,
                        'current_price': round(current_price, 2),
                        'optimal_price': round(optimal_price, 2),
                        'price_change': round(optimal_price - current_price, 2),
                        'price_change_percent': round(
                            (optimal_price - current_price) / current_price * 100, 1
                        ) if current_price > 0 else 0,
                        'elasticity': round(elasticity, 3),
                        'confidence_score': round(confidence, 3),
                        'current_demand': round(current_demand, 1),
                        'expected_demand': round(expected_demand, 1),
                        'market_analysis': market_analysis,
                        'revenue_impact': {
                            k: round(v, 2) for k, v in revenue_impact.items()
                        },
                        'recommendations': pricing_recommendations,
                        'priority': self._calculate_priority(
                            revenue_impact['profit_change_percent'], confidence
                        )
                    }
                    
                    recommendations.append(recommendation)
                    
                except Exception as e:
                    logger.error(
                        "Failed to analyze product pricing",
                        tenant_id=tenant_id,
                        product=product,
                        error=str(e)
                    )
                    continue
            
            # Sort by priority and potential impact
            recommendations.sort(
                key=lambda x: (
                    self._priority_score(x['priority']),
                    x['revenue_impact']['profit_change_percent']
                ),
                reverse=True
            )
            
            logger.info(
                "Pricing optimization completed",
                tenant_id=tenant_id,
                products_analyzed=len(products_to_analyze),
                recommendations_generated=len(recommendations)
            )
            
            return {
                'pricing_recommendations': recommendations,
                'total_products_analyzed': len(products_to_analyze),
                'analysis_period': {
                    'start': start_date.isoformat(),
                    'end': end_date.isoformat()
                },
                'generated_at': datetime.utcnow().isoformat(),
                'tenant_id': tenant_id
            }
            
        except Exception as e:
            logger.error("Pricing optimization failed", tenant_id=tenant_id, error=str(e))
            raise
    
    def _calculate_priority(self, profit_impact: float, confidence: float) -> str:
        """Calculate priority level for pricing recommendation."""
        # Weight by both impact and confidence
        weighted_impact = profit_impact * confidence
        
        if weighted_impact > 15:
            return "high"
        elif weighted_impact > 5:
            return "medium"
        elif weighted_impact > 0:
            return "low"
        else:
            return "monitor"
    
    def _priority_score(self, priority: str) -> int:
        """Convert priority to numeric score for sorting."""
        scores = {"high": 3, "medium": 2, "low": 1, "monitor": 0}
        return scores.get(priority, 0)
    
    async def analyze_pricing_trends(
        self,
        tenant_id: str,
        days_back: int = 30,
        session: AsyncSession = None
    ) -> Dict[str, Any]:
        """Analyze pricing trends over time."""
        if session is None:
            async with get_db_session() as session:
                return await self.analyze_pricing_trends(tenant_id, days_back, session)
        
        try:
            end_date = datetime.utcnow()
            start_date = end_date - timedelta(days=days_back)
            
            sales_df = await self.data_pipeline.extract_sales_data(
                tenant_id, start_date, end_date, session
            )
            
            if sales_df.empty:
                return {'trends': [], 'generated_at': datetime.utcnow().isoformat()}
            
            # Analyze price trends by product
            trends = []
            
            for product in sales_df['product_name'].unique():
                product_sales = sales_df[sales_df['product_name'] == product]
                
                # Group by week to see trends
                weekly_data = product_sales.groupby(
                    product_sales['created_at'].dt.to_period('W')
                ).agg({
                    'unit_price': 'mean',
                    'quantity': 'sum',
                    'total_amount': 'sum'
                }).reset_index()
                
                if len(weekly_data) < 2:
                    continue
                
                # Calculate trend
                prices = weekly_data['unit_price'].values
                weeks = np.arange(len(prices))
                
                if len(prices) > 1:
                    # Simple linear trend
                    slope = np.polyfit(weeks, prices, 1)[0]
                    
                    trend_direction = "stable"
                    if slope > 0.1:
                        trend_direction = "increasing"
                    elif slope < -0.1:
                        trend_direction = "decreasing"
                    
                    trends.append({
                        'product_name': product,
                        'trend_direction': trend_direction,
                        'price_change_per_week': round(slope, 2),
                        'current_price': round(prices[-1], 2),
                        'price_volatility': round(np.std(prices), 2),
                        'weeks_analyzed': len(weekly_data)
                    })
            
            return {
                'pricing_trends': trends,
                'analysis_period_days': days_back,
                'generated_at': datetime.utcnow().isoformat(),
                'tenant_id': tenant_id
            }
            
        except Exception as e:
            logger.error("Pricing trend analysis failed", tenant_id=tenant_id, error=str(e))
            raise