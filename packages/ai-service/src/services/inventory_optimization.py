"""
Inventory optimization service for AI-powered recommendations.
"""

import asyncio
from datetime import datetime, timedelta
from typing import List, Dict, Any, Optional
import pandas as pd
import numpy as np
from sqlalchemy.ext.asyncio import AsyncSession
import structlog

from ..database import get_db_session
from ..models.analytics import InventoryOptimization
from .data_pipeline import DataPipelineService
from .demand_forecasting import DemandForecastingService

logger = structlog.get_logger()


class InventoryOptimizationService:
    """Service for inventory optimization recommendations."""
    
    def __init__(self):
        self.data_pipeline = DataPipelineService()
        self.demand_service = DemandForecastingService()
        
    def _calculate_safety_stock(
        self,
        avg_consumption: float,
        consumption_std: float,
        lead_time_days: int = 3,
        service_level: float = 0.95
    ) -> float:
        """Calculate safety stock based on demand variability."""
        # Z-score for service level (95% = 1.645, 99% = 2.33)
        z_score = 1.645 if service_level == 0.95 else 2.33
        
        # Safety stock formula: Z * sqrt(lead_time) * std_deviation
        safety_stock = z_score * np.sqrt(lead_time_days) * consumption_std
        return max(0, safety_stock)
    
    def _calculate_economic_order_quantity(
        self,
        annual_demand: float,
        ordering_cost: float = 50.0,  # Default ordering cost
        holding_cost_rate: float = 0.25,  # 25% of item value per year
        unit_cost: float = 1.0
    ) -> float:
        """Calculate Economic Order Quantity (EOQ)."""
        if annual_demand <= 0 or unit_cost <= 0:
            return 0
        
        holding_cost = holding_cost_rate * unit_cost
        
        # EOQ formula: sqrt(2 * D * S / H)
        # D = annual demand, S = ordering cost, H = holding cost per unit
        eoq = np.sqrt((2 * annual_demand * ordering_cost) / holding_cost)
        return max(1, eoq)
    
    def _analyze_consumption_patterns(self, sales_df: pd.DataFrame, item_name: str) -> Dict[str, float]:
        """Analyze consumption patterns for an inventory item."""
        if sales_df.empty:
            return {
                'avg_daily_consumption': 0,
                'consumption_std': 0,
                'max_daily_consumption': 0,
                'trend_factor': 1.0
            }
        
        # Filter for specific item (simplified - would need better product matching)
        # For now, estimate based on overall order patterns
        daily_orders = sales_df.groupby(sales_df['created_at'].dt.date)['quantity'].sum()
        
        # Estimate item consumption as percentage of total orders
        # This would be more sophisticated with actual recipe/product linking
        estimated_item_usage_rate = self._estimate_item_usage_rate(item_name)
        daily_consumption = daily_orders * estimated_item_usage_rate
        
        avg_consumption = daily_consumption.mean()
        consumption_std = daily_consumption.std()
        max_consumption = daily_consumption.max()
        
        # Calculate trend (last 7 days vs previous 7 days)
        if len(daily_consumption) >= 14:
            recent_avg = daily_consumption.tail(7).mean()
            previous_avg = daily_consumption.iloc[-14:-7].mean()
            trend_factor = recent_avg / previous_avg if previous_avg > 0 else 1.0
        else:
            trend_factor = 1.0
        
        return {
            'avg_daily_consumption': float(avg_consumption),
            'consumption_std': float(consumption_std) if not np.isnan(consumption_std) else 0,
            'max_daily_consumption': float(max_consumption),
            'trend_factor': float(trend_factor)
        }
    
    def _estimate_item_usage_rate(self, item_name: str) -> float:
        """Estimate usage rate for inventory item based on name."""
        item_lower = item_name.lower()
        
        # Common bakery ingredients and their typical usage rates
        usage_rates = {
            'flour': 0.8,      # Used in most products
            'sugar': 0.6,      # Used in many products
            'butter': 0.5,     # Used in many products
            'eggs': 0.7,       # Used in most baked goods
            'milk': 0.4,       # Used in some products
            'yeast': 0.3,      # Used in bread products
            'chocolate': 0.2,   # Used in specialty items
            'vanilla': 0.3,     # Used in many desserts
            'salt': 0.9,       # Used in almost everything
            'baking powder': 0.4, # Used in cakes and pastries
        }
        
        # Check for keyword matches
        for ingredient, rate in usage_rates.items():
            if ingredient in item_lower:
                return rate
        
        # Default rate for unknown items
        return 0.2
    
    def _calculate_stockout_probability(
        self,
        current_stock: float,
        avg_consumption: float,
        consumption_std: float,
        days_ahead: int = 7
    ) -> float:
        """Calculate probability of stockout in given period."""
        if avg_consumption <= 0:
            return 0.0
        
        expected_consumption = avg_consumption * days_ahead
        consumption_variance = (consumption_std ** 2) * days_ahead
        
        if consumption_variance <= 0:
            # No variability - deterministic case
            return 1.0 if current_stock < expected_consumption else 0.0
        
        # Use normal distribution approximation
        z_score = (current_stock - expected_consumption) / np.sqrt(consumption_variance)
        
        # Probability of stockout = P(consumption > current_stock)
        # = 1 - P(Z < z_score) where Z is standard normal
        from scipy.stats import norm
        stockout_prob = 1 - norm.cdf(z_score)
        
        return min(1.0, max(0.0, stockout_prob))
    
    def _calculate_carrying_cost_impact(
        self,
        current_stock: float,
        recommended_stock: float,
        unit_cost: float,
        holding_cost_rate: float = 0.25
    ) -> float:
        """Calculate the impact of stock level change on carrying costs."""
        stock_difference = recommended_stock - current_stock
        annual_cost_impact = stock_difference * unit_cost * holding_cost_rate
        
        # Return monthly impact
        return annual_cost_impact / 12
    
    async def generate_inventory_recommendations(
        self,
        tenant_id: str,
        session: AsyncSession = None
    ) -> List[Dict[str, Any]]:
        """Generate inventory optimization recommendations."""
        if session is None:
            async with get_db_session() as session:
                return await self.generate_inventory_recommendations(tenant_id, session)
        
        try:
            # Get current inventory data
            inventory_df = await self.data_pipeline.extract_inventory_data(tenant_id, session)
            
            if inventory_df.empty:
                logger.warning("No inventory data available", tenant_id=tenant_id)
                return []
            
            # Get historical sales data for consumption analysis
            end_date = datetime.utcnow()
            start_date = end_date - timedelta(days=60)
            sales_df = await self.data_pipeline.extract_sales_data(
                tenant_id, start_date, end_date, session
            )
            
            recommendations = []
            
            for _, item in inventory_df.iterrows():
                try:
                    # Analyze consumption patterns
                    consumption_analysis = self._analyze_consumption_patterns(sales_df, item['name'])
                    
                    avg_consumption = consumption_analysis['avg_daily_consumption']
                    consumption_std = consumption_analysis['consumption_std']
                    trend_factor = consumption_analysis['trend_factor']
                    
                    # Adjust for trend
                    adjusted_avg_consumption = avg_consumption * trend_factor
                    
                    # Calculate safety stock
                    safety_stock = self._calculate_safety_stock(
                        adjusted_avg_consumption,
                        consumption_std,
                        lead_time_days=3,
                        service_level=0.95
                    )
                    
                    # Calculate reorder point
                    lead_time_demand = adjusted_avg_consumption * 3  # 3-day lead time
                    reorder_point = lead_time_demand + safety_stock
                    
                    # Calculate optimal order quantity
                    annual_demand = adjusted_avg_consumption * 365
                    unit_cost = float(item.get('unit_cost', 1.0))
                    optimal_order_qty = self._calculate_economic_order_quantity(
                        annual_demand,
                        ordering_cost=50.0,
                        holding_cost_rate=0.25,
                        unit_cost=unit_cost
                    )
                    
                    # Calculate recommended stock level
                    current_stock = float(item['current_stock'])
                    recommended_stock = max(reorder_point, current_stock * 0.5)  # At least 50% of current
                    
                    # Calculate stockout probability
                    stockout_prob = self._calculate_stockout_probability(
                        current_stock,
                        adjusted_avg_consumption,
                        consumption_std,
                        days_ahead=7
                    )
                    
                    # Calculate carrying cost impact
                    carrying_cost_impact = self._calculate_carrying_cost_impact(
                        current_stock,
                        recommended_stock,
                        unit_cost
                    )
                    
                    # Store optimization result
                    optimization = InventoryOptimization(
                        tenant_id=tenant_id,
                        inventory_item_id=item['id'],
                        item_name=item['name'],
                        current_stock=current_stock,
                        recommended_stock_level=recommended_stock,
                        reorder_point=reorder_point,
                        optimal_order_quantity=optimal_order_qty,
                        predicted_consumption_rate=adjusted_avg_consumption,
                        stockout_probability=stockout_prob,
                        carrying_cost_impact=carrying_cost_impact,
                        analysis_date=datetime.utcnow(),
                        forecast_horizon_days=30,
                        model_version="v1.0.0",
                        confidence_score=0.8
                    )
                    
                    session.add(optimization)
                    
                    # Create recommendation
                    recommendation = {
                        'item_id': str(item['id']),
                        'item_name': item['name'],
                        'current_stock': current_stock,
                        'recommended_stock_level': round(recommended_stock, 2),
                        'reorder_point': round(reorder_point, 2),
                        'optimal_order_quantity': round(optimal_order_qty, 2),
                        'predicted_consumption_rate': round(adjusted_avg_consumption, 2),
                        'stockout_probability': round(stockout_prob, 3),
                        'carrying_cost_impact': round(carrying_cost_impact, 2),
                        'priority': self._calculate_priority(stockout_prob, current_stock, item['minimum_threshold']),
                        'recommendations': self._generate_item_recommendations(
                            current_stock,
                            recommended_stock,
                            reorder_point,
                            stockout_prob,
                            item['name']
                        )
                    }
                    
                    recommendations.append(recommendation)
                    
                except Exception as e:
                    logger.error(
                        "Failed to process inventory item",
                        tenant_id=tenant_id,
                        item_id=item.get('id'),
                        item_name=item.get('name'),
                        error=str(e)
                    )
                    continue
            
            await session.commit()
            
            # Sort by priority
            recommendations.sort(key=lambda x: self._priority_score(x['priority']), reverse=True)
            
            logger.info(
                "Inventory optimization completed",
                tenant_id=tenant_id,
                items_analyzed=len(inventory_df),
                recommendations_generated=len(recommendations)
            )
            
            return recommendations
            
        except Exception as e:
            logger.error("Inventory optimization failed", tenant_id=tenant_id, error=str(e))
            await session.rollback()
            raise
    
    def _calculate_priority(
        self,
        stockout_prob: float,
        current_stock: float,
        minimum_threshold: float
    ) -> str:
        """Calculate priority level for inventory recommendation."""
        if stockout_prob > 0.8 or current_stock < minimum_threshold * 0.5:
            return "critical"
        elif stockout_prob > 0.5 or current_stock < minimum_threshold:
            return "high"
        elif stockout_prob > 0.2:
            return "medium"
        else:
            return "low"
    
    def _priority_score(self, priority: str) -> int:
        """Convert priority to numeric score for sorting."""
        scores = {"critical": 4, "high": 3, "medium": 2, "low": 1}
        return scores.get(priority, 0)
    
    def _generate_item_recommendations(
        self,
        current_stock: float,
        recommended_stock: float,
        reorder_point: float,
        stockout_prob: float,
        item_name: str
    ) -> List[str]:
        """Generate specific recommendations for an inventory item."""
        recommendations = []
        
        if current_stock < reorder_point:
            recommendations.append(f"Reorder {item_name} immediately - below reorder point")
        
        if stockout_prob > 0.5:
            recommendations.append(f"High stockout risk for {item_name} - consider emergency order")
        
        if recommended_stock > current_stock * 1.5:
            recommendations.append(f"Consider increasing regular order quantity for {item_name}")
        
        if current_stock > recommended_stock * 2:
            recommendations.append(f"Current stock of {item_name} may be excessive - reduce next order")
        
        if not recommendations:
            recommendations.append(f"Stock level for {item_name} is optimal")
        
        return recommendations
    
    async def get_shopping_list(
        self,
        tenant_id: str,
        days_ahead: int = 7,
        session: AsyncSession = None
    ) -> Dict[str, Any]:
        """Generate automated shopping list based on predicted demand."""
        if session is None:
            async with get_db_session() as session:
                return await self.get_shopping_list(tenant_id, days_ahead, session)
        
        try:
            recommendations = await self.generate_inventory_recommendations(tenant_id, session)
            
            shopping_list = []
            total_estimated_cost = 0
            
            for rec in recommendations:
                if rec['priority'] in ['critical', 'high'] or rec['current_stock'] < rec['reorder_point']:
                    # Calculate quantity needed
                    quantity_needed = max(
                        rec['optimal_order_quantity'],
                        rec['reorder_point'] - rec['current_stock']
                    )
                    
                    # Estimate cost (would use actual unit costs from inventory)
                    estimated_unit_cost = self._estimate_unit_cost(rec['item_name'])
                    estimated_cost = quantity_needed * estimated_unit_cost
                    total_estimated_cost += estimated_cost
                    
                    shopping_item = {
                        'item_name': rec['item_name'],
                        'current_stock': rec['current_stock'],
                        'quantity_needed': round(quantity_needed, 2),
                        'priority': rec['priority'],
                        'estimated_cost': round(estimated_cost, 2),
                        'reason': rec['recommendations'][0] if rec['recommendations'] else 'Stock replenishment'
                    }
                    
                    shopping_list.append(shopping_item)
            
            return {
                'shopping_list': shopping_list,
                'total_items': len(shopping_list),
                'total_estimated_cost': round(total_estimated_cost, 2),
                'forecast_period_days': days_ahead,
                'generated_at': datetime.utcnow().isoformat(),
                'tenant_id': tenant_id
            }
            
        except Exception as e:
            logger.error("Shopping list generation failed", tenant_id=tenant_id, error=str(e))
            raise
    
    def _estimate_unit_cost(self, item_name: str) -> float:
        """Estimate unit cost for inventory item."""
        item_lower = item_name.lower()
        
        # Estimated costs for common bakery ingredients (per unit)
        cost_estimates = {
            'flour': 0.50,      # per lb
            'sugar': 0.60,      # per lb
            'butter': 3.00,     # per lb
            'eggs': 0.25,       # per egg
            'milk': 0.50,       # per cup
            'yeast': 0.10,      # per packet
            'chocolate': 4.00,   # per lb
            'vanilla': 0.50,     # per tsp
            'salt': 0.05,       # per tsp
            'baking powder': 0.10, # per tsp
        }
        
        # Check for keyword matches
        for ingredient, cost in cost_estimates.items():
            if ingredient in item_lower:
                return cost
        
        # Default cost for unknown items
        return 1.00