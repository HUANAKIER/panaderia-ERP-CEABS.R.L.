/**
 * Common types used across the application
 */

export interface BaseEntity {
  id: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface TenantScoped {
  tenantId: string;
}

export interface PaginationParams {
  page: number;
  limit: number;
}

export interface PaginatedResponse<T> {
  data: T[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface DateRange {
  startDate: Date;
  endDate: Date;
}

export interface SearchQuery {
  query: string;
  filters?: Record<string, any>;
  pagination?: PaginationParams;
  sortBy?: string;
  sortDirection?: 'asc' | 'desc';
}

export type ErrorCode = 
  | 'BAD_REQUEST'
  | 'UNAUTHORIZED'
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'CONFLICT'
  | 'INTERNAL_SERVER_ERROR'
  | 'SERVICE_UNAVAILABLE';

export interface ApiError {
  code: ErrorCode;
  message: string;
  details?: any;
  timestamp: string;
  requestId: string;
  tenantId?: string;
}

/**
 * Allergen information
 */
export interface Allergen {
  name: string;
  severity: 'mild' | 'moderate' | 'severe';
  notes?: string;
}

/**
 * Address information
 */
export interface Address {
  street: string;
  city: string;
  state: string;
  postalCode: string;
  country: string;
}

/**
 * Payment status enum - unified across orders and payments
 */
export enum PaymentStatus {
  PENDING = 'pending',
  PROCESSING = 'processing',
  PAID = 'paid',
  PARTIALLY_PAID = 'partially-paid',
  COMPLETED = 'completed',
  FAILED = 'failed',
  REFUNDED = 'refunded',
  PARTIALLY_REFUNDED = 'partially_refunded',
  CANCELLED = 'cancelled'
}