import { BaseEntity, TenantScoped, PaginationParams, SearchQuery, Allergen } from './common';

/**
 * Recipe entity representing a bakery recipe
 */
export interface Recipe extends BaseEntity, TenantScoped {
  name: string;
  description?: string;
  instructions: string[];
  yield: number;
  prepTimeMinutes: number;
  costPerUnit: number;
  allergens: Allergen[];
  ingredients: RecipeIngredient[];
  category?: string;
  tags?: string[];
  imageUrl?: string;
}

/**
 * Recipe ingredient with quantity and unit
 */
export interface RecipeIngredient {
  id: string;
  inventoryItemId: string;
  name: string; // Denormalized for convenience
  quantity: number;
  unit: string;
  cost: number; // Calculated based on inventory item cost
  allergens?: Allergen[]; // Denormalized from inventory item
}

/**
 * Request to create a new recipe
 */
export interface CreateRecipeRequest {
  tenantId: string;
  name: string;
  description?: string;
  instructions: string[];
  yield: number;
  prepTimeMinutes: number;
  ingredients: CreateRecipeIngredientRequest[];
  category?: string;
  tags?: string[];
  imageUrl?: string;
}

/**
 * Request to create a recipe ingredient
 */
export interface CreateRecipeIngredientRequest {
  inventoryItemId: string;
  quantity: number;
  unit: string;
}

/**
 * Request to update an existing recipe
 */
export interface UpdateRecipeRequest {
  name?: string;
  description?: string;
  instructions?: string[];
  yield?: number;
  prepTimeMinutes?: number;
  category?: string;
  tags?: string[];
  imageUrl?: string;
}

/**
 * Request to update recipe ingredients
 */
export interface UpdateRecipeIngredientsRequest {
  ingredients: CreateRecipeIngredientRequest[];
}

/**
 * Recipe search parameters
 */
export interface RecipeSearchParams extends SearchQuery {
  name?: string;
  category?: string;
  tags?: string[];
  hasAllergen?: string;
  maxPrepTime?: number;
}

/**
 * Scaled recipe result
 */
export interface ScaledRecipe {
  originalRecipe: Recipe;
  scaleFactor: number;
  scaledYield: number;
  scaledIngredients: ScaledIngredient[];
  scaledCostPerUnit: number;
}

/**
 * Scaled ingredient
 */
export interface ScaledIngredient {
  id: string;
  inventoryItemId: string;
  name: string;
  originalQuantity: number;
  scaledQuantity: number;
  unit: string;
  cost: number;
}

/**
 * Cost breakdown for a recipe
 */
export interface CostBreakdown {
  recipeId: string;
  recipeName: string;
  totalCost: number;
  costPerUnit: number;
  yield: number;
  ingredients: IngredientCost[];
  suggestedPriceRange: {
    min: number;
    max: number;
  };
}

/**
 * Cost information for an ingredient
 */
export interface IngredientCost {
  id: string;
  name: string;
  quantity: number;
  unit: string;
  unitCost: number;
  totalCost: number;
  percentageOfTotal: number;
}

/**
 * Recipe to product linking
 */
export interface RecipeProductLink {
  recipeId: string;
  productId: string;
  scaleFactor: number;
  suggestedPrice: number;
}