"""
Data models for AI analytics and insights.
"""

from sqlalchemy import Column, String, DateTime, Float, Integer, Text, JSON, Boolean, Index
from sqlalchemy.dialects.postgresql import UUID
from datetime import datetime
import uuid

from ..database import Base


class SalesAnalysis(Base):
    """Model for storing sales trend analysis results."""
    
    __tablename__ = "ai_sales_analysis"
    
    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    tenant_id = Column(UUID(as_uuid=True), nullable=False, index=True)
    
    # Analysis metadata
    analysis_type = Column(String(50), nullable=False)  # 'daily', 'weekly', 'monthly'
    period_start = Column(DateTime, nullable=False)
    period_end = Column(DateTime, nullable=False)
    
    # Analysis results
    total_revenue = Column(Float, nullable=False)
    total_orders = Column(Integer, nullable=False)
    average_order_value = Column(Float, nullable=False)
    
    # Trend data (JSON format)
    trend_data = Column(JSON, nullable=False)
    peak_periods = Column(JSON, nullable=True)
    seasonal_patterns = Column(JSON, nullable=True)
    
    # Insights and recommendations
    insights = Column(JSON, nullable=True)
    recommendations = Column(JSON, nullable=True)
    
    # Metadata
    confidence_score = Column(Float, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)
    
    __table_args__ = (
        Index('idx_sales_analysis_tenant_period', 'tenant_id', 'period_start', 'period_end'),
        Index('idx_sales_analysis_type', 'tenant_id', 'analysis_type'),
    )


class DemandForecast(Base):
    """Model for storing demand prediction results."""
    
    __tablename__ = "ai_demand_forecast"
    
    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    tenant_id = Column(UUID(as_uuid=True), nullable=False, index=True)
    
    # Forecast metadata
    product_id = Column(UUID(as_uuid=True), nullable=True)  # Null for aggregate forecasts
    product_name = Column(String(255), nullable=True)
    forecast_type = Column(String(50), nullable=False)  # 'product', 'category', 'aggregate'
    
    # Forecast period
    forecast_date = Column(DateTime, nullable=False)
    forecast_horizon_days = Column(Integer, nullable=False)
    
    # Prediction results
    predicted_demand = Column(Float, nullable=False)
    predicted_revenue = Column(Float, nullable=True)
    confidence_interval_lower = Column(Float, nullable=True)
    confidence_interval_upper = Column(Float, nullable=True)
    
    # Model information
    model_version = Column(String(50), nullable=False)
    model_accuracy = Column(Float, nullable=True)
    feature_importance = Column(JSON, nullable=True)
    
    # Metadata
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)
    is_active = Column(Boolean, default=True, nullable=False)
    
    __table_args__ = (
        Index('idx_demand_forecast_tenant_date', 'tenant_id', 'forecast_date'),
        Index('idx_demand_forecast_product', 'tenant_id', 'product_id', 'forecast_date'),
    )


class CustomerInsight(Base):
    """Model for storing customer behavior insights."""
    
    __tablename__ = "ai_customer_insights"
    
    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    tenant_id = Column(UUID(as_uuid=True), nullable=False, index=True)
    customer_id = Column(UUID(as_uuid=True), nullable=True)  # Null for segment insights
    
    # Insight metadata
    insight_type = Column(String(50), nullable=False)  # 'behavior', 'preference', 'segment'
    analysis_period_start = Column(DateTime, nullable=False)
    analysis_period_end = Column(DateTime, nullable=False)
    
    # Customer metrics
    purchase_frequency = Column(Float, nullable=True)
    average_order_value = Column(Float, nullable=True)
    lifetime_value = Column(Float, nullable=True)
    churn_probability = Column(Float, nullable=True)
    
    # Behavioral data
    preferred_products = Column(JSON, nullable=True)
    purchase_patterns = Column(JSON, nullable=True)
    seasonal_preferences = Column(JSON, nullable=True)
    
    # Recommendations
    product_recommendations = Column(JSON, nullable=True)
    marketing_recommendations = Column(JSON, nullable=True)
    
    # Metadata
    confidence_score = Column(Float, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)
    
    __table_args__ = (
        Index('idx_customer_insights_tenant_customer', 'tenant_id', 'customer_id'),
        Index('idx_customer_insights_type', 'tenant_id', 'insight_type'),
    )


class InventoryOptimization(Base):
    """Model for storing inventory optimization recommendations."""
    
    __tablename__ = "ai_inventory_optimization"
    
    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    tenant_id = Column(UUID(as_uuid=True), nullable=False, index=True)
    
    # Item information
    inventory_item_id = Column(UUID(as_uuid=True), nullable=False)
    item_name = Column(String(255), nullable=False)
    current_stock = Column(Float, nullable=False)
    
    # Optimization recommendations
    recommended_stock_level = Column(Float, nullable=False)
    reorder_point = Column(Float, nullable=False)
    optimal_order_quantity = Column(Float, nullable=False)
    
    # Predictions
    predicted_consumption_rate = Column(Float, nullable=False)
    stockout_probability = Column(Float, nullable=True)
    carrying_cost_impact = Column(Float, nullable=True)
    
    # Analysis metadata
    analysis_date = Column(DateTime, default=datetime.utcnow, nullable=False)
    forecast_horizon_days = Column(Integer, nullable=False)
    
    # Model information
    model_version = Column(String(50), nullable=False)
    confidence_score = Column(Float, nullable=True)
    
    # Metadata
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)
    is_active = Column(Boolean, default=True, nullable=False)
    
    __table_args__ = (
        Index('idx_inventory_opt_tenant_item', 'tenant_id', 'inventory_item_id'),
        Index('idx_inventory_opt_date', 'tenant_id', 'analysis_date'),
    )


class AnomalyDetection(Base):
    """Model for storing detected anomalies."""
    
    __tablename__ = "ai_anomaly_detection"
    
    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    tenant_id = Column(UUID(as_uuid=True), nullable=False, index=True)
    
    # Anomaly metadata
    anomaly_type = Column(String(50), nullable=False)  # 'sales', 'inventory', 'customer'
    entity_type = Column(String(50), nullable=True)  # 'product', 'customer', 'order'
    entity_id = Column(UUID(as_uuid=True), nullable=True)
    
    # Anomaly details
    detected_at = Column(DateTime, default=datetime.utcnow, nullable=False)
    anomaly_score = Column(Float, nullable=False)
    severity = Column(String(20), nullable=False)  # 'low', 'medium', 'high', 'critical'
    
    # Anomaly data
    expected_value = Column(Float, nullable=True)
    actual_value = Column(Float, nullable=True)
    deviation_percentage = Column(Float, nullable=True)
    
    # Context and recommendations
    description = Column(Text, nullable=False)
    potential_causes = Column(JSON, nullable=True)
    recommended_actions = Column(JSON, nullable=True)
    
    # Status tracking
    status = Column(String(20), default='open', nullable=False)  # 'open', 'investigating', 'resolved', 'false_positive'
    resolved_at = Column(DateTime, nullable=True)
    resolution_notes = Column(Text, nullable=True)
    
    # Metadata
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)
    
    __table_args__ = (
        Index('idx_anomaly_tenant_type', 'tenant_id', 'anomaly_type'),
        Index('idx_anomaly_severity', 'tenant_id', 'severity', 'status'),
        Index('idx_anomaly_detected_at', 'tenant_id', 'detected_at'),
    )


class ProductionSchedule(Base):
    """Model for storing optimized production schedules."""
    
    __tablename__ = "ai_production_schedules"
    
    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    tenant_id = Column(UUID(as_uuid=True), nullable=False, index=True)
    
    # Schedule metadata
    schedule_date = Column(DateTime, nullable=False)
    optimization_objective = Column(String(50), nullable=False)
    
    # Schedule results
    total_production_time = Column(Float, nullable=False)
    equipment_utilization = Column(JSON, nullable=False)
    staff_utilization = Column(Float, nullable=False)
    estimated_completion = Column(DateTime, nullable=False)
    optimization_score = Column(Float, nullable=False)
    
    # Schedule data
    scheduled_tasks = Column(JSON, nullable=False)
    conflicts = Column(JSON, nullable=True)
    
    # Metadata
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)
    is_active = Column(Boolean, default=True, nullable=False)
    
    __table_args__ = (
        Index('idx_production_schedule_tenant_date', 'tenant_id', 'schedule_date'),
        Index('idx_production_schedule_active', 'tenant_id', 'is_active'),
    )


class SeasonalPattern(Base):
    """Model for storing detected seasonal patterns."""
    
    __tablename__ = "ai_seasonal_patterns"
    
    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    tenant_id = Column(UUID(as_uuid=True), nullable=False, index=True)
    
    # Pattern metadata
    pattern_type = Column(String(50), nullable=False)  # 'weekly', 'monthly', 'yearly'
    data_type = Column(String(50), nullable=False)  # 'sales', 'orders', 'inventory'
    analysis_period_start = Column(DateTime, nullable=False)
    analysis_period_end = Column(DateTime, nullable=False)
    
    # Pattern data
    pattern_data = Column(JSON, nullable=False)
    confidence_score = Column(Float, nullable=False)
    trend_direction = Column(String(20), nullable=False)  # 'increasing', 'decreasing', 'stable'
    
    # Pattern insights
    peak_periods = Column(JSON, nullable=True)
    recommendations = Column(JSON, nullable=True)
    
    # Metadata
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)
    is_active = Column(Boolean, default=True, nullable=False)
    
    __table_args__ = (
        Index('idx_seasonal_pattern_tenant_type', 'tenant_id', 'pattern_type', 'data_type'),
        Index('idx_seasonal_pattern_period', 'tenant_id', 'analysis_period_start', 'analysis_period_end'),
    )


class CashFlowPrediction(Base):
    """Model for storing cash flow predictions."""
    
    __tablename__ = "ai_cashflow_predictions"
    
    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    tenant_id = Column(UUID(as_uuid=True), nullable=False, index=True)
    
    # Prediction metadata
    prediction_date = Column(DateTime, nullable=False)
    prediction_horizon_days = Column(Integer, nullable=False)
    
    # Prediction results
    predicted_inflow = Column(Float, nullable=False)
    predicted_outflow = Column(Float, nullable=False)
    net_cash_flow = Column(Float, nullable=False)
    confidence_interval_lower = Column(Float, nullable=False)
    confidence_interval_upper = Column(Float, nullable=False)
    
    # Analysis data
    key_drivers = Column(JSON, nullable=True)
    risk_factors = Column(JSON, nullable=True)
    recommendations = Column(JSON, nullable=True)
    
    # Model information
    model_version = Column(String(50), nullable=False)
    prediction_accuracy = Column(Float, nullable=True)
    
    # Metadata
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)
    is_active = Column(Boolean, default=True, nullable=False)
    
    __table_args__ = (
        Index('idx_cashflow_prediction_tenant_date', 'tenant_id', 'prediction_date'),
        Index('idx_cashflow_prediction_active', 'tenant_id', 'is_active'),
    )