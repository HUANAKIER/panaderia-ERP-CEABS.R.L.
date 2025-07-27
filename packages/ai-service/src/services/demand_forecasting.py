"""
Demand forecasting service using machine learning models.
"""

import asyncio
from datetime import datetime, timedelta
from typing import List, Dict, Any, Optional, Tuple
import pandas as pd
import numpy as np
from sklearn.ensemble import RandomForestRegressor
from sklearn.linear_model import LinearRegression
from sklearn.preprocessing import StandardScaler
from sklearn.metrics import mean_absolute_error, mean_squared_error
from sqlalchemy.ext.asyncio import AsyncSession
import structlog

from ..database import get_db_session
from ..models.analytics import DemandForecast, SalesAnalysis
from .data_pipeline import DataPipelineService

logger = structlog.get_logger()


class DemandForecastingService:
    """Service for demand prediction and forecasting."""
    
    def __init__(self):
        self.data_pipeline = DataPipelineService()
        self.model_version = "v1.0.0"
        self.scaler = StandardScaler()
        
    def _prepare_features(self, sales_df: pd.DataFrame) -> pd.DataFrame:
        """Prepare features for demand forecasting model."""
        if sales_df.empty:
            return pd.DataFrame()
        
        # Ensure datetime column
        sales_df['created_at'] = pd.to_datetime(sales_df['created_at'])
        
        # Create time-based features
        features_df = sales_df.copy()
        features_df['year'] = features_df['created_at'].dt.year
        features_df['month'] = features_df['created_at'].dt.month
        features_df['day'] = features_df['created_at'].dt.day
        features_df['day_of_week'] = features_df['created_at'].dt.dayofweek
        features_df['hour'] = features_df['created_at'].dt.hour
        features_df['is_weekend'] = features_df['day_of_week'].isin([5, 6]).astype(int)
        
        # Seasonal features
        features_df['quarter'] = features_df['created_at'].dt.quarter
        features_df['week_of_year'] = features_df['created_at'].dt.isocalendar().week
        
        # Cyclical encoding for time features
        features_df['month_sin'] = np.sin(2 * np.pi * features_df['month'] / 12)
        features_df['month_cos'] = np.cos(2 * np.pi * features_df['month'] / 12)
        features_df['day_sin'] = np.sin(2 * np.pi * features_df['day'] / 31)
        features_df['day_cos'] = np.cos(2 * np.pi * features_df['day'] / 31)
        features_df['hour_sin'] = np.sin(2 * np.pi * features_df['hour'] / 24)
        features_df['hour_cos'] = np.cos(2 * np.pi * features_df['hour'] / 24)
        
        return features_df
    
    def _create_daily_aggregates(self, sales_df: pd.DataFrame) -> pd.DataFrame:
        """Create daily aggregated data for forecasting."""
        if sales_df.empty:
            return pd.DataFrame()
        
        # Group by date and aggregate
        daily_data = sales_df.groupby(sales_df['created_at'].dt.date).agg({
            'order_id': 'nunique',  # Number of unique orders
            'total_amount': 'sum',   # Total revenue
            'quantity': 'sum',       # Total items sold
            'customer_id': 'nunique' # Number of unique customers
        }).reset_index()
        
        daily_data.columns = ['date', 'orders', 'revenue', 'items_sold', 'unique_customers']
        daily_data['date'] = pd.to_datetime(daily_data['date'])
        daily_data['avg_order_value'] = daily_data['revenue'] / daily_data['orders'].replace(0, 1)
        
        # Add time features
        daily_data['year'] = daily_data['date'].dt.year
        daily_data['month'] = daily_data['date'].dt.month
        daily_data['day'] = daily_data['date'].dt.day
        daily_data['day_of_week'] = daily_data['date'].dt.dayofweek
        daily_data['is_weekend'] = daily_data['day_of_week'].isin([5, 6]).astype(int)
        daily_data['quarter'] = daily_data['date'].dt.quarter
        daily_data['week_of_year'] = daily_data['date'].dt.isocalendar().week
        
        # Cyclical encoding
        daily_data['month_sin'] = np.sin(2 * np.pi * daily_data['month'] / 12)
        daily_data['month_cos'] = np.cos(2 * np.pi * daily_data['month'] / 12)
        daily_data['day_of_week_sin'] = np.sin(2 * np.pi * daily_data['day_of_week'] / 7)
        daily_data['day_of_week_cos'] = np.cos(2 * np.pi * daily_data['day_of_week'] / 7)
        
        # Lag features (previous days' performance)
        for lag in [1, 7, 14]:
            daily_data[f'orders_lag_{lag}'] = daily_data['orders'].shift(lag)
            daily_data[f'revenue_lag_{lag}'] = daily_data['revenue'].shift(lag)
        
        # Rolling averages
        for window in [3, 7, 14]:
            daily_data[f'orders_ma_{window}'] = daily_data['orders'].rolling(window=window).mean()
            daily_data[f'revenue_ma_{window}'] = daily_data['revenue'].rolling(window=window).mean()
        
        # Fill NaN values
        daily_data = daily_data.fillna(method='bfill').fillna(0)
        
        return daily_data
    
    def _train_demand_model(self, daily_data: pd.DataFrame) -> Tuple[RandomForestRegressor, float]:
        """Train demand forecasting model."""
        if len(daily_data) < 14:  # Need at least 2 weeks of data
            raise ValueError("Insufficient data for training. Need at least 14 days of historical data.")
        
        # Feature columns (excluding target and date)
        feature_cols = [col for col in daily_data.columns 
                       if col not in ['date', 'orders', 'revenue', 'items_sold', 'unique_customers']]
        
        X = daily_data[feature_cols].values
        y = daily_data['orders'].values
        
        # Split data (use last 20% for validation)
        split_idx = int(len(X) * 0.8)
        X_train, X_val = X[:split_idx], X[split_idx:]
        y_train, y_val = y[:split_idx], y[split_idx:]
        
        # Scale features
        X_train_scaled = self.scaler.fit_transform(X_train)
        X_val_scaled = self.scaler.transform(X_val)
        
        # Train Random Forest model
        model = RandomForestRegressor(
            n_estimators=100,
            max_depth=10,
            min_samples_split=5,
            min_samples_leaf=2,
            random_state=42
        )
        
        model.fit(X_train_scaled, y_train)
        
        # Calculate accuracy on validation set
        y_pred = model.predict(X_val_scaled)
        mae = mean_absolute_error(y_val, y_pred)
        mse = mean_squared_error(y_val, y_pred)
        
        # Calculate accuracy as 1 - normalized MAE
        mean_actual = np.mean(y_val) if len(y_val) > 0 else 1
        accuracy = max(0, 1 - (mae / max(mean_actual, 1)))
        
        logger.info(
            "Demand model trained",
            mae=mae,
            mse=mse,
            accuracy=accuracy,
            training_samples=len(X_train),
            validation_samples=len(X_val)
        )
        
        return model, accuracy
    
    def _predict_future_demand(
        self,
        model: RandomForestRegressor,
        last_data_point: pd.Series,
        days_ahead: int
    ) -> List[Dict[str, Any]]:
        """Predict demand for future days."""
        predictions = []
        current_date = pd.to_datetime(last_data_point['date']) + timedelta(days=1)
        
        # Use last known values for lag features
        last_orders = last_data_point['orders']
        last_revenue = last_data_point['revenue']
        
        for i in range(days_ahead):
            prediction_date = current_date + timedelta(days=i)
            
            # Create features for prediction date
            features = {
                'year': prediction_date.year,
                'month': prediction_date.month,
                'day': prediction_date.day,
                'day_of_week': prediction_date.dayofweek,
                'is_weekend': int(prediction_date.dayofweek in [5, 6]),
                'quarter': prediction_date.quarter,
                'week_of_year': prediction_date.isocalendar().week,
                'month_sin': np.sin(2 * np.pi * prediction_date.month / 12),
                'month_cos': np.cos(2 * np.pi * prediction_date.month / 12),
                'day_of_week_sin': np.sin(2 * np.pi * prediction_date.dayofweek / 7),
                'day_of_week_cos': np.cos(2 * np.pi * prediction_date.dayofweek / 7),
                # Use last known values for lag features (simplified)
                'orders_lag_1': last_orders,
                'revenue_lag_1': last_revenue,
                'orders_lag_7': last_orders,
                'revenue_lag_7': last_revenue,
                'orders_lag_14': last_orders,
                'revenue_lag_14': last_revenue,
                'orders_ma_3': last_orders,
                'revenue_ma_3': last_revenue,
                'orders_ma_7': last_orders,
                'revenue_ma_7': last_revenue,
                'orders_ma_14': last_orders,
                'revenue_ma_14': last_revenue,
            }
            
            # Convert to array and scale
            feature_array = np.array([list(features.values())])
            feature_array_scaled = self.scaler.transform(feature_array)
            
            # Make prediction
            predicted_orders = model.predict(feature_array_scaled)[0]
            predicted_orders = max(0, predicted_orders)  # Ensure non-negative
            
            # Estimate revenue based on historical average order value
            avg_order_value = last_data_point.get('avg_order_value', 25.0)
            predicted_revenue = predicted_orders * avg_order_value
            
            # Calculate confidence interval (simplified)
            base_uncertainty = 0.2  # 20% base uncertainty
            time_decay = min(0.1 * i, 0.5)  # Increase uncertainty over time
            uncertainty = base_uncertainty + time_decay
            
            lower_bound = predicted_orders * (1 - uncertainty)
            upper_bound = predicted_orders * (1 + uncertainty)
            
            predictions.append({
                'date': prediction_date.date().isoformat(),
                'predicted_orders': int(round(predicted_orders)),
                'predicted_revenue': round(predicted_revenue, 2),
                'confidence_interval': {
                    'lower': round(lower_bound, 1),
                    'upper': round(upper_bound, 1)
                },
                'confidence_score': max(0.5, 0.9 - time_decay)
            })
        
        return predictions
    
    async def generate_demand_forecast(
        self,
        tenant_id: str,
        days_ahead: int = 7,
        session: AsyncSession = None
    ) -> Dict[str, Any]:
        """Generate demand forecast for specified period."""
        if session is None:
            async with get_db_session() as session:
                return await self.generate_demand_forecast(tenant_id, days_ahead, session)
        
        try:
            # Get historical data (last 90 days)
            end_date = datetime.utcnow()
            start_date = end_date - timedelta(days=90)
            
            sales_df = await self.data_pipeline.extract_sales_data(
                tenant_id, start_date, end_date, session
            )
            
            if sales_df.empty:
                logger.warning("No sales data available for demand forecasting", tenant_id=tenant_id)
                return self._generate_fallback_forecast(days_ahead)
            
            # Create daily aggregates
            daily_data = self._create_daily_aggregates(sales_df)
            
            if len(daily_data) < 14:
                logger.warning(
                    "Insufficient historical data for ML forecasting",
                    tenant_id=tenant_id,
                    days_available=len(daily_data)
                )
                return self._generate_simple_forecast(daily_data, days_ahead)
            
            # Train model
            model, accuracy = self._train_demand_model(daily_data)
            
            # Generate predictions
            last_data_point = daily_data.iloc[-1]
            predictions = self._predict_future_demand(model, last_data_point, days_ahead)
            
            # Store forecast results
            for prediction in predictions:
                forecast = DemandForecast(
                    tenant_id=tenant_id,
                    forecast_type='aggregate',
                    forecast_date=datetime.fromisoformat(prediction['date']),
                    forecast_horizon_days=days_ahead,
                    predicted_demand=prediction['predicted_orders'],
                    predicted_revenue=prediction['predicted_revenue'],
                    confidence_interval_lower=prediction['confidence_interval']['lower'],
                    confidence_interval_upper=prediction['confidence_interval']['upper'],
                    model_version=self.model_version,
                    model_accuracy=accuracy
                )
                session.add(forecast)
            
            await session.commit()
            
            logger.info(
                "Demand forecast generated successfully",
                tenant_id=tenant_id,
                days_ahead=days_ahead,
                model_accuracy=accuracy
            )
            
            return {
                'predictions': predictions,
                'forecast_horizon_days': days_ahead,
                'model_version': self.model_version,
                'model_accuracy': accuracy,
                'data_points_used': len(daily_data),
                'generated_at': datetime.utcnow().isoformat()
            }
            
        except Exception as e:
            logger.error("Demand forecasting failed", tenant_id=tenant_id, error=str(e))
            await session.rollback()
            raise
    
    def _generate_fallback_forecast(self, days_ahead: int) -> Dict[str, Any]:
        """Generate fallback forecast when no data is available."""
        predictions = []
        base_date = datetime.utcnow()
        
        for i in range(days_ahead):
            prediction_date = base_date + timedelta(days=i+1)
            # Use industry averages for new bakeries
            base_orders = 15 + (i % 3) * 3  # Simple pattern
            base_revenue = base_orders * 22.0  # $22 average order value
            
            predictions.append({
                'date': prediction_date.date().isoformat(),
                'predicted_orders': base_orders,
                'predicted_revenue': base_revenue,
                'confidence_interval': {
                    'lower': base_orders * 0.7,
                    'upper': base_orders * 1.3
                },
                'confidence_score': 0.5  # Low confidence for fallback
            })
        
        return {
            'predictions': predictions,
            'forecast_horizon_days': days_ahead,
            'model_version': 'fallback_v1.0.0',
            'model_accuracy': 0.5,
            'data_points_used': 0,
            'generated_at': datetime.utcnow().isoformat()
        }
    
    def _generate_simple_forecast(self, daily_data: pd.DataFrame, days_ahead: int) -> Dict[str, Any]:
        """Generate simple forecast based on historical averages."""
        predictions = []
        base_date = datetime.utcnow()
        
        # Calculate simple averages
        avg_orders = daily_data['orders'].mean()
        avg_revenue = daily_data['revenue'].mean()
        
        # Day of week patterns
        dow_patterns = daily_data.groupby('day_of_week')['orders'].mean().to_dict()
        
        for i in range(days_ahead):
            prediction_date = base_date + timedelta(days=i+1)
            dow = prediction_date.weekday()
            
            # Adjust based on day of week pattern
            dow_multiplier = dow_patterns.get(dow, 1.0) / avg_orders if avg_orders > 0 else 1.0
            predicted_orders = avg_orders * dow_multiplier
            predicted_revenue = avg_revenue * dow_multiplier
            
            predictions.append({
                'date': prediction_date.date().isoformat(),
                'predicted_orders': int(round(max(1, predicted_orders))),
                'predicted_revenue': round(max(10, predicted_revenue), 2),
                'confidence_interval': {
                    'lower': round(predicted_orders * 0.8, 1),
                    'upper': round(predicted_orders * 1.2, 1)
                },
                'confidence_score': 0.6
            })
        
        return {
            'predictions': predictions,
            'forecast_horizon_days': days_ahead,
            'model_version': 'simple_v1.0.0',
            'model_accuracy': 0.6,
            'data_points_used': len(daily_data),
            'generated_at': datetime.utcnow().isoformat()
        }
    
    async def get_product_demand_forecast(
        self,
        tenant_id: str,
        product_id: str,
        days_ahead: int = 7,
        session: AsyncSession = None
    ) -> Dict[str, Any]:
        """Generate demand forecast for specific product."""
        if session is None:
            async with get_db_session() as session:
                return await self.get_product_demand_forecast(tenant_id, product_id, days_ahead, session)
        
        try:
            # Get product-specific sales data
            end_date = datetime.utcnow()
            start_date = end_date - timedelta(days=60)
            
            sales_df = await self.data_pipeline.extract_sales_data(
                tenant_id, start_date, end_date, session
            )
            
            if sales_df.empty:
                return self._generate_fallback_product_forecast(product_id, days_ahead)
            
            # Filter for specific product (simplified - would need product linking)
            # For now, use overall patterns
            daily_data = self._create_daily_aggregates(sales_df)
            
            if len(daily_data) < 7:
                return self._generate_fallback_product_forecast(product_id, days_ahead)
            
            # Simple product demand estimation (would be more sophisticated in production)
            avg_daily_orders = daily_data['orders'].mean()
            estimated_product_share = 0.15  # Assume 15% of orders include this product
            
            predictions = []
            base_date = datetime.utcnow()
            
            for i in range(days_ahead):
                prediction_date = base_date + timedelta(days=i+1)
                predicted_demand = avg_daily_orders * estimated_product_share
                
                predictions.append({
                    'date': prediction_date.date().isoformat(),
                    'predicted_demand': round(max(1, predicted_demand), 1),
                    'confidence_score': 0.7
                })
            
            return {
                'product_id': product_id,
                'predictions': predictions,
                'forecast_horizon_days': days_ahead,
                'generated_at': datetime.utcnow().isoformat()
            }
            
        except Exception as e:
            logger.error("Product demand forecasting failed", tenant_id=tenant_id, error=str(e))
            raise
    
    def _generate_fallback_product_forecast(self, product_id: str, days_ahead: int) -> Dict[str, Any]:
        """Generate fallback product forecast."""
        predictions = []
        base_date = datetime.utcnow()
        base_demand = 3.0  # Base daily demand for a product
        
        for i in range(days_ahead):
            prediction_date = base_date + timedelta(days=i+1)
            # Add some variation
            demand_variation = 1 + (i % 3) * 0.2
            predicted_demand = base_demand * demand_variation
            
            predictions.append({
                'date': prediction_date.date().isoformat(),
                'predicted_demand': round(predicted_demand, 1),
                'confidence_score': 0.5
            })
        
        return {
            'product_id': product_id,
            'predictions': predictions,
            'forecast_horizon_days': days_ahead,
            'generated_at': datetime.utcnow().isoformat()
        }