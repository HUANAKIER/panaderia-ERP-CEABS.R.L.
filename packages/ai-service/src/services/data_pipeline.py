"""
Data pipeline service for extracting and processing business data for AI analysis.
"""

import asyncio
from datetime import datetime, timedelta
from typing import List, Dict, Any, Optional
import pandas as pd
import numpy as np
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession
import structlog
import httpx

from ..database import get_db_session
from ..config import get_settings
from ..models.analytics import SalesAnalysis

logger = structlog.get_logger()


class DataPipelineService:
    """Service for data extraction and processing."""
    
    def __init__(self):
        self.settings = get_settings()
        self._http_client = None
    
    @property
    def http_client(self) -> httpx.AsyncClient:
        """Get HTTP client for backend API calls."""
        if not self._http_client:
            self._http_client = httpx.AsyncClient(
                base_url=self.settings.backend_service_url,
                timeout=30.0
            )
        return self._http_client
    
    async def extract_sales_data(
        self,
        tenant_id: str,
        start_date: datetime,
        end_date: datetime,
        session: AsyncSession
    ) -> pd.DataFrame:
        """Extract sales data from the main database."""
        try:
            query = text("""
                SELECT 
                    o.id as order_id,
                    o.created_at,
                    o.total_amount,
                    o.status,
                    o.customer_id,
                    COALESCE(oi.quantity, 1) as quantity,
                    COALESCE(oi.unit_price, o.total_amount) as unit_price,
                    COALESCE(oi.product_name, 'Unknown Product') as product_name,
                    COALESCE(c.personal_info->>'name', 'Unknown Customer') as customer_name,
                    EXTRACT(HOUR FROM o.created_at) as hour_of_day,
                    EXTRACT(DOW FROM o.created_at) as day_of_week,
                    EXTRACT(MONTH FROM o.created_at) as month
                FROM orders o
                LEFT JOIN order_items oi ON o.id = oi.order_id
                LEFT JOIN customers c ON o.customer_id = c.id
                WHERE o.tenant_id = :tenant_id
                    AND o.created_at >= :start_date
                    AND o.created_at <= :end_date
                    AND o.status IN ('completed', 'delivered')
                    AND o.deleted_at IS NULL
                ORDER BY o.created_at
            """)
            
            result = await session.execute(
                query,
                {
                    "tenant_id": tenant_id,
                    "start_date": start_date,
                    "end_date": end_date
                }
            )
            
            rows = result.fetchall()
            
            if not rows:
                logger.info(
                    "No sales data found for period",
                    tenant_id=tenant_id,
                    start_date=start_date.isoformat(),
                    end_date=end_date.isoformat()
                )
                return pd.DataFrame()
            
            # Convert to DataFrame
            df = pd.DataFrame([dict(row._mapping) for row in rows])
            
            # Data type conversions with error handling
            df['created_at'] = pd.to_datetime(df['created_at'], errors='coerce')
            df['total_amount'] = pd.to_numeric(df['total_amount'], errors='coerce').fillna(0)
            df['quantity'] = pd.to_numeric(df['quantity'], errors='coerce').fillna(1)
            df['unit_price'] = pd.to_numeric(df['unit_price'], errors='coerce').fillna(0)
            
            # Remove rows with invalid dates
            df = df.dropna(subset=['created_at'])
            
            logger.info(
                "Sales data extracted successfully",
                tenant_id=tenant_id,
                rows_extracted=len(df),
                date_range_days=(end_date - start_date).days
            )
            
            return df
            
        except Exception as e:
            logger.error(
                "Failed to extract sales data",
                tenant_id=tenant_id,
                error=str(e),
                start_date=start_date.isoformat(),
                end_date=end_date.isoformat()
            )
            raise
    
    async def extract_inventory_data(
        self,
        tenant_id: str,
        session: AsyncSession
    ) -> pd.DataFrame:
        """Extract current inventory data."""
        query = text("""
            SELECT 
                id,
                name,
                category,
                current_stock,
                minimum_threshold,
                unit,
                unit_cost,
                last_updated
            FROM inventory_items
            WHERE tenant_id = :tenant_id
                AND deleted_at IS NULL
        """)
        
        result = await session.execute(query, {"tenant_id": tenant_id})
        rows = result.fetchall()
        
        if not rows:
            return pd.DataFrame()
        
        df = pd.DataFrame([dict(row._mapping) for row in rows])
        
        # Data type conversions
        df['current_stock'] = pd.to_numeric(df['current_stock'], errors='coerce')
        df['minimum_threshold'] = pd.to_numeric(df['minimum_threshold'], errors='coerce')
        df['unit_cost'] = pd.to_numeric(df['unit_cost'], errors='coerce')
        df['last_updated'] = pd.to_datetime(df['last_updated'])
        
        return df
    
    async def extract_customer_data(
        self,
        tenant_id: str,
        session: AsyncSession
    ) -> pd.DataFrame:
        """Extract customer data with order history."""
        query = text("""
            SELECT 
                c.id as customer_id,
                c.personal_info->>'name' as customer_name,
                c.personal_info->>'email' as customer_email,
                c.created_at as customer_since,
                COUNT(o.id) as total_orders,
                COALESCE(SUM(o.total_amount), 0) as total_spent,
                COALESCE(AVG(o.total_amount), 0) as avg_order_value,
                MAX(o.created_at) as last_order_date,
                MIN(o.created_at) as first_order_date
            FROM customers c
            LEFT JOIN orders o ON c.id = o.customer_id AND o.status IN ('completed', 'delivered')
            WHERE c.tenant_id = :tenant_id
                AND c.deleted_at IS NULL
            GROUP BY c.id, c.personal_info, c.created_at
        """)
        
        result = await session.execute(query, {"tenant_id": tenant_id})
        rows = result.fetchall()
        
        if not rows:
            return pd.DataFrame()
        
        df = pd.DataFrame([dict(row._mapping) for row in rows])
        
        # Data type conversions
        df['customer_since'] = pd.to_datetime(df['customer_since'])
        df['total_spent'] = pd.to_numeric(df['total_spent'], errors='coerce')
        df['avg_order_value'] = pd.to_numeric(df['avg_order_value'], errors='coerce')
        df['last_order_date'] = pd.to_datetime(df['last_order_date'])
        df['first_order_date'] = pd.to_datetime(df['first_order_date'])
        
        return df
    
    def process_sales_trends(self, sales_df: pd.DataFrame) -> Dict[str, Any]:
        """Process sales data to identify trends and patterns."""
        if sales_df.empty:
            return {
                "total_revenue": 0,
                "total_orders": 0,
                "average_order_value": 0,
                "trends": [],
                "peak_periods": [],
                "seasonal_patterns": {}
            }
        
        # Basic metrics
        total_revenue = float(sales_df['total_amount'].sum())
        total_orders = len(sales_df['order_id'].unique())
        avg_order_value = float(sales_df['total_amount'].mean()) if total_orders > 0 else 0
        
        # Daily trends
        daily_sales = sales_df.groupby(sales_df['created_at'].dt.date).agg({
            'total_amount': 'sum',
            'order_id': 'nunique'
        }).reset_index()
        
        daily_trends = []
        for _, row in daily_sales.iterrows():
            daily_trends.append({
                "date": row['created_at'].isoformat(),
                "revenue": float(row['total_amount']),
                "orders": int(row['order_id'])
            })
        
        # Peak periods (hours of day)
        hourly_sales = sales_df.groupby('hour_of_day')['total_amount'].sum()
        peak_hours = hourly_sales.nlargest(3).index.tolist()
        
        peak_periods = [
            {
                "type": "hourly",
                "periods": [{"hour": int(hour), "revenue": float(hourly_sales[hour])} for hour in peak_hours]
            }
        ]
        
        # Day of week patterns
        dow_sales = sales_df.groupby('day_of_week')['total_amount'].sum()
        dow_names = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
        
        seasonal_patterns = {
            "day_of_week": [
                {
                    "day": dow_names[int(dow)],
                    "day_number": int(dow),
                    "revenue": float(revenue)
                }
                for dow, revenue in dow_sales.items()
            ]
        }
        
        # Monthly patterns if data spans multiple months
        if len(sales_df['month'].unique()) > 1:
            monthly_sales = sales_df.groupby('month')['total_amount'].sum()
            seasonal_patterns["monthly"] = [
                {
                    "month": int(month),
                    "revenue": float(revenue)
                }
                for month, revenue in monthly_sales.items()
            ]
        
        return {
            "total_revenue": total_revenue,
            "total_orders": total_orders,
            "average_order_value": avg_order_value,
            "trends": daily_trends,
            "peak_periods": peak_periods,
            "seasonal_patterns": seasonal_patterns
        }
    
    def generate_insights(self, analysis_data: Dict[str, Any]) -> List[Dict[str, Any]]:
        """Generate business insights from analysis data."""
        insights = []
        
        # Revenue insights
        if analysis_data["total_revenue"] > 0:
            insights.append({
                "type": "revenue",
                "title": "Revenue Performance",
                "description": f"Generated ${analysis_data['total_revenue']:.2f} from {analysis_data['total_orders']} orders",
                "impact": "positive" if analysis_data["total_revenue"] > 1000 else "neutral"
            })
        
        # Peak period insights
        if analysis_data.get("peak_periods"):
            peak_hours = analysis_data["peak_periods"][0]["periods"]
            if peak_hours:
                top_hour = peak_hours[0]["hour"]
                insights.append({
                    "type": "timing",
                    "title": "Peak Sales Hour",
                    "description": f"Highest sales occur at {top_hour}:00",
                    "impact": "informational"
                })
        
        # Day of week insights
        dow_patterns = analysis_data.get("seasonal_patterns", {}).get("day_of_week", [])
        if dow_patterns:
            best_day = max(dow_patterns, key=lambda x: x["revenue"])
            insights.append({
                "type": "seasonal",
                "title": "Best Sales Day",
                "description": f"{best_day['day']} is your strongest sales day with ${best_day['revenue']:.2f}",
                "impact": "positive"
            })
        
        return insights
    
    def generate_recommendations(self, analysis_data: Dict[str, Any]) -> List[Dict[str, Any]]:
        """Generate actionable business recommendations."""
        recommendations = []
        
        # Average order value recommendations
        aov = analysis_data.get("average_order_value", 0)
        if aov > 0 and aov < 25:
            recommendations.append({
                "type": "pricing",
                "priority": "medium",
                "title": "Increase Average Order Value",
                "description": f"Current AOV is ${aov:.2f}. Consider bundling products or offering upsells.",
                "expected_impact": "10-20% revenue increase"
            })
        
        # Peak period recommendations
        dow_patterns = analysis_data.get("seasonal_patterns", {}).get("day_of_week", [])
        if dow_patterns:
            weak_days = [day for day in dow_patterns if day["revenue"] < analysis_data["total_revenue"] * 0.1]
            if weak_days:
                recommendations.append({
                    "type": "marketing",
                    "priority": "high",
                    "title": "Boost Weak Day Sales",
                    "description": f"Consider promotions on {', '.join([d['day'] for d in weak_days[:2]])} to increase sales.",
                    "expected_impact": "5-15% weekly revenue increase"
                })
        
        return recommendations
    
    async def run_sales_analysis(
        self,
        tenant_id: str,
        start_date: datetime,
        end_date: datetime,
        analysis_type: str = "weekly"
    ) -> Dict[str, Any]:
        """Run complete sales trend analysis."""
        async with get_db_session() as session:
            try:
                # Extract sales data
                sales_df = await self.extract_sales_data(tenant_id, start_date, end_date, session)
                
                # Process trends
                analysis_data = self.process_sales_trends(sales_df)
                
                # Generate insights and recommendations
                insights = self.generate_insights(analysis_data)
                recommendations = self.generate_recommendations(analysis_data)
                
                # Store results
                sales_analysis = SalesAnalysis(
                    tenant_id=tenant_id,
                    analysis_type=analysis_type,
                    period_start=start_date,
                    period_end=end_date,
                    total_revenue=analysis_data["total_revenue"],
                    total_orders=analysis_data["total_orders"],
                    average_order_value=analysis_data["average_order_value"],
                    trend_data=analysis_data["trends"],
                    peak_periods=analysis_data["peak_periods"],
                    seasonal_patterns=analysis_data["seasonal_patterns"],
                    insights=insights,
                    recommendations=recommendations,
                    confidence_score=0.85  # Base confidence score
                )
                
                session.add(sales_analysis)
                await session.commit()
                
                logger.info(
                    "Sales analysis completed",
                    tenant_id=tenant_id,
                    analysis_type=analysis_type,
                    total_revenue=analysis_data["total_revenue"]
                )
                
                return {
                    "analysis_id": str(sales_analysis.id),
                    "analysis_type": analysis_type,
                    "period": {
                        "start": start_date.isoformat(),
                        "end": end_date.isoformat()
                    },
                    "metrics": {
                        "total_revenue": analysis_data["total_revenue"],
                        "total_orders": analysis_data["total_orders"],
                        "average_order_value": analysis_data["average_order_value"]
                    },
                    "trends": analysis_data["trends"],
                    "peak_periods": analysis_data["peak_periods"],
                    "seasonal_patterns": analysis_data["seasonal_patterns"],
                    "insights": insights,
                    "recommendations": recommendations,
                    "confidence_score": 0.85
                }
                
            except Exception as e:
                logger.error("Sales analysis failed", tenant_id=tenant_id, error=str(e))
                await session.rollback()
                raise
    
    async def close(self):
        """Close HTTP client."""
        if self._http_client:
            await self._http_client.aclose()