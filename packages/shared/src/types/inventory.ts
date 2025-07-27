import { BaseEntity, TenantScoped, PaginatedResponse, Allergen } from './common';

/**
 * Inventory item entity
 */
export interface InventoryItem extends BaseEntity, TenantScoped {
  name: string;
  description?: string;
  category: string;
  currentStock: number;
  minimumThreshold: number;
  unit: string;
  unitCost: number;
  supplier?: string;
  sku?: string;
  location?: string;
  expiryDate?: Date;
  allergens: Allergen[];
  tags: string[];
  imageUrl?: string;
  lastStockUpdate?: Date;
}

/**
 * Create inventory item request
 */
export interface CreateInventoryItemRequest {
  tenantId: string;
  name: string;
  description?: string;
  category: string;
  currentStock: number;
  minimumThreshold: number;
  unit: string;
  unitCost: number;
  supplier?: string;
  sku?: string;
  location?: string;
  expiryDate?: Date;
  allergens: Allergen[];
  tags: string[];
  imageUrl?: string;
}

/**
 * Update inventory item request
 */
export interface UpdateInventoryItemRequest {
  name?: string;
  description?: string;
  category?: string;
  minimumThreshold?: number;
  unit?: string;
  unitCost?: number;
  supplier?: string;
  sku?: string;
  location?: string;
  expiryDate?: Date;
  allergens?: Allergen[];
  tags?: string[];
  imageUrl?: string;
}

/**
 * Update inventory stock request
 */
export interface UpdateStockRequest {
  quantity: number;
  operation: 'add' | 'subtract' | 'set';
  reason?: string;
  reference?: string;
}

/**
 * Stock movement record
 */
export interface StockMovement extends BaseEntity, TenantScoped {
  inventoryItemId: string;
  quantity: number;
  operation: 'add' | 'subtract' | 'set';
  previousStock: number;
  newStock: number;
  reason?: string;
  reference?: string;
  userId?: string;
}

/**
 * Low stock alert
 */
export interface LowStockAlert {
  inventoryItemId: string;
  name: string;
  currentStock: number;
  minimumThreshold: number;
  unit: string;
  deficitAmount: number;
  category: string;
  supplier?: string;
}

/**
 * Inventory search parameters
 */
export interface InventorySearchParams {
  query?: string;
  name?: string;
  category?: string;
  tags?: string[];
  lowStock?: boolean;
  supplier?: string;
  pagination?: {
    page: number;
    limit: number;
  };
  sortBy?: string;
  sortDirection?: 'asc' | 'desc';
}

/**
 * Inventory availability check request
 */
export interface InventoryCheckRequest {
  items: InventoryCheckItem[];
}

/**
 * Inventory check item
 */
export interface InventoryCheckItem {
  inventoryItemId: string;
  requiredQuantity: number;
}

/**
 * Inventory availability result
 */
export interface InventoryAvailabilityResult {
  available: boolean;
  items: InventoryItemAvailability[];
}

/**
 * Individual item availability
 */
export interface InventoryItemAvailability {
  inventoryItemId: string;
  name: string;
  available: boolean;
  requiredQuantity: number;
  availableQuantity: number;
  unit: string;
  deficitAmount?: number;
}

/**
 * Shopping list item
 */
export interface ShoppingListItem {
  inventoryItemId: string;
  name: string;
  currentStock: number;
  minimumThreshold: number;
  suggestedOrderQuantity: number;
  unit: string;
  unitCost: number;
  estimatedCost: number;
  supplier?: string;
  category: string;
  priority: 'low' | 'medium' | 'high';
}

/**
 * Shopping list
 */
export interface ShoppingList {
  items: ShoppingListItem[];
  totalEstimatedCost: number;
  generatedAt: Date;
}

/**
 * Paginated inventory response
 */
export type PaginatedInventoryResponse = PaginatedResponse<InventoryItem>;