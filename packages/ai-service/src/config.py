"""
Configuration settings for AI analytics service.
"""

from pydantic_settings import BaseSettings
from typing import List
from functools import lru_cache


class Settings(BaseSettings):
    """Application settings."""
    
    # Database settings
    database_url: str = "postgresql+asyncpg://postgres:password@localhost:5432/bakery_crm"
    
    # API settings
    debug: bool = False
    allowed_origins: List[str] = ["http://localhost:3000", "http://localhost:8000"]
    
    # Authentication
    jwt_secret_key: str = "your-secret-key-here"
    jwt_algorithm: str = "HS256"
    
    # External services
    backend_service_url: str = "http://localhost:8000"
    
    # AI/ML settings
    model_cache_ttl: int = 3600  # 1 hour
    prediction_batch_size: int = 1000
    
    # Data pipeline settings
    data_sync_interval: int = 300  # 5 minutes
    max_historical_days: int = 365  # 1 year
    
    class Config:
        env_file = ".env"
        env_prefix = "AI_SERVICE_"


@lru_cache()
def get_settings() -> Settings:
    """Get cached settings instance."""
    return Settings()