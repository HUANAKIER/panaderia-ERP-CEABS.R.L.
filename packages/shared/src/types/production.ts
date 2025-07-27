import { BaseEntity } from './common';

/**
 * Production schedule status
 */
export enum ProductionStatus {
  PLANNED = 'planned',
  IN_PROGRESS = 'in_progress',
  COMPLETED = 'completed',
  DELAYED = 'delayed',
  CANCELLED = 'cancelled'
}

/**
 * Production priority levels
 */
export enum ProductionPriority {
  LOW = 'low',
  NORMAL = 'normal',
  HIGH = 'high',
  URGENT = 'urgent'
}

/**
 * Production capacity unit types
 */
export enum CapacityUnit {
  HOURS = 'hours',
  BATCHES = 'batches',
  ITEMS = 'items'
}

/**
 * Production schedule conflict types
 */
export enum ConflictType {
  CAPACITY_EXCEEDED = 'capacity_exceeded',
  INGREDIENT_SHORTAGE = 'ingredient_shortage',
  DELIVERY_DEADLINE = 'delivery_deadline',
  RESOURCE_CONFLICT = 'resource_conflict'
}

/**
 * Production schedule entry
 */
export interface ProductionSchedule extends BaseEntity {
  tenantId: string;
  orderId: string;
  recipeId: string;
  recipeName: string;
  quantity: number;
  status: ProductionStatus;
  priority: ProductionPriority;
  scheduledStartTime: Date;
  scheduledEndTime: Date;
  actualStartTime?: Date;
  actualEndTime?: Date;
  estimatedDuration: number; // in minutes
  actualDuration?: number; // in minutes
  assignedUserId?: string;
  assignedUserName?: string;
  notes?: string;
  deliveryDate: Date;
  customerName?: string;
  ingredients: ProductionIngredient[];
  conflicts: ProductionConflict[];
}

/**
 * Production ingredient allocation
 */
export interface ProductionIngredient {
  id: string;
  productionScheduleId: string;
  inventoryItemId: string;
  inventoryItemName: string;
  requiredQuantity: number;
  allocatedQuantity: number;
  unit: string;
  isAllocated: boolean;
  allocationTimestamp?: Date;
}

/**
 * Production schedule conflict
 */
export interface ProductionConflict {
  id: string;
  productionScheduleId: string;
  type: ConflictType;
  severity: 'low' | 'medium' | 'high' | 'critical';
  description: string;
  suggestedResolution?: string;
  isResolved: boolean;
  resolvedAt?: Date;
  resolvedBy?: string;
  resolvedNotes?: string;
}

/**
 * Production capacity configuration
 */
export interface ProductionCapacity {
  id: string;
  tenantId: string;
  name: string;
  description?: string;
  maxCapacityPerHour: number;
  unit: CapacityUnit;
  workingHours: WorkingHours;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

/**
 * Working hours configuration
 */
export interface WorkingHours {
  monday: DaySchedule;
  tuesday: DaySchedule;
  wednesday: DaySchedule;
  thursday: DaySchedule;
  friday: DaySchedule;
  saturday: DaySchedule;
  sunday: DaySchedule;
}

/**
 * Daily schedule configuration
 */
export interface DaySchedule {
  isWorkingDay: boolean;
  startTime?: string; // HH:MM format
  endTime?: string; // HH:MM format
  breaks?: BreakPeriod[];
}

/**
 * Break period configuration
 */
export interface BreakPeriod {
  startTime: string; // HH:MM format
  endTime: string; // HH:MM format
  description?: string;
}

/**
 * Production schedule generation request
 */
export interface CreateProductionScheduleRequest {
  tenantId: string;
  orderId: string;
  recipeId: string;
  quantity: number;
  priority?: ProductionPriority;
  preferredStartTime?: Date;
  deliveryDate: Date;
  assignedUserId?: string;
  notes?: string;
}

/**
 * Production schedule update request
 */
export interface UpdateProductionScheduleRequest {
  status?: ProductionStatus;
  priority?: ProductionPriority;
  scheduledStartTime?: Date;
  scheduledEndTime?: Date;
  actualStartTime?: Date;
  actualEndTime?: Date;
  assignedUserId?: string;
  notes?: string;
}

/**
 * Production schedule search parameters
 */
export interface ProductionScheduleSearchParams {
  query?: string;
  orderId?: string;
  recipeId?: string;
  status?: ProductionStatus;
  priority?: ProductionPriority;
  assignedUserId?: string;
  dateRange?: {
    start: Date;
    end: Date;
  };
  deliveryDateRange?: {
    start: Date;
    end: Date;
  };
  hasConflicts?: boolean;
  sortBy?: 'scheduledStartTime' | 'priority' | 'deliveryDate' | 'createdAt';
  sortDirection?: 'asc' | 'desc';
  pagination?: {
    page: number;
    limit: number;
  };
}

/**
 * Production capacity check request
 */
export interface ProductionCapacityCheckRequest {
  tenantId: string;
  startTime: Date;
  endTime: Date;
  requiredCapacity: number;
  unit: CapacityUnit;
  excludeScheduleId?: string;
}

/**
 * Production capacity check result
 */
export interface ProductionCapacityCheckResult {
  available: boolean;
  totalCapacity: number;
  usedCapacity: number;
  availableCapacity: number;
  conflicts?: CapacityConflict[];
}

/**
 * Capacity conflict details
 */
export interface CapacityConflict {
  scheduleId: string;
  recipeName: string;
  conflictStart: Date;
  conflictEnd: Date;
  requiredCapacity: number;
}

/**
 * Ingredient allocation request
 */
export interface AllocateIngredientsRequest {
  tenantId: string;
  productionScheduleId: string;
  ingredients: {
    inventoryItemId: string;
    requiredQuantity: number;
  }[];
}

/**
 * Ingredient allocation result
 */
export interface AllocateIngredientsResult {
  success: boolean;
  allocatedIngredients: ProductionIngredient[];
  shortages?: IngredientShortage[];
}

/**
 * Ingredient shortage details
 */
export interface IngredientShortage {
  inventoryItemId: string;
  inventoryItemName: string;
  requiredQuantity: number;
  availableQuantity: number;
  shortageQuantity: number;
  unit: string;
}

/**
 * Production schedule optimization request
 */
export interface OptimizeScheduleRequest {
  tenantId: string;
  dateRange: {
    start: Date;
    end: Date;
  };
  optimizationGoals: OptimizationGoal[];
  constraints?: OptimizationConstraint[];
}

/**
 * Optimization goals
 */
export enum OptimizationGoal {
  MINIMIZE_DELAYS = 'minimize_delays',
  MAXIMIZE_CAPACITY_UTILIZATION = 'maximize_capacity_utilization',
  MINIMIZE_INGREDIENT_WASTE = 'minimize_ingredient_waste',
  BALANCE_WORKLOAD = 'balance_workload'
}

/**
 * Optimization constraints
 */
export interface OptimizationConstraint {
  type: 'fixed_schedule' | 'priority_order' | 'resource_limit';
  scheduleId?: string;
  priority?: ProductionPriority;
  resourceId?: string;
  maxValue?: number;
}

/**
 * Production schedule optimization result
 */
export interface OptimizeScheduleResult {
  success: boolean;
  optimizedSchedules: ProductionSchedule[];
  improvements: {
    reducedDelays: number;
    improvedCapacityUtilization: number;
    reducedWaste: number;
  };
  warnings?: string[];
}

/**
 * Production dashboard summary
 */
export interface ProductionDashboard {
  tenantId: string;
  date: Date;
  totalScheduledItems: number;
  completedItems: number;
  inProgressItems: number;
  delayedItems: number;
  capacityUtilization: number;
  activeConflicts: number;
  upcomingDeadlines: ProductionDeadline[];
  ingredientAllocations: IngredientAllocationSummary[];
}

/**
 * Production deadline summary
 */
export interface ProductionDeadline {
  scheduleId: string;
  recipeName: string;
  customerName: string;
  deliveryDate: Date;
  status: ProductionStatus;
  isAtRisk: boolean;
}

/**
 * Ingredient allocation summary
 */
export interface IngredientAllocationSummary {
  inventoryItemId: string;
  inventoryItemName: string;
  totalRequired: number;
  totalAllocated: number;
  availableStock: number;
  unit: string;
  isShortage: boolean;
}

/**
 * Production report request
 */
export interface ProductionReportRequest {
  tenantId: string;
  reportType: 'daily' | 'weekly' | 'monthly';
  dateRange: {
    start: Date;
    end: Date;
  };
  includeMetrics?: string[];
}

/**
 * Production report
 */
export interface ProductionReport {
  tenantId: string;
  reportType: string;
  dateRange: {
    start: Date;
    end: Date;
  };
  summary: {
    totalScheduledItems: number;
    completedItems: number;
    completionRate: number;
    averageDelayMinutes: number;
    capacityUtilization: number;
  };
  dailyBreakdown: DailyProductionSummary[];
  topRecipes: RecipeProductionSummary[];
  conflicts: ConflictSummary[];
  recommendations: string[];
}

/**
 * Daily production summary
 */
export interface DailyProductionSummary {
  date: Date;
  scheduledItems: number;
  completedItems: number;
  delayedItems: number;
  capacityUtilization: number;
}

/**
 * Recipe production summary
 */
export interface RecipeProductionSummary {
  recipeId: string;
  recipeName: string;
  totalQuantity: number;
  completedQuantity: number;
  averageDuration: number;
  completionRate: number;
}

/**
 * Conflict summary
 */
export interface ConflictSummary {
  type: ConflictType;
  count: number;
  resolvedCount: number;
  averageResolutionTime: number;
}