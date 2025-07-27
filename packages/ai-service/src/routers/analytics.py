"""
Analytics API endpoints.
"""

from fastapi import APIRouter, Depends, HTTPException, Query
from datetime import datetime, timedelta
from typing import List, Optional
import structlog

from ..middleware.auth import TenantContext, verify_tenant_access
from ..services.data_pipeline import DataPipelineService
from ..schemas.analytics import (
    SalesAnalysisRequest,
    SalesAnalysisResponse,
    AnalyticsPeriod
)

logger = structlog.get_logger()
router = APIRouter()


@router.post("/sales-trends", response_model=SalesAnalysisResponse)
async def analyze_sales_trends(
    request: SalesAnalysisRequest,
    context: TenantContext = Depends(verify_tenant_access)
):
    """Analyze sales trends for the specified period."""
    try:
        data_pipeline = DataPipelineService()
        
        # Parse dates
        start_date = datetime.fromisoformat(request.start_date.replace('Z', '+00:00'))
        end_date = datetime.fromisoformat(request.end_date.replace('Z', '+00:00'))
        
        # Validate date range
        if start_date >= end_date:
            raise HTTPException(status_code=400, detail="Start date must be before end date")
        
        if (end_date - start_date).days > 365:
            raise HTTPException(status_code=400, detail="Date range cannot exceed 365 days")
        
        # Run analysis
        result = await data_pipeline.run_sales_analysis(
            tenant_id=context.tenant_id,
            start_date=start_date,
            end_date=end_date,
            analysis_type=request.analysis_type
        )
        
        return SalesAnalysisResponse(**result)
        
    except Exception as e:
        logger.error("Sales trend analysis failed", tenant_id=context.tenant_id, error=str(e))
        raise HTTPException(status_code=500, detail="Analysis failed")


@router.get("/sales-trends/recent", response_model=List[SalesAnalysisResponse])
async def get_recent_sales_analyses(
    limit: int = Query(10, ge=1, le=50),
    analysis_type: Optional[str] = Query(None),
    context: TenantContext = Depends(verify_tenant_access)
):
    """Get recent sales trend analyses."""
    # This would fetch from the database
    # For now, return empty list as placeholder
    return []


@router.get("/dashboard/summary")
async def get_dashboard_summary(
    period: AnalyticsPeriod = Query(AnalyticsPeriod.LAST_30_DAYS),
    context: TenantContext = Depends(verify_tenant_access)
):
    """Get analytics dashboard summary."""
    try:
        # Calculate date range based on period
        end_date = datetime.utcnow()
        
        if period == AnalyticsPeriod.LAST_7_DAYS:
            start_date = end_date - timedelta(days=7)
        elif period == AnalyticsPeriod.LAST_30_DAYS:
            start_date = end_date - timedelta(days=30)
        elif period == AnalyticsPeriod.LAST_90_DAYS:
            start_date = end_date - timedelta(days=90)
        else:
            start_date = end_date - timedelta(days=30)
        
        data_pipeline = DataPipelineService()
        
        # Run quick analysis
        result = await data_pipeline.run_sales_analysis(
            tenant_id=context.tenant_id,
            start_date=start_date,
            end_date=end_date,
            analysis_type="dashboard"
        )
        
        # Return summary format
        return {
            "period": {
                "start": start_date.isoformat(),
                "end": end_date.isoformat(),
                "days": (end_date - start_date).days
            },
            "metrics": result["metrics"],
            "top_insights": result["insights"][:3],
            "priority_recommendations": [
                rec for rec in result["recommendations"] 
                if rec.get("priority") in ["high", "critical"]
            ][:3]
        }
        
    except Exception as e:
        logger.error("Dashboard summary failed", tenant_id=context.tenant_id, error=str(e))
        raise HTTPException(status_code=500, detail="Failed to generate dashboard summary")


@router.get("/health")
async def analytics_health_check():
    """Health check for analytics service."""
    return {
        "status": "healthy",
        "service": "analytics",
        "timestamp": datetime.utcnow().isoformat()
    }