"""
Production optimization service using AI algorithms.
"""

import numpy as np
import pandas as pd
from datetime import datetime, timedelta
from typing import Dict, List, Optional, Tuple, Any
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, and_, func
import structlog
from dataclasses import dataclass
from enum import Enum

from ..models.analytics import AnomalyDetection
from ..database import get_db_session

logger = structlog.get_logger()


class OptimizationObjective(Enum):
    """Production optimization objectives."""
    MINIMIZE_COST = "minimize_cost"
    MAXIMIZE_THROUGHPUT = "maximize_throughput"
    MINIMIZE_WASTE = "minimize_waste"
    BALANCE_WORKLOAD = "balance_workload"


@dataclass
class ProductionCapacity:
    """Production capacity constraints."""
    max_daily_hours: float
    max_concurrent_batches: int
    equipment_constraints: Dict[str, int]
    staff_constraints: Dict[str, int]


@dataclass
class ProductionTask:
    """Individual production task."""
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


@dataclass
class OptimizedSchedule:
    """Optimized production schedule result."""
    schedule_date: datetime
    tasks: List[Dict[str, Any]]
    total_production_time: float
    equipment_utilization: Dict[str, float]
    staff_utilization: float
    estimated_completion: datetime
    optimization_score: float
    conflicts: List[str]


@dataclass
class SeasonalPattern:
    """Seasonal pattern detection result."""
    pattern_type: str  # 'weekly', 'monthly', 'yearly'
    pattern_data: Dict[str, float]
    confidence_score: float
    trend_direction: str  # 'increasing', 'decreasing', 'stable'
    peak_periods: List[Dict[str, Any]]
    recommendations: List[str]


@dataclass
class CashFlowPrediction:
    """Cash flow prediction result."""
    prediction_date: datetime
    predicted_inflow: float
    predicted_outflow: float
    net_cash_flow: float
    confidence_interval: Tuple[float, float]
    key_drivers: List[Dict[str, Any]]
    risk_factors: List[str]
    recommendations: List[str]


class ProductionOptimizationService:
    """Service for AI-powered production optimization."""
    
    def __init__(self):
        self.logger = logger.bind(service="production_optimization")
    
    async def optimize_production_schedule(
        self,
        tenant_id: str,
        tasks: List[ProductionTask],
        capacity: ProductionCapacity,
        schedule_date: datetime,
        objective: OptimizationObjective = OptimizationObjective.MINIMIZE_COST
    ) -> OptimizedSchedule:
        """
        Optimize production schedule using AI algorithms.
        
        Args:
            tenant_id: Tenant identifier
            tasks: List of production tasks to schedule
            capacity: Production capacity constraints
            schedule_date: Date to schedule for
            objective: Optimization objective
            
        Returns:
            OptimizedSchedule with optimized task scheduling
        """
        self.logger.info(
            "Optimizing production schedule",
            tenant_id=tenant_id,
            task_count=len(tasks),
            objective=objective.value
        )
        
        try:
            # Sort tasks by priority and due date
            sorted_tasks = sorted(
                tasks,
                key=lambda t: (t.priority, t.due_date, t.prep_time_minutes + t.bake_time_minutes)
            )
            
            # Initialize schedule
            schedule = []
            current_time = schedule_date.replace(hour=6, minute=0, second=0)  # Start at 6 AM
            equipment_usage = {eq: [] for eq in capacity.equipment_constraints.keys()}
            staff_usage = []
            conflicts = []
            
            # Schedule each task
            for task in sorted_tasks:
                scheduled_task = await self._schedule_task(
                    task, current_time, capacity, equipment_usage, staff_usage
                )
                
                if scheduled_task:
                    schedule.append(scheduled_task)
                    current_time = scheduled_task['end_time']
                else:
                    conflicts.append(f"Cannot schedule {task.recipe_name} - capacity constraints")
            
            # Calculate utilization metrics
            equipment_utilization = self._calculate_equipment_utilization(
                equipment_usage, capacity.equipment_constraints
            )
            staff_utilization = self._calculate_staff_utilization(
                staff_usage, capacity.staff_constraints
            )
            
            # Calculate optimization score
            optimization_score = self._calculate_optimization_score(
                schedule, conflicts, equipment_utilization, staff_utilization, objective
            )
            
            total_time = (current_time - schedule_date).total_seconds() / 3600  # Hours
            
            return OptimizedSchedule(
                schedule_date=schedule_date,
                tasks=schedule,
                total_production_time=total_time,
                equipment_utilization=equipment_utilization,
                staff_utilization=staff_utilization,
                estimated_completion=current_time,
                optimization_score=optimization_score,
                conflicts=conflicts
            )
            
        except Exception as e:
            self.logger.error("Error optimizing production schedule", error=str(e))
            raise
    
    async def detect_seasonal_patterns(
        self,
        tenant_id: str,
        data_type: str,  # 'sales', 'orders', 'inventory'
        lookback_months: int = 12
    ) -> List[SeasonalPattern]:
        """
        Detect seasonal patterns in business data.
        
        Args:
            tenant_id: Tenant identifier
            data_type: Type of data to analyze
            lookback_months: Number of months to look back
            
        Returns:
            List of detected seasonal patterns
        """
        self.logger.info(
            "Detecting seasonal patterns",
            tenant_id=tenant_id,
            data_type=data_type,
            lookback_months=lookback_months
        )
        
        try:
            # Get historical data (mock implementation)
            historical_data = await self._get_historical_data(tenant_id, data_type, lookback_months)
            
            patterns = []
            
            # Weekly pattern detection
            weekly_pattern = self._detect_weekly_pattern(historical_data)
            if weekly_pattern:
                patterns.append(weekly_pattern)
            
            # Monthly pattern detection
            monthly_pattern = self._detect_monthly_pattern(historical_data)
            if monthly_pattern:
                patterns.append(monthly_pattern)
            
            # Yearly pattern detection (if enough data)
            if lookback_months >= 12:
                yearly_pattern = self._detect_yearly_pattern(historical_data)
                if yearly_pattern:
                    patterns.append(yearly_pattern)
            
            return patterns
            
        except Exception as e:
            self.logger.error("Error detecting seasonal patterns", error=str(e))
            raise
    
    async def detect_anomalies(
        self,
        tenant_id: str,
        metric_type: str,  # 'sales', 'inventory', 'customer_behavior'
        threshold_sensitivity: float = 2.0
    ) -> List[Dict[str, Any]]:
        """
        Detect anomalies in business metrics.
        
        Args:
            tenant_id: Tenant identifier
            metric_type: Type of metric to analyze
            threshold_sensitivity: Sensitivity threshold (standard deviations)
            
        Returns:
            List of detected anomalies
        """
        self.logger.info(
            "Detecting anomalies",
            tenant_id=tenant_id,
            metric_type=metric_type,
            threshold_sensitivity=threshold_sensitivity
        )
        
        try:
            # Get recent data for anomaly detection
            recent_data = await self._get_recent_metric_data(tenant_id, metric_type)
            
            anomalies = []
            
            # Statistical anomaly detection using z-score
            if len(recent_data) >= 30:  # Need sufficient data points
                anomalies.extend(
                    await self._detect_statistical_anomalies(
                        tenant_id, recent_data, metric_type, threshold_sensitivity
                    )
                )
            
            # Pattern-based anomaly detection
            pattern_anomalies = await self._detect_pattern_anomalies(
                tenant_id, recent_data, metric_type
            )
            anomalies.extend(pattern_anomalies)
            
            # Store detected anomalies in database
            await self._store_anomalies(tenant_id, anomalies)
            
            return anomalies
            
        except Exception as e:
            self.logger.error("Error detecting anomalies", error=str(e))
            raise
    
    async def predict_cash_flow(
        self,
        tenant_id: str,
        prediction_horizon_days: int = 30
    ) -> List[CashFlowPrediction]:
        """
        Predict cash flow using historical financial data.
        
        Args:
            tenant_id: Tenant identifier
            prediction_horizon_days: Number of days to predict
            
        Returns:
            List of cash flow predictions
        """
        self.logger.info(
            "Predicting cash flow",
            tenant_id=tenant_id,
            horizon_days=prediction_horizon_days
        )
        
        try:
            # Get historical financial data
            financial_data = await self._get_financial_history(tenant_id)
            
            predictions = []
            base_date = datetime.utcnow().date()
            
            for day_offset in range(prediction_horizon_days):
                prediction_date = base_date + timedelta(days=day_offset)
                
                # Predict inflows (revenue)
                predicted_inflow = self._predict_daily_inflow(
                    financial_data, prediction_date
                )
                
                # Predict outflows (expenses)
                predicted_outflow = self._predict_daily_outflow(
                    financial_data, prediction_date
                )
                
                # Calculate net cash flow
                net_cash_flow = predicted_inflow - predicted_outflow
                
                # Calculate confidence interval
                confidence_interval = self._calculate_confidence_interval(
                    financial_data, prediction_date
                )
                
                # Identify key drivers
                key_drivers = self._identify_cash_flow_drivers(
                    financial_data, prediction_date
                )
                
                # Identify risk factors
                risk_factors = self._identify_risk_factors(
                    financial_data, prediction_date, net_cash_flow
                )
                
                # Generate recommendations
                recommendations = self._generate_cash_flow_recommendations(
                    net_cash_flow, risk_factors
                )
                
                prediction = CashFlowPrediction(
                    prediction_date=datetime.combine(prediction_date, datetime.min.time()),
                    predicted_inflow=predicted_inflow,
                    predicted_outflow=predicted_outflow,
                    net_cash_flow=net_cash_flow,
                    confidence_interval=confidence_interval,
                    key_drivers=key_drivers,
                    risk_factors=risk_factors,
                    recommendations=recommendations
                )
                
                predictions.append(prediction)
            
            return predictions
            
        except Exception as e:
            self.logger.error("Error predicting cash flow", error=str(e))
            raise
    
    # Private helper methods
    
    async def _schedule_task(
        self,
        task: ProductionTask,
        start_time: datetime,
        capacity: ProductionCapacity,
        equipment_usage: Dict[str, List],
        staff_usage: List
    ) -> Optional[Dict[str, Any]]:
        """Schedule a single production task."""
        # Check equipment availability
        for equipment in task.required_equipment:
            if not self._is_equipment_available(equipment, start_time, task.prep_time_minutes + task.bake_time_minutes, equipment_usage):
                return None
        
        # Check staff availability
        if not self._is_staff_available(start_time, task.prep_time_minutes + task.bake_time_minutes, task.required_staff, staff_usage):
            return None
        
        # Schedule the task
        end_time = start_time + timedelta(minutes=task.prep_time_minutes + task.bake_time_minutes)
        
        # Update equipment usage
        for equipment in task.required_equipment:
            equipment_usage[equipment].append({
                'start': start_time,
                'end': end_time,
                'task': task.recipe_name
            })
        
        # Update staff usage
        staff_usage.append({
            'start': start_time,
            'end': end_time,
            'staff_count': task.required_staff,
            'task': task.recipe_name
        })
        
        return {
            'recipe_id': task.recipe_id,
            'recipe_name': task.recipe_name,
            'quantity': task.quantity,
            'start_time': start_time,
            'end_time': end_time,
            'prep_time': task.prep_time_minutes,
            'bake_time': task.bake_time_minutes,
            'required_equipment': task.required_equipment,
            'required_staff': task.required_staff,
            'priority': task.priority
        }
    
    def _is_equipment_available(
        self,
        equipment: str,
        start_time: datetime,
        duration_minutes: int,
        equipment_usage: Dict[str, List]
    ) -> bool:
        """Check if equipment is available for the given time slot."""
        end_time = start_time + timedelta(minutes=duration_minutes)
        
        for usage in equipment_usage.get(equipment, []):
            if (start_time < usage['end'] and end_time > usage['start']):
                return False
        
        return True
    
    def _is_staff_available(
        self,
        start_time: datetime,
        duration_minutes: int,
        required_staff: int,
        staff_usage: List
    ) -> bool:
        """Check if sufficient staff is available for the given time slot."""
        end_time = start_time + timedelta(minutes=duration_minutes)
        
        concurrent_staff = 0
        for usage in staff_usage:
            if (start_time < usage['end'] and end_time > usage['start']):
                concurrent_staff += usage['staff_count']
        
        # Assuming maximum 10 staff members available (this should be configurable)
        return concurrent_staff + required_staff <= 10
    
    def _calculate_equipment_utilization(
        self,
        equipment_usage: Dict[str, List],
        equipment_constraints: Dict[str, int]
    ) -> Dict[str, float]:
        """Calculate equipment utilization percentages."""
        utilization = {}
        
        for equipment, usage_list in equipment_usage.items():
            total_usage_minutes = sum(
                (usage['end'] - usage['start']).total_seconds() / 60
                for usage in usage_list
            )
            
            # Assuming 12-hour work day (720 minutes)
            max_available_minutes = 720
            utilization[equipment] = min(total_usage_minutes / max_available_minutes, 1.0)
        
        return utilization
    
    def _calculate_staff_utilization(
        self,
        staff_usage: List,
        staff_constraints: Dict[str, int]
    ) -> float:
        """Calculate overall staff utilization percentage."""
        if not staff_usage:
            return 0.0
        
        total_staff_minutes = sum(
            (usage['end'] - usage['start']).total_seconds() / 60 * usage['staff_count']
            for usage in staff_usage
        )
        
        # Assuming 10 staff members working 12 hours (7200 staff-minutes available)
        max_staff_minutes = 10 * 720
        return min(total_staff_minutes / max_staff_minutes, 1.0)
    
    def _calculate_optimization_score(
        self,
        schedule: List[Dict[str, Any]],
        conflicts: List[str],
        equipment_utilization: Dict[str, float],
        staff_utilization: float,
        objective: OptimizationObjective
    ) -> float:
        """Calculate optimization score based on objective."""
        base_score = 100.0
        
        # Penalize conflicts
        conflict_penalty = len(conflicts) * 10
        
        # Calculate utilization score
        avg_equipment_utilization = np.mean(list(equipment_utilization.values())) if equipment_utilization else 0
        utilization_score = (avg_equipment_utilization + staff_utilization) / 2
        
        # Adjust score based on objective
        if objective == OptimizationObjective.MAXIMIZE_THROUGHPUT:
            score = base_score + (utilization_score * 50) - conflict_penalty
        elif objective == OptimizationObjective.MINIMIZE_COST:
            # Lower utilization might mean lower costs in some cases
            score = base_score + ((1 - utilization_score) * 30) - conflict_penalty
        else:
            score = base_score + (utilization_score * 40) - conflict_penalty
        
        return max(score, 0.0)
    
    async def _get_historical_data(
        self,
        tenant_id: str,
        data_type: str,
        lookback_months: int
    ) -> pd.DataFrame:
        """Get historical data for pattern analysis."""
        # Mock implementation - in real scenario, this would query actual data
        dates = pd.date_range(
            start=datetime.utcnow() - timedelta(days=lookback_months * 30),
            end=datetime.utcnow(),
            freq='D'
        )
        
        # Generate mock seasonal data
        np.random.seed(42)  # For reproducible results
        base_value = 1000
        seasonal_component = 200 * np.sin(2 * np.pi * np.arange(len(dates)) / 365.25)  # Yearly
        weekly_component = 100 * np.sin(2 * np.pi * np.arange(len(dates)) / 7)  # Weekly
        noise = np.random.normal(0, 50, len(dates))
        
        values = base_value + seasonal_component + weekly_component + noise
        
        return pd.DataFrame({
            'date': dates,
            'value': values,
            'day_of_week': dates.dayofweek,
            'month': dates.month
        })
    
    def _detect_weekly_pattern(self, data: pd.DataFrame) -> Optional[SeasonalPattern]:
        """Detect weekly seasonal patterns."""
        if len(data) < 14:  # Need at least 2 weeks of data
            return None
        
        # Group by day of week and calculate average
        weekly_avg = data.groupby('day_of_week')['value'].mean()
        
        # Calculate coefficient of variation to determine if pattern exists
        cv = weekly_avg.std() / weekly_avg.mean()
        
        if cv > 0.1:  # Significant weekly variation
            pattern_data = {
                str(day): float(value) for day, value in weekly_avg.items()
            }
            
            # Find peak days
            peak_days = weekly_avg.nlargest(2).index.tolist()
            peak_periods = [
                {
                    'period': f"Day {day}",
                    'value': float(weekly_avg[day]),
                    'description': f"Peak on day {day} of week"
                }
                for day in peak_days
            ]
            
            recommendations = [
                f"Increase inventory on day {day}" for day in peak_days
            ]
            
            return SeasonalPattern(
                pattern_type='weekly',
                pattern_data=pattern_data,
                confidence_score=min(cv * 2, 1.0),
                trend_direction='stable',
                peak_periods=peak_periods,
                recommendations=recommendations
            )
        
        return None
    
    def _detect_monthly_pattern(self, data: pd.DataFrame) -> Optional[SeasonalPattern]:
        """Detect monthly seasonal patterns."""
        if len(data) < 60:  # Need at least 2 months of data
            return None
        
        # Group by month and calculate average
        monthly_avg = data.groupby('month')['value'].mean()
        
        # Calculate coefficient of variation
        cv = monthly_avg.std() / monthly_avg.mean()
        
        if cv > 0.15:  # Significant monthly variation
            pattern_data = {
                str(month): float(value) for month, value in monthly_avg.items()
            }
            
            # Find peak months
            peak_months = monthly_avg.nlargest(3).index.tolist()
            peak_periods = [
                {
                    'period': f"Month {month}",
                    'value': float(monthly_avg[month]),
                    'description': f"Peak in month {month}"
                }
                for month in peak_months
            ]
            
            recommendations = [
                f"Prepare for increased demand in month {month}" for month in peak_months
            ]
            
            return SeasonalPattern(
                pattern_type='monthly',
                pattern_data=pattern_data,
                confidence_score=min(cv * 1.5, 1.0),
                trend_direction='stable',
                peak_periods=peak_periods,
                recommendations=recommendations
            )
        
        return None
    
    def _detect_yearly_pattern(self, data: pd.DataFrame) -> Optional[SeasonalPattern]:
        """Detect yearly seasonal patterns."""
        if len(data) < 365:  # Need at least 1 year of data
            return None
        
        # Create quarterly aggregation
        data['quarter'] = data['date'].dt.quarter
        quarterly_avg = data.groupby('quarter')['value'].mean()
        
        # Calculate coefficient of variation
        cv = quarterly_avg.std() / quarterly_avg.mean()
        
        if cv > 0.2:  # Significant yearly variation
            pattern_data = {
                f"Q{quarter}": float(value) for quarter, value in quarterly_avg.items()
            }
            
            # Find peak quarters
            peak_quarters = quarterly_avg.nlargest(2).index.tolist()
            peak_periods = [
                {
                    'period': f"Q{quarter}",
                    'value': float(quarterly_avg[quarter]),
                    'description': f"Peak in quarter {quarter}"
                }
                for quarter in peak_quarters
            ]
            
            recommendations = [
                f"Plan for seasonal peak in Q{quarter}" for quarter in peak_quarters
            ]
            
            return SeasonalPattern(
                pattern_type='yearly',
                pattern_data=pattern_data,
                confidence_score=min(cv, 1.0),
                trend_direction='stable',
                peak_periods=peak_periods,
                recommendations=recommendations
            )
        
        return None
    
    async def _get_recent_metric_data(
        self,
        tenant_id: str,
        metric_type: str
    ) -> List[Dict[str, Any]]:
        """Get recent metric data for anomaly detection."""
        # Mock implementation - in real scenario, this would query actual metrics
        dates = pd.date_range(
            start=datetime.utcnow() - timedelta(days=90),
            end=datetime.utcnow(),
            freq='D'
        )
        
        np.random.seed(42)
        base_value = 1000
        
        # Add some anomalies
        values = []
        for i, date in enumerate(dates):
            value = base_value + np.random.normal(0, 100)
            
            # Inject some anomalies
            if i == 30:  # Spike anomaly
                value *= 2.5
            elif i == 60:  # Drop anomaly
                value *= 0.3
            
            values.append(value)
        
        return [
            {
                'date': date,
                'value': value,
                'metric_type': metric_type
            }
            for date, value in zip(dates, values)
        ]
    
    async def _detect_statistical_anomalies(
        self,
        tenant_id: str,
        data: List[Dict[str, Any]],
        metric_type: str,
        threshold: float
    ) -> List[Dict[str, Any]]:
        """Detect statistical anomalies using z-score."""
        values = [d['value'] for d in data]
        mean_val = np.mean(values)
        std_val = np.std(values)
        
        anomalies = []
        
        for i, record in enumerate(data):
            z_score = abs((record['value'] - mean_val) / std_val) if std_val > 0 else 0
            
            if z_score > threshold:
                severity = 'high' if z_score > 3 else 'medium'
                
                anomalies.append({
                    'anomaly_type': metric_type,
                    'entity_type': 'metric',
                    'detected_at': record['date'],
                    'anomaly_score': float(z_score),
                    'severity': severity,
                    'expected_value': float(mean_val),
                    'actual_value': float(record['value']),
                    'deviation_percentage': float((record['value'] - mean_val) / mean_val * 100),
                    'description': f"Statistical anomaly detected in {metric_type}",
                    'potential_causes': [
                        'Unusual market conditions',
                        'Data collection error',
                        'Seasonal variation'
                    ],
                    'recommended_actions': [
                        'Investigate data source',
                        'Check for external factors',
                        'Monitor trend continuation'
                    ]
                })
        
        return anomalies
    
    async def _detect_pattern_anomalies(
        self,
        tenant_id: str,
        data: List[Dict[str, Any]],
        metric_type: str
    ) -> List[Dict[str, Any]]:
        """Detect pattern-based anomalies."""
        # Simple pattern-based detection - look for sudden changes
        anomalies = []
        
        if len(data) < 7:
            return anomalies
        
        values = [d['value'] for d in data]
        
        # Look for sudden spikes or drops
        for i in range(3, len(values) - 3):
            current = values[i]
            before_avg = np.mean(values[i-3:i])
            after_avg = np.mean(values[i+1:i+4])
            
            # Check for sudden spike
            if current > before_avg * 1.8 and current > after_avg * 1.8:
                anomalies.append({
                    'anomaly_type': metric_type,
                    'entity_type': 'pattern',
                    'detected_at': data[i]['date'],
                    'anomaly_score': float(current / before_avg),
                    'severity': 'medium',
                    'expected_value': float(before_avg),
                    'actual_value': float(current),
                    'deviation_percentage': float((current - before_avg) / before_avg * 100),
                    'description': f"Sudden spike detected in {metric_type}",
                    'potential_causes': [
                        'Promotional activity',
                        'External event impact',
                        'Data anomaly'
                    ],
                    'recommended_actions': [
                        'Verify data accuracy',
                        'Check for promotional campaigns',
                        'Monitor sustainability'
                    ]
                })
            
            # Check for sudden drop
            elif current < before_avg * 0.5 and current < after_avg * 0.5:
                anomalies.append({
                    'anomaly_type': metric_type,
                    'entity_type': 'pattern',
                    'detected_at': data[i]['date'],
                    'anomaly_score': float(before_avg / current),
                    'severity': 'high',
                    'expected_value': float(before_avg),
                    'actual_value': float(current),
                    'deviation_percentage': float((current - before_avg) / before_avg * 100),
                    'description': f"Sudden drop detected in {metric_type}",
                    'potential_causes': [
                        'System outage',
                        'Supply chain issue',
                        'Market disruption'
                    ],
                    'recommended_actions': [
                        'Investigate root cause',
                        'Check system health',
                        'Review operational processes'
                    ]
                })
        
        return anomalies
    
    async def _store_anomalies(
        self,
        tenant_id: str,
        anomalies: List[Dict[str, Any]]
    ) -> None:
        """Store detected anomalies in database."""
        async with get_db_session() as session:
            for anomaly_data in anomalies:
                anomaly = AnomalyDetection(
                    tenant_id=tenant_id,
                    **anomaly_data
                )
                session.add(anomaly)
            
            await session.commit()
    
    async def _get_financial_history(self, tenant_id: str) -> pd.DataFrame:
        """Get historical financial data."""
        # Mock implementation - in real scenario, this would query financial records
        dates = pd.date_range(
            start=datetime.utcnow() - timedelta(days=365),
            end=datetime.utcnow(),
            freq='D'
        )
        
        np.random.seed(42)
        
        # Generate mock financial data with trends
        inflows = []
        outflows = []
        
        for i, date in enumerate(dates):
            # Base daily revenue with weekly and seasonal patterns
            base_inflow = 2000 + 500 * np.sin(2 * np.pi * i / 7) + 300 * np.sin(2 * np.pi * i / 365.25)
            inflow = max(0, base_inflow + np.random.normal(0, 200))
            
            # Base daily expenses
            base_outflow = 1500 + 200 * np.sin(2 * np.pi * i / 30)  # Monthly rent cycle
            outflow = max(0, base_outflow + np.random.normal(0, 150))
            
            inflows.append(inflow)
            outflows.append(outflow)
        
        return pd.DataFrame({
            'date': dates,
            'inflow': inflows,
            'outflow': outflows,
            'net_flow': np.array(inflows) - np.array(outflows),
            'day_of_week': dates.dayofweek,
            'day_of_month': dates.day
        })
    
    def _predict_daily_inflow(
        self,
        financial_data: pd.DataFrame,
        prediction_date: datetime.date
    ) -> float:
        """Predict daily inflow using historical patterns."""
        # Simple prediction based on day of week and seasonal patterns
        day_of_week = prediction_date.weekday()
        day_of_month = prediction_date.day
        
        # Get historical averages for this day of week
        dow_avg = financial_data[financial_data['day_of_week'] == day_of_week]['inflow'].mean()
        
        # Get overall trend
        recent_avg = financial_data.tail(30)['inflow'].mean()
        historical_avg = financial_data.head(30)['inflow'].mean()
        trend_factor = recent_avg / historical_avg if historical_avg > 0 else 1.0
        
        # Apply seasonal adjustment (mock)
        seasonal_factor = 1.0 + 0.1 * np.sin(2 * np.pi * prediction_date.timetuple().tm_yday / 365.25)
        
        predicted_inflow = dow_avg * trend_factor * seasonal_factor
        
        return max(0, predicted_inflow)
    
    def _predict_daily_outflow(
        self,
        financial_data: pd.DataFrame,
        prediction_date: datetime.date
    ) -> float:
        """Predict daily outflow using historical patterns."""
        # Simple prediction based on historical averages and monthly cycles
        day_of_month = prediction_date.day
        
        # Get historical average for this day of month
        dom_data = financial_data[financial_data['day_of_month'] == day_of_month]
        if len(dom_data) > 0:
            dom_avg = dom_data['outflow'].mean()
        else:
            dom_avg = financial_data['outflow'].mean()
        
        # Apply trend
        recent_avg = financial_data.tail(30)['outflow'].mean()
        historical_avg = financial_data.head(30)['outflow'].mean()
        trend_factor = recent_avg / historical_avg if historical_avg > 0 else 1.0
        
        predicted_outflow = dom_avg * trend_factor
        
        return max(0, predicted_outflow)
    
    def _calculate_confidence_interval(
        self,
        financial_data: pd.DataFrame,
        prediction_date: datetime.date
    ) -> Tuple[float, float]:
        """Calculate confidence interval for cash flow prediction."""
        # Simple confidence interval based on historical volatility
        net_flows = financial_data['net_flow']
        std_dev = net_flows.std()
        
        # 95% confidence interval (±1.96 standard deviations)
        margin = 1.96 * std_dev
        
        return (-margin, margin)
    
    def _identify_cash_flow_drivers(
        self,
        financial_data: pd.DataFrame,
        prediction_date: datetime.date
    ) -> List[Dict[str, Any]]:
        """Identify key drivers of cash flow."""
        return [
            {
                'driver': 'Daily Sales Pattern',
                'impact': 'High',
                'description': 'Day of week significantly affects revenue'
            },
            {
                'driver': 'Seasonal Trends',
                'impact': 'Medium',
                'description': 'Seasonal variations in customer demand'
            },
            {
                'driver': 'Fixed Costs',
                'impact': 'Medium',
                'description': 'Regular monthly expenses like rent and utilities'
            }
        ]
    
    def _identify_risk_factors(
        self,
        financial_data: pd.DataFrame,
        prediction_date: datetime.date,
        predicted_net_flow: float
    ) -> List[str]:
        """Identify risk factors for cash flow."""
        risks = []
        
        if predicted_net_flow < 0:
            risks.append('Negative cash flow predicted')
        
        # Check volatility
        recent_volatility = financial_data.tail(30)['net_flow'].std()
        historical_volatility = financial_data['net_flow'].std()
        
        if recent_volatility > historical_volatility * 1.5:
            risks.append('Increased cash flow volatility')
        
        # Check for declining trend
        recent_avg = financial_data.tail(30)['net_flow'].mean()
        previous_avg = financial_data.iloc[-60:-30]['net_flow'].mean()
        
        if recent_avg < previous_avg * 0.9:
            risks.append('Declining cash flow trend')
        
        return risks
    
    def _generate_cash_flow_recommendations(
        self,
        predicted_net_flow: float,
        risk_factors: List[str]
    ) -> List[str]:
        """Generate cash flow management recommendations."""
        recommendations = []
        
        if predicted_net_flow < 0:
            recommendations.extend([
                'Consider delaying non-essential expenses',
                'Focus on collecting outstanding receivables',
                'Explore short-term financing options'
            ])
        
        if 'Increased cash flow volatility' in risk_factors:
            recommendations.append('Implement cash flow smoothing strategies')
        
        if 'Declining cash flow trend' in risk_factors:
            recommendations.extend([
                'Review pricing strategy',
                'Analyze cost reduction opportunities',
                'Consider marketing initiatives to boost sales'
            ])
        
        if not recommendations:
            recommendations.append('Maintain current cash management practices')
        
        return recommendations