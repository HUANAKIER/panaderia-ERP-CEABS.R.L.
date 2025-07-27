"""
Pydantic schemas for analytics API.
"""

from pydantic import BaseModel, Field
from datetime import datetime
from typing import List, Dict, Any, Optional
from enum import Enum


class AnalyticsPeriod(str, Enum):
    """Predefined analytics periods."""
    LAST_7_DAYS = "last_7_days"
    LAST_30_DAYS = "last_30_days"
    LAST_90_DAYS = "last_90_days"
    CUSTOM = "custom"


class AnalysisType(str, Enum):
    """Types of sales analysis."""
    DAILY = "daily"
    WEEKLY = "weekly"
    MONTHLY = "monthly"
    DASHBOARD = "dashboard"


class SalesAnalysisRequest(BaseModel):
    """Request model for sales trend analysis."""
    start_date: str = Field(..., description="Start date in ISO format")
    end_date: str = Field(..., description="End date in ISO format")
    analysis_type: AnalysisType = Field(default=AnalysisType.WEEKLY, description="Type of analysis")
    
    class Config:
        json_schema_extra = {
            "example": {
                "start_date": "2024-01-01T00:00:00Z",
                "end_date": "2024-01-31T23:59:59Z",
                "analysis_type": "weekly"
            }
        }


class TrendDataPoint(BaseModel):
    """Individual trend data point."""
    date: str
    revenue: float
    orders: int


class PeakPeriod(BaseModel):
    """Peak period information."""
    hour: int
    revenue: float


class PeakPeriodGroup(BaseModel):
    """Group of peak periods."""
    type: str
    periods: List[PeakPeriod]


class DayOfWeekPattern(BaseModel):
    """Day of week sales pattern."""
    day: str
    day_number: int
    revenue: float


class MonthlyPattern(BaseModel):
    """Monthly sales pattern."""
    month: int
    revenue: float


class SeasonalPatterns(BaseModel):
    """Seasonal sales patterns."""
    day_of_week: List[DayOfWeekPattern]
    monthly: Optional[List[MonthlyPattern]] = None


class BusinessInsight(BaseModel):
    """Business insight from analysis."""
    type: str
    title: str
    description: str
    impact: str  # positive, negative, neutral, informational


class BusinessRecommendation(BaseModel):
    """Business recommendation."""
    type: str
    priority: str  # low, medium, high, critical
    title: str
    description: str
    expected_impact: str


class SalesMetrics(BaseModel):
    """Sales metrics summary."""
    total_revenue: float
    total_orders: int
    average_order_value: float


class AnalysisPeriod(BaseModel):
    """Analysis period information."""
    start: str
    end: str


class SalesAnalysisResponse(BaseModel):
    """Response model for sales trend analysis."""
    analysis_id: str
    analysis_type: str
    period: AnalysisPeriod
    metrics: SalesMetrics
    trends: List[TrendDataPoint]
    peak_periods: List[PeakPeriodGroup]
    seasonal_patterns: SeasonalPatterns
    insights: List[BusinessInsight]
    recommendations: List[BusinessRecommendation]
    confidence_score: float
    
    class Config:
        json_schema_extra = {
            "example": {
                "analysis_id": "550e8400-e29b-41d4-a716-446655440000",
                "analysis_type": "weekly",
                "period": {
                    "start": "2024-01-01T00:00:00Z",
                    "end": "2024-01-07T23:59:59Z"
                },
                "metrics": {
                    "total_revenue": 2450.75,
                    "total_orders": 87,
                    "average_order_value": 28.17
                },
                "trends": [
                    {
                        "date": "2024-01-01",
                        "revenue": 350.25,
                        "orders": 12
                    }
                ],
                "peak_periods": [
                    {
                        "type": "hourly",
                        "periods": [
                            {
                                "hour": 8,
                                "revenue": 245.50
                            }
                        ]
                    }
                ],
                "seasonal_patterns": {
                    "day_of_week": [
                        {
                            "day": "Monday",
                            "day_number": 1,
                            "revenue": 320.75
                        }
                    ]
                },
                "insights": [
                    {
                        "type": "revenue",
                        "title": "Strong Performance",
                        "description": "Revenue exceeded target by 15%",
                        "impact": "positive"
                    }
                ],
                "recommendations": [
                    {
                        "type": "inventory",
                        "priority": "medium",
                        "title": "Stock Management",
                        "description": "Consider increasing popular item inventory",
                        "expected_impact": "5-10% revenue increase"
                    }
                ],
                "confidence_score": 0.85
            }
        }


class DashboardSummaryResponse(BaseModel):
    """Dashboard summary response."""
    period: Dict[str, Any]
    metrics: SalesMetrics
    top_insights: List[BusinessInsight]
    priority_recommendations: List[BusinessRecommendation]


class CustomerSegment(BaseModel):
    """Customer segment information."""
    segment: str
    count: int
    avg_order_value: float
    characteristics: List[str]


class BehaviorPatterns(BaseModel):
    """Customer behavior patterns."""
    peak_customer_hours: List[int]
    popular_combinations: List[Dict[str, Any]]


class ChurnRisk(BaseModel):
    """Customer churn risk analysis."""
    high_risk_customers: int
    medium_risk_customers: int
    retention_rate: float


class CustomerInsightsData(BaseModel):
    """Customer insights data."""
    customer_segments: List[CustomerSegment]
    behavior_patterns: BehaviorPatterns
    churn_risk: ChurnRisk


class CustomerInsightsResponse(BaseModel):
    """Customer insights response."""
    insights: CustomerInsightsData
    generated_at: str
    tenant_id: str


class AnomalyAlert(BaseModel):
    """Anomaly alert information."""
    id: str
    type: str
    severity: str
    title: str
    description: str
    detected_at: str
    confidence: float
    potential_causes: List[str]
    recommended_actions: List[str]


class AnomalyResponse(BaseModel):
    """Anomaly detection response."""
    anomalies: List[AnomalyAlert]
    total_count: int
    generated_at: str
    tenant_id: str


class DemandPrediction(BaseModel):
    """Demand prediction for a specific date."""
    date: str
    predicted_orders: int
    predicted_revenue: float
    confidence_interval: Dict[str, float]
    confidence_score: float


class DemandPredictionResponse(BaseModel):
    """Demand prediction response."""
    predictions: List[DemandPrediction]
    forecast_horizon_days: int
    model_version: str
    generated_at: str
    tenant_id: str


# Production Optimization Schemas

class ProductionTaskRequest(BaseModel):
    """Production task request model."""
    recipe_id: str
    recipe_name: str
    quantity: int
    prep_time_minutes: int
    bake_time_minutes: int
    required_equipment: List[str]
    required_staff: int
    priority: int
    due_date: datetime
    ingredient_requirements: Dict[str, float]


class ProductionCapacityRequest(BaseModel):
    """Production capacity request model."""
    max_daily_hours: float
    max_concurrent_batches: int
    equipment_constraints: Dict[str, int]
    staff_constraints: Dict[str, int]


class ProductionScheduleRequest(BaseModel):
    """Production schedule optimization request."""
    tasks: List[ProductionTaskRequest]
    capacity: ProductionCapacityRequest
    schedule_date: datetime
    objective: str = Field(default="minimize_cost", description="Optimization objective")
    
    class Config:
        json_schema_extra = {
            "example": {
                "tasks": [
                    {
                        "recipe_id": "550e8400-e29b-41d4-a716-446655440000",
                        "recipe_name": "Chocolate Croissant",
                        "quantity": 24,
                        "prep_time_minutes": 120,
                        "bake_time_minutes": 25,
                        "required_equipment": ["oven_1", "mixer_1"],
                        "required_staff": 2,
                        "priority": 1,
                        "due_date": "2024-01-15T10:00:00Z",
                        "ingredient_requirements": {
                            "flour": 2.5,
                            "butter": 1.2,
                            "chocolate": 0.8
                        }
                    }
                ],
                "capacity": {
                    "max_daily_hours": 12.0,
                    "max_concurrent_batches": 3,
                    "equipment_constraints": {
                        "oven_1": 1,
                        "oven_2": 1,
                        "mixer_1": 1
                    },
                    "staff_constraints": {
                        "bakers": 4,
                        "assistants": 2
                    }
                },
                "schedule_date": "2024-01-15T06:00:00Z",
                "objective": "minimize_cost"
            }
        }


class ProductionScheduleResponse(BaseModel):
    """Production schedule optimization response."""
    schedule_date: datetime
    tasks: List[Dict[str, Any]]
    total_production_time: float
    equipment_utilization: Dict[str, float]
    staff_utilization: float
    estimated_completion: datetime
    optimization_score: float
    conflicts: List[str]


class SeasonalPatternResponse(BaseModel):
    """Seasonal pattern detection response."""
    pattern_type: str
    pattern_data: Dict[str, float]
    confidence_score: float
    trend_direction: str
    peak_periods: List[Dict[str, Any]]
    recommendations: List[str]


class AnomalyDetectionResponse(BaseModel):
    """Anomaly detection response."""
    anomaly_type: str
    entity_type: str
    detected_at: datetime
    anomaly_score: float
    severity: str
    expected_value: Optional[float] = None
    actual_value: Optional[float] = None
    deviation_percentage: Optional[float] = None
    description: str
    potential_causes: List[str]
    recommended_actions: List[str]


class CashFlowPredictionResponse(BaseModel):
    """Cash flow prediction response."""
    prediction_date: datetime
    predicted_inflow: float
    predicted_outflow: float
    net_cash_flow: float
    confidence_interval_lower: float
    confidence_interval_upper: float
    key_drivers: List[Dict[str, Any]]
    risk_factors: List[str]
    recommendations: List[str]