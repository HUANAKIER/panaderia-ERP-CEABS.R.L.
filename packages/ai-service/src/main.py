"""
Main FastAPI application for AI analytics service.
"""

from fastapi import FastAPI, HTTPException, Depends
from fastapi.middleware.cors import CORSMiddleware
from contextlib import asynccontextmanager
import structlog
from typing import Dict, Any

from .config import get_settings
from .database import init_db, get_db_session
from .routers import analytics, insights, production
from .services.data_pipeline import DataPipelineService
from .middleware.auth import verify_tenant_access

logger = structlog.get_logger()


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Application lifespan manager."""
    # Startup
    logger.info("Starting AI Analytics Service")
    settings = get_settings()
    
    # Initialize database
    await init_db()
    
    # Initialize data pipeline service
    app.state.data_pipeline = DataPipelineService()
    
    logger.info("AI Analytics Service started successfully")
    
    yield
    
    # Shutdown
    logger.info("Shutting down AI Analytics Service")


def create_app() -> FastAPI:
    """Create and configure FastAPI application."""
    settings = get_settings()
    
    app = FastAPI(
        title="Bakery CRM AI Analytics Service",
        description="AI-powered analytics and insights for bakery businesses",
        version="1.0.0",
        lifespan=lifespan
    )
    
    # Add CORS middleware
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.allowed_origins,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )
    
    # Include routers
    app.include_router(
        analytics.router,
        prefix="/api/v1/analytics",
        tags=["analytics"],
        dependencies=[Depends(verify_tenant_access)]
    )
    
    app.include_router(
        insights.router,
        prefix="/api/v1/insights",
        tags=["insights"],
        dependencies=[Depends(verify_tenant_access)]
    )
    
    app.include_router(
        production.router,
        prefix="/api/v1/production",
        tags=["production"],
        dependencies=[Depends(verify_tenant_access)]
    )
    
    @app.get("/health")
    async def health_check() -> Dict[str, str]:
        """Health check endpoint."""
        return {"status": "healthy", "service": "ai-analytics"}
    
    return app


app = create_app()


if __name__ == "__main__":
    import uvicorn
    settings = get_settings()
    uvicorn.run(
        "main:app",
        host="0.0.0.0",
        port=8001,
        reload=settings.debug
    )