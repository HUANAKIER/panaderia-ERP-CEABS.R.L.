"""
Pytest configuration and fixtures for AI service tests.
"""

import pytest
import asyncio
from datetime import datetime, timedelta
from typing import AsyncGenerator
import pandas as pd
from sqlalchemy.ext.asyncio import AsyncSession, create_async_engine, async_sessionmaker
from sqlalchemy import text
import uuid

from src.database import Base, get_db_session
from src.config import get_settings


@pytest.fixture(scope="session")
def event_loop():
    """Create an instance of the default event loop for the test session."""
    loop = asyncio.get_event_loop_policy().new_event_loop()
    yield loop
    loop.close()


@pytest.fixture(scope="session")
async def test_engine():
    """Create test database engine."""
    settings = get_settings()
    # Use test database URL or in-memory SQLite for tests
    test_db_url = settings.database_url.replace("/bakery_crm", "/bakery_crm_test")
    
    engine = create_async_engine(
        test_db_url,
        echo=False,
        pool_size=5,
        max_overflow=10,
    )
    
    # Create tables
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    
    yield engine
    
    # Cleanup
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.drop_all)
    
    await engine.dispose()


@pytest.fixture
async def db_session(test_engine) -> AsyncGenerator[AsyncSession, None]:
    """Create test database session."""
    async_session_maker = async_sessionmaker(
        test_engine,
        class_=AsyncSession,
        expire_on_commit=False
    )
    
    async with async_session_maker() as session:
        try:
            yield session
        finally:
            await session.rollback()
            await session.close()


@pytest.fixture
def sample_tenant_id():
    """Sample tenant ID for testing."""
    return str(uuid.uuid4())


@pytest.fixture
def sample_customer_id():
    """Sample customer ID for testing."""
    return str(uuid.uuid4())


@pytest.fixture
def sample_sales_data():
    """Sample sales data for testing."""
    base_date = datetime.utcnow() - timedelta(days=30)
    
    data = []
    for i in range(30):
        date = base_date + timedelta(days=i)
        # Create 2-5 orders per day
        for j in range(2 + (i % 4)):
            data.append({
                'order_id': str(uuid.uuid4()),
                'created_at': date + timedelta(hours=8 + (j * 2)),
                'total_amount': 25.0 + (i % 10) * 5 + (j * 3),
                'status': 'completed',
                'customer_id': str(uuid.uuid4()),
                'quantity': 1 + (j % 3),
                'unit_price': 15.0 + (i % 5) * 2,
                'product_name': f'Product_{j % 3}',
                'customer_name': f'Customer_{i % 10}',
                'hour_of_day': 8 + (j * 2),
                'day_of_week': date.weekday(),
                'month': date.month
            })
    
    return pd.DataFrame(data)


@pytest.fixture
def sample_inventory_data():
    """Sample inventory data for testing."""
    return pd.DataFrame([
        {
            'id': str(uuid.uuid4()),
            'name': 'Flour',
            'category': 'Ingredients',
            'current_stock': 50.0,
            'minimum_threshold': 10.0,
            'unit': 'kg',
            'unit_cost': 2.50,
            'last_updated': datetime.utcnow()
        },
        {
            'id': str(uuid.uuid4()),
            'name': 'Sugar',
            'category': 'Ingredients',
            'current_stock': 25.0,
            'minimum_threshold': 5.0,
            'unit': 'kg',
            'unit_cost': 1.80,
            'last_updated': datetime.utcnow()
        },
        {
            'id': str(uuid.uuid4()),
            'name': 'Butter',
            'category': 'Ingredients',
            'current_stock': 8.0,
            'minimum_threshold': 15.0,  # Below threshold
            'unit': 'kg',
            'unit_cost': 5.20,
            'last_updated': datetime.utcnow()
        }
    ])


@pytest.fixture
def sample_customer_data():
    """Sample customer data for testing."""
    return pd.DataFrame([
        {
            'customer_id': str(uuid.uuid4()),
            'customer_name': 'John Doe',
            'customer_email': 'john@example.com',
            'customer_since': datetime.utcnow() - timedelta(days=365),
            'total_orders': 25,
            'total_spent': 750.0,
            'avg_order_value': 30.0,
            'last_order_date': datetime.utcnow() - timedelta(days=5),
            'first_order_date': datetime.utcnow() - timedelta(days=365)
        },
        {
            'customer_id': str(uuid.uuid4()),
            'customer_name': 'Jane Smith',
            'customer_email': 'jane@example.com',
            'customer_since': datetime.utcnow() - timedelta(days=180),
            'total_orders': 8,
            'total_spent': 240.0,
            'avg_order_value': 30.0,
            'last_order_date': datetime.utcnow() - timedelta(days=45),  # Potential churn
            'first_order_date': datetime.utcnow() - timedelta(days=180)
        }
    ])


@pytest.fixture
async def setup_test_data(db_session: AsyncSession, sample_tenant_id: str):
    """Set up test data in database."""
    # Create test tenant data
    await db_session.execute(
        text("""
            INSERT INTO tenants (id, name, created_at) 
            VALUES (:tenant_id, 'Test Bakery', :created_at)
            ON CONFLICT (id) DO NOTHING
        """),
        {
            "tenant_id": sample_tenant_id,
            "created_at": datetime.utcnow()
        }
    )
    
    # Create test customer
    customer_id = str(uuid.uuid4())
    await db_session.execute(
        text("""
            INSERT INTO customers (id, tenant_id, personal_info, created_at)
            VALUES (:customer_id, :tenant_id, :personal_info, :created_at)
            ON CONFLICT (id) DO NOTHING
        """),
        {
            "customer_id": customer_id,
            "tenant_id": sample_tenant_id,
            "personal_info": '{"name": "Test Customer", "email": "test@example.com"}',
            "created_at": datetime.utcnow()
        }
    )
    
    # Create test orders
    for i in range(5):
        order_id = str(uuid.uuid4())
        order_date = datetime.utcnow() - timedelta(days=i)
        
        await db_session.execute(
            text("""
                INSERT INTO orders (id, tenant_id, customer_id, status, total_amount, created_at)
                VALUES (:order_id, :tenant_id, :customer_id, 'completed', :total_amount, :created_at)
                ON CONFLICT (id) DO NOTHING
            """),
            {
                "order_id": order_id,
                "tenant_id": sample_tenant_id,
                "customer_id": customer_id,
                "total_amount": 25.0 + (i * 5),
                "created_at": order_date
            }
        )
    
    await db_session.commit()
    
    return {
        "tenant_id": sample_tenant_id,
        "customer_id": customer_id
    }