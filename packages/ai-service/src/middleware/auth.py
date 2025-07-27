"""
Authentication middleware for AI service.
"""

from fastapi import HTTPException, status, Depends
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
import jwt
import structlog
from typing import Optional

from ..config import get_settings

logger = structlog.get_logger()
security = HTTPBearer()


class TenantContext:
    """Tenant context for request processing."""
    
    def __init__(self, tenant_id: str, user_id: str, user_role: str):
        self.tenant_id = tenant_id
        self.user_id = user_id
        self.user_role = user_role


async def verify_token(credentials: HTTPAuthorizationCredentials = Depends(security)) -> dict:
    """Verify JWT token and extract claims."""
    settings = get_settings()
    
    try:
        payload = jwt.decode(
            credentials.credentials,
            settings.jwt_secret_key,
            algorithms=[settings.jwt_algorithm]
        )
        
        if not payload.get("tenant_id") or not payload.get("user_id"):
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid token: missing required claims"
            )
        
        return payload
    
    except jwt.ExpiredSignatureError:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Token has expired"
        )
    except jwt.InvalidTokenError:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid token"
        )


async def verify_tenant_access(token_payload: dict = Depends(verify_token)) -> TenantContext:
    """Verify tenant access and create context."""
    return TenantContext(
        tenant_id=token_payload["tenant_id"],
        user_id=token_payload["user_id"],
        user_role=token_payload.get("role", "employee")
    )


def require_role(required_role: str):
    """Decorator to require specific user role."""
    def role_checker(context: TenantContext = Depends(verify_tenant_access)) -> TenantContext:
        role_hierarchy = {"employee": 1, "manager": 2, "owner": 3}
        
        user_level = role_hierarchy.get(context.user_role, 0)
        required_level = role_hierarchy.get(required_role, 999)
        
        if user_level < required_level:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"Insufficient permissions. Required role: {required_role}"
            )
        
        return context
    
    return role_checker