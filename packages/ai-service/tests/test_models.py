"""
Tests for analytics models.
"""

import pytest
from datetime import datetime, timedelta
import uuid
from sqlalchemy import select

from src.models.analytics import (
    SalesAnalysis,
    DemandForecast,
    CustomerInsight,
    InventoryOptimization,
    AnomalyDetection
)


class TestSalesAnalysis:
    """Test cases for SalesAnalysis model."""
    
    @pytest.mark.asyncio
    async def test_create_sales_analysis(self, db_session, sample_tenant_id):
        """Test creating a sales analysis record."""
        analysis = SalesAnalysis(
            tenant_id=sample_tenant_id,
            analysis_type="weekly",
            period_start=datetime.utcnow() - timedelta(days=7),
            period_end=datetime.utcnow(),
            total_revenue=1500.0,
            total_orders=50,
            average_order_value=30.0,
            trend_data=[
                {"date": "2024-01-01", "revenue": 200.0, "orders": 8},
                {"date": "2024-01-02", "revenue": 250.0, "orders": 10}
            ],
            peak_periods=[
                {
                    "type": "hourly",
                    "periods": [{"hour": 8, "revenue": 150.0}]
                }
            ],
            seasonal_patterns={
                "day_of_week": [
                    {"day": "Monday", "day_number": 1, "revenue": 300.0}
                ]
            },
            insights=[
                {
                    "type": "revenue",
                    "title": "Strong Performance",
                    "description": "Revenue exceeded expectations",
                    "impact": "positive"
                }
            ],
            recommendations=[
                {
                    "type": "inventory",
                    "priority": "medium",
                    "title": "Stock Management",
                    "description": "Consider increasing popular item inventory",
                    "expected_impact": "5-10% revenue increase"
                }
            ],
            confidence_score=0.85
        )
        
        db_session.add(analysis)
        await db_session.commit()
        
        # Verify the record was created
        assert analysis.id is not None
        assert analysis.tenant_id == sample_tenant_id
        assert analysis.analysis_type == "weekly"
        assert analysis.total_revenue == 1500.0
        assert analysis.total_orders == 50
        assert analysis.average_order_value == 30.0
        assert analysis.confidence_score == 0.85
        assert analysis.created_at is not None
        assert analysis.updated_at is not None
        
        # Verify JSON fields
        assert isinstance(analysis.trend_data, list)
        assert len(analysis.trend_data) == 2
        assert isinstance(analysis.peak_periods, list)
        assert isinstance(analysis.seasonal_patterns, dict)
        assert isinstance(analysis.insights, list)
        assert isinstance(analysis.recommendations, list)
    
    @pytest.mark.asyncio
    async def test_query_sales_analysis_by_tenant(self, db_session, sample_tenant_id):
        """Test querying sales analysis by tenant."""
        # Create multiple analyses
        for i in range(3):
            analysis = SalesAnalysis(
                tenant_id=sample_tenant_id,
                analysis_type="daily",
                period_start=datetime.utcnow() - timedelta(days=i+1),
                period_end=datetime.utcnow() - timedelta(days=i),
                total_revenue=100.0 * (i + 1),
                total_orders=10 * (i + 1),
                average_order_value=10.0,
                trend_data=[],
                confidence_score=0.8
            )
            db_session.add(analysis)
        
        await db_session.commit()
        
        # Query by tenant
        result = await db_session.execute(
            select(SalesAnalysis).where(SalesAnalysis.tenant_id == sample_tenant_id)
        )
        analyses = result.scalars().all()
        
        assert len(analyses) == 3
        for analysis in analyses:
            assert str(analysis.tenant_id) == sample_tenant_id


class TestDemandForecast:
    """Test cases for DemandForecast model."""
    
    @pytest.mark.asyncio
    async def test_create_demand_forecast(self, db_session, sample_tenant_id):
        """Test creating a demand forecast record."""
        product_id = str(uuid.uuid4())
        
        forecast = DemandForecast(
            tenant_id=sample_tenant_id,
            product_id=product_id,
            product_name="Croissant",
            forecast_type="product",
            forecast_date=datetime.utcnow() + timedelta(days=1),
            forecast_horizon_days=7,
            predicted_demand=25.0,
            predicted_revenue=375.0,
            confidence_interval_lower=20.0,
            confidence_interval_upper=30.0,
            model_version="v1.0.0",
            model_accuracy=0.82,
            feature_importance={
                "day_of_week": 0.35,
                "weather": 0.25,
                "historical_trend": 0.40
            }
        )
        
        db_session.add(forecast)
        await db_session.commit()
        
        # Verify the record was created
        assert forecast.id is not None
        assert str(forecast.tenant_id) == sample_tenant_id
        assert str(forecast.product_id) == product_id
        assert forecast.product_name == "Croissant"
        assert forecast.forecast_type == "product"
        assert forecast.predicted_demand == 25.0
        assert forecast.predicted_revenue == 375.0
        assert forecast.model_version == "v1.0.0"
        assert forecast.is_active is True
        assert isinstance(forecast.feature_importance, dict)


class TestCustomerInsight:
    """Test cases for CustomerInsight model."""
    
    @pytest.mark.asyncio
    async def test_create_customer_insight(self, db_session, sample_tenant_id, sample_customer_id):
        """Test creating a customer insight record."""
        insight = CustomerInsight(
            tenant_id=sample_tenant_id,
            customer_id=sample_customer_id,
            insight_type="behavior",
            analysis_period_start=datetime.utcnow() - timedelta(days=30),
            analysis_period_end=datetime.utcnow(),
            purchase_frequency=2.5,
            average_order_value=28.50,
            lifetime_value=285.0,
            churn_probability=0.15,
            preferred_products=[
                {"product": "Croissant", "frequency": 0.6},
                {"product": "Coffee", "frequency": 0.8}
            ],
            purchase_patterns={
                "preferred_time": "morning",
                "frequency": "weekly",
                "seasonal_preference": "pastries"
            },
            product_recommendations=[
                {"product": "Danish", "confidence": 0.7},
                {"product": "Muffin", "confidence": 0.6}
            ],
            confidence_score=0.78
        )
        
        db_session.add(insight)
        await db_session.commit()
        
        # Verify the record was created
        assert insight.id is not None
        assert str(insight.tenant_id) == sample_tenant_id
        assert str(insight.customer_id) == sample_customer_id
        assert insight.insight_type == "behavior"
        assert insight.purchase_frequency == 2.5
        assert insight.churn_probability == 0.15
        assert isinstance(insight.preferred_products, list)
        assert isinstance(insight.purchase_patterns, dict)


class TestInventoryOptimization:
    """Test cases for InventoryOptimization model."""
    
    @pytest.mark.asyncio
    async def test_create_inventory_optimization(self, db_session, sample_tenant_id):
        """Test creating an inventory optimization record."""
        item_id = str(uuid.uuid4())
        
        optimization = InventoryOptimization(
            tenant_id=sample_tenant_id,
            inventory_item_id=item_id,
            item_name="Flour",
            current_stock=25.0,
            recommended_stock_level=50.0,
            reorder_point=15.0,
            optimal_order_quantity=30.0,
            predicted_consumption_rate=2.5,
            stockout_probability=0.05,
            carrying_cost_impact=125.0,
            forecast_horizon_days=14,
            model_version="v1.0.0",
            confidence_score=0.88
        )
        
        db_session.add(optimization)
        await db_session.commit()
        
        # Verify the record was created
        assert optimization.id is not None
        assert str(optimization.tenant_id) == sample_tenant_id
        assert str(optimization.inventory_item_id) == item_id
        assert optimization.item_name == "Flour"
        assert optimization.current_stock == 25.0
        assert optimization.recommended_stock_level == 50.0
        assert optimization.predicted_consumption_rate == 2.5
        assert optimization.is_active is True


class TestAnomalyDetection:
    """Test cases for AnomalyDetection model."""
    
    @pytest.mark.asyncio
    async def test_create_anomaly_detection(self, db_session, sample_tenant_id):
        """Test creating an anomaly detection record."""
        entity_id = str(uuid.uuid4())
        
        anomaly = AnomalyDetection(
            tenant_id=sample_tenant_id,
            anomaly_type="sales",
            entity_type="product",
            entity_id=entity_id,
            anomaly_score=0.92,
            severity="high",
            expected_value=100.0,
            actual_value=45.0,
            deviation_percentage=-55.0,
            description="Significant drop in product sales compared to historical average",
            potential_causes=[
                "Supply chain disruption",
                "Competitor promotion",
                "Quality issue"
            ],
            recommended_actions=[
                "Check inventory levels",
                "Review customer feedback",
                "Investigate competitor activity"
            ],
            status="open"
        )
        
        db_session.add(anomaly)
        await db_session.commit()
        
        # Verify the record was created
        assert anomaly.id is not None
        assert str(anomaly.tenant_id) == sample_tenant_id
        assert anomaly.anomaly_type == "sales"
        assert anomaly.severity == "high"
        assert anomaly.anomaly_score == 0.92
        assert anomaly.expected_value == 100.0
        assert anomaly.actual_value == 45.0
        assert anomaly.deviation_percentage == -55.0
        assert anomaly.status == "open"
        assert isinstance(anomaly.potential_causes, list)
        assert isinstance(anomaly.recommended_actions, list)
    
    @pytest.mark.asyncio
    async def test_update_anomaly_status(self, db_session, sample_tenant_id):
        """Test updating anomaly status."""
        anomaly = AnomalyDetection(
            tenant_id=sample_tenant_id,
            anomaly_type="inventory",
            severity="medium",
            anomaly_score=0.75,
            description="Unusual inventory consumption pattern",
            status="open"
        )
        
        db_session.add(anomaly)
        await db_session.commit()
        
        # Update status
        anomaly.status = "resolved"
        anomaly.resolved_at = datetime.utcnow()
        anomaly.resolution_notes = "Issue resolved after inventory recount"
        
        await db_session.commit()
        
        # Verify update
        assert anomaly.status == "resolved"
        assert anomaly.resolved_at is not None
        assert anomaly.resolution_notes == "Issue resolved after inventory recount"
        assert anomaly.updated_at is not None
    
    @pytest.mark.asyncio
    async def test_query_anomalies_by_severity(self, db_session, sample_tenant_id):
        """Test querying anomalies by severity."""
        # Create anomalies with different severities
        severities = ["low", "medium", "high", "critical"]
        
        for severity in severities:
            anomaly = AnomalyDetection(
                tenant_id=sample_tenant_id,
                anomaly_type="sales",
                severity=severity,
                anomaly_score=0.5,
                description=f"Test {severity} anomaly"
            )
            db_session.add(anomaly)
        
        await db_session.commit()
        
        # Query high and critical anomalies
        result = await db_session.execute(
            select(AnomalyDetection).where(
                AnomalyDetection.tenant_id == sample_tenant_id,
                AnomalyDetection.severity.in_(["high", "critical"])
            )
        )
        high_priority_anomalies = result.scalars().all()
        
        assert len(high_priority_anomalies) == 2
        for anomaly in high_priority_anomalies:
            assert anomaly.severity in ["high", "critical"]