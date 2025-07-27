"""
Production optimization API endpoints.
"""

from fastapi import APIRouter, Depends, HTTPException, Query
from typing import List, Optional
from datetime import datetime, date
import structlog

from ..services.production_optimization import (
    ProductionOptimizationService,
    ProductionTask,
    ProductionCapacity,
    OptimizationObjective
)
from ..schemas.analytics import (
    ProductionScheduleRequest,
    ProductionScheduleResponse,
    SeasonalPatternResponse,
    AnomalyDetectionResponse,
    CashFlowPredictionResponse
)
from ..middleware.auth import get_current_tenant

logger = structlog.get_logger()
router = APIRouter()


@router.post("/schedule/optimize", response_model=ProductionScheduleResponse)
async def optimize_production_schedule(
    request: ProductionScheduleRequest,
    tenant_id: str = Depends(get_current_tenant)
):
    """
    Optimize production schedule using AI algorithms.
    """
    try:
        service = ProductionOptimizationService()
        
        # Convert request to service objects
        tasks = [
            ProductionTask(
                recipe_id=task.recipe_id,
                recipe_name=task.recipe_name,
                quantity=task.quantity,
                prep_time_minutes=task.prep_time_minutes,
                bake_time_minutes=task.bake_time_minutes,
                required_equipment=task.required_equipment,
                required_staff=task.required_staff,
                priority=task.priority,
                due_date=task.due_date,
                ingredient_requirements=task.ingredient_requirements
            )
            for task in request.tasks
        ]
        
        capacity = ProductionCapacity(
            max_daily_hours=request.capacity.max_daily_hours,
            max_concurrent_batches=request.capacity.max_concurrent_batches,
            equipment_constraints=request.capacity.equipment_constraints,
            staff_constraints=request.capacity.staff_constraints
        )
        
        objective = OptimizationObjective(request.objective)
        
        result = await service.optimize_production_schedule(
            tenant_id=tenant_id,
            tasks=tasks,
            capacity=capacity,
            schedule_date=request.schedule_date,
            objective=objective
        )
        
        return ProductionScheduleResponse(
            schedule_date=result.schedule_date,
            tasks=result.tasks,
            total_production_time=result.total_production_time,
            equipment_utilization=result.equipment_utilization,
            staff_utilization=result.staff_utilization,
            estimated_completion=result.estimated_completion,
            optimization_score=result.optimization_score,
            conflicts=result.conflicts
        )
        
    except Exception as e:
        logger.error("Error optimizing production schedule", error=str(e))
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/patterns/seasonal", response_model=List[SeasonalPatternResponse])
async def detect_seasonal_patterns(
    data_type: str = Query(..., description="Type of data to analyze (sales, orders, inventory)"),
    lookback_months: int = Query(12, description="Number of months to look back"),
    tenant_id: str = Depends(get_current_tenant)
):
    """
    Detect seasonal patterns in business data.
    """
    try:
        service = ProductionOptimizationService()
        
        patterns = await service.detect_seasonal_patterns(
            tenant_id=tenant_id,
            data_type=data_type,
            lookback_months=lookback_months
        )
        
        return [
            SeasonalPatternResponse(
                pattern_type=pattern.pattern_type,
                pattern_data=pattern.pattern_data,
                confidence_score=pattern.confidence_score,
                trend_direction=pattern.trend_direction,
                peak_periods=pattern.peak_periods,
                recommendations=pattern.recommendations
            )
            for pattern in patterns
        ]
        
    except Exception as e:
        logger.error("Error detecting seasonal patterns", error=str(e))
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/anomalies/detect", response_model=List[AnomalyDetectionResponse])
async def detect_anomalies(
    metric_type: str = Query(..., description="Type of metric to analyze (sales, inventory, customer_behavior)"),
    threshold_sensitivity: float = Query(2.0, description="Sensitivity threshold (standard deviations)"),
    tenant_id: str = Depends(get_current_tenant)
):
    """
    Detect anomalies in business metrics.
    """
    try:
        service = ProductionOptimizationService()
        
        anomalies = await service.detect_anomalies(
            tenant_id=tenant_id,
            metric_type=metric_type,
            threshold_sensitivity=threshold_sensitivity
        )
        
        return [
            AnomalyDetectionResponse(
                anomaly_type=anomaly['anomaly_type'],
                entity_type=anomaly['entity_type'],
                detected_at=anomaly['detected_at'],
                anomaly_score=anomaly['anomaly_score'],
                severity=anomaly['severity'],
                expected_value=anomaly.get('expected_value'),
                actual_value=anomaly.get('actual_value'),
                deviation_percentage=anomaly.get('deviation_percentage'),
                description=anomaly['description'],
                potential_causes=anomaly.get('potential_causes', []),
                recommended_actions=anomaly.get('recommended_actions', [])
            )
            for anomaly in anomalies
        ]
        
    except Exception as e:
        logger.error("Error detecting anomalies", error=str(e))
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/cashflow/predict", response_model=List[CashFlowPredictionResponse])
async def predict_cash_flow(
    prediction_horizon_days: int = Query(30, description="Number of days to predict"),
    tenant_id: str = Depends(get_current_tenant)
):
    """
    Predict cash flow using historical financial data.
    """
    try:
        service = ProductionOptimizationService()
        
        predictions = await service.predict_cash_flow(
            tenant_id=tenant_id,
            prediction_horizon_days=prediction_horizon_days
        )
        
        return [
            CashFlowPredictionResponse(
                prediction_date=prediction.prediction_date,
                predicted_inflow=prediction.predicted_inflow,
                predicted_outflow=prediction.predicted_outflow,
                net_cash_flow=prediction.net_cash_flow,
                confidence_interval_lower=prediction.confidence_interval[0],
                confidence_interval_upper=prediction.confidence_interval[1],
                key_drivers=prediction.key_drivers,
                risk_factors=prediction.risk_factors,
                recommendations=prediction.recommendations
            )
            for prediction in predictions
        ]
        
    except Exception as e:
        logger.error("Error predicting cash flow", error=str(e))
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/anomalies/history")
async def get_anomaly_history(
    days: int = Query(30, description="Number of days to look back"),
    severity: Optional[str] = Query(None, description="Filter by severity (low, medium, high, critical)"),
    status: Optional[str] = Query(None, description="Filter by status (open, investigating, resolved, false_positive)"),
    tenant_id: str = Depends(get_current_tenant)
):
    """
    Get historical anomaly detection results.
    """
    try:
        # This would query the AnomalyDetection model from the database
        # For now, return a mock response
        return {
            "message": "Anomaly history endpoint - implementation pending database integration",
            "tenant_id": tenant_id,
            "filters": {
                "days": days,
                "severity": severity,
                "status": status
            }
        }
        
    except Exception as e:
        logger.error("Error retrieving anomaly history", error=str(e))
        raise HTTPException(status_code=500, detail=str(e))


@router.put("/anomalies/{anomaly_id}/status")
async def update_anomaly_status(
    anomaly_id: str,
    status: str,
    resolution_notes: Optional[str] = None,
    tenant_id: str = Depends(get_current_tenant)
):
    """
    Update the status of a detected anomaly.
    """
    try:
        # This would update the AnomalyDetection record in the database
        # For now, return a mock response
        return {
            "message": "Anomaly status updated",
            "anomaly_id": anomaly_id,
            "new_status": status,
            "resolution_notes": resolution_notes,
            "updated_by": tenant_id
        }
        
    except Exception as e:
        logger.error("Error updating anomaly status", error=str(e))
        raise HTTPException(status_code=500, detail=str(e))