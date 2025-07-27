/**
 * Order management types
 */
import { BaseEntity, TenantScoped, PaginationParams, PaymentStatus } from './common';

/**
 * Order status enum
 */
export enum OrderStatus {
  PENDING = 'pending',
  CONFIRMED = 'confirmed',
  IN_PRODUCTION = 'in-production',
  READY = 'ready',
  DELIVERED = 'delivered',
  CANCELLED = 'cancelled'
}

/**
 * Order item type
 */
export interface OrderItem {
  id: string;
  orderId: string;
  recipeId?: string;
  name: string;
  quantity: number;
  unitPrice: number;
  totalPrice: number;
  notes?: string;
  isCustom: boolean;
  customSpecifications?: string;
}

/**
 * Order entity
 */
export interface Order extends BaseEntity, TenantScoped {
  customerId: string;
  customerName?: string;
  status: OrderStatus;
  items: OrderItem[];
  totalAmount: number;
  deliveryDate: Date;
  specialInstructions?: string;
  paymentStatus: PaymentStatus;
  paymentDetails?: Record<string, any>;
  isCustomOrder: boolean;
}

/**
 * Create order request
 */
export interface CreateOrderRequest {
  tenantId: string;
  customerId: string;
  items: CreateOrderItemRequest[];
  deliveryDate: Date;
  specialInstructions?: string;
  paymentStatus?: PaymentStatus;
  paymentDetails?: Record<string, any>;
}

/**
 * Create order item request
 */
export interface CreateOrderItemRequest {
  recipeId?: string;
  name: string;
  quantity: number;
  unitPrice: number;
  notes?: string;
  isCustom: boolean;
  customSpecifications?: string;
}

/**
 * Update order request
 */
export interface UpdateOrderRequest {
  status?: OrderStatus;
  deliveryDate?: Date;
  specialInstructions?: string;
  paymentStatus?: PaymentStatus;
  paymentDetails?: Record<string, any>;
}

/**
 * Update order items request
 */
export interface UpdateOrderItemsRequest {
  items: CreateOrderItemRequest[];
}

/**
 * Order search parameters
 */
export interface OrderSearchParams {
  query?: string;
  customerId?: string;
  status?: OrderStatus;
  dateRange?: {
    start: Date;
    end: Date;
  };
  minAmount?: number;
  maxAmount?: number;
  isCustomOrder?: boolean;
  paymentStatus?: PaymentStatus;
  pagination?: PaginationParams;
  sortBy?: string;
  sortDirection?: 'asc' | 'desc';
}

/**
 * Order status update request
 */
export interface OrderStatusUpdateRequest {
  status: OrderStatus;
  notes?: string;
}

/**
 * Order status history entry
 */
export interface OrderStatusHistory {
  id: string;
  orderId: string;
  status: OrderStatus;
  timestamp: Date;
  notes?: string;
  userId?: string;
  userEmail?: string;
}

/**
 * Inventory check for order
 */
export interface OrderInventoryCheck {
  orderId: string;
  items: {
    recipeId: string;
    quantity: number;
  }[];
}

/**
 * Order inventory check result
 */
export interface OrderInventoryCheckResult {
  available: boolean;
  missingItems?: {
    inventoryItemId: string;
    name: string;
    required: number;
    available: number;
    deficit: number;
  }[];
}