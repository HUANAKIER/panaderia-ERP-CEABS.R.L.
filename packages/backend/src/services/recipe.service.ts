import { 
  Recipe, 
  CreateRecipeRequest, 
  UpdateRecipeRequest,
  RecipeSearchParams,
  UpdateRecipeIngredientsRequest,
  PaginatedResponse,
  ScaledRecipe,
  CostBreakdown
} from '@bakery-crm-erp/shared';
import { RecipeModel } from '../models/recipe.model';
import { createLogger } from '../utils/logger';
import database from '../utils/database';
import { SubscriptionService } from './subscription.service';

const logger = createLogger('RecipeService');
const recipeModel = new RecipeModel(database.pool);

/**
 * Service for recipe management operations
 */
export class RecipeService {
  /**
   * Create a new recipe
   * @param data Recipe creation data
   * @returns Created recipe
   */
  async createRecipe(data: CreateRecipeRequest): Promise<Recipe> {
    try {
      logger.info('Creating new recipe', { 
        name: data.name, 
        tenantId: data.tenantId 
      });
      
      // Check if tenant has access to recipe feature
      const hasAccess = await subscriptionService.validateFeatureAccess(
        data.tenantId,
        'recipes'
      );
      
      if (!hasAccess) {
        throw new Error('Subscription does not include recipe management feature');
      }
      
      // Check recipe quota
      const quotaCheck = await subscriptionService.checkQuota(
        data.tenantId,
        'recipes'
      );
      
      if (!quotaCheck.allowed) {
        throw new Error(`Recipe limit reached: ${quotaCheck.currentUsage}/${quotaCheck.limit}`);
      }
      
      return await recipeModel.createRecipe(data);
    } catch (error) {
      logger.error('Failed to create recipe', { 
        error, 
        name: data.name, 
        tenantId: data.tenantId 
      });
      throw error;
    }
  }
  
  /**
   * Update an existing recipe
   * @param id Recipe ID
   * @param data Updated recipe data
   * @param tenantId Tenant ID
   * @returns Updated recipe
   */
  async updateRecipe(
    id: string, 
    data: UpdateRecipeRequest, 
    tenantId: string
  ): Promise<Recipe> {
    try {
      logger.info('Updating recipe', { id, tenantId });
      
      // Check if tenant has access to recipe feature
      const hasAccess = await subscriptionService.validateFeatureAccess(
        tenantId,
        'recipes'
      );
      
      if (!hasAccess) {
        throw new Error('Subscription does not include recipe management feature');
      }
      
      return await recipeModel.updateRecipe(id, data, tenantId);
    } catch (error) {
      logger.error('Failed to update recipe', { error, id, tenantId });
      throw error;
    }
  }
  
  /**
   * Update recipe ingredients
   * @param id Recipe ID
   * @param data Updated ingredients data
   * @param tenantId Tenant ID
   * @returns Updated recipe
   */
  async updateRecipeIngredients(
    id: string, 
    data: UpdateRecipeIngredientsRequest, 
    tenantId: string
  ): Promise<Recipe> {
    try {
      logger.info('Updating recipe ingredients', { id, tenantId });
      
      // Check if tenant has access to recipe feature
      const hasAccess = await subscriptionService.validateFeatureAccess(
        tenantId,
        'recipes'
      );
      
      if (!hasAccess) {
        throw new Error('Subscription does not include recipe management feature');
      }
      
      return await recipeModel.updateRecipeIngredients(id, data, tenantId);
    } catch (error) {
      logger.error('Failed to update recipe ingredients', { error, id, tenantId });
      throw error;
    }
  }
  
  /**
   * Get a recipe by ID
   * @param id Recipe ID
   * @param tenantId Tenant ID
   * @returns Recipe or null if not found
   */
  async getRecipe(id: string, tenantId: string): Promise<Recipe | null> {
    try {
      logger.info('Getting recipe by ID', { id, tenantId });
      
      // Check if tenant has access to recipe feature
      const hasAccess = await subscriptionService.validateFeatureAccess(
        tenantId,
        'recipes'
      );
      
      if (!hasAccess) {
        throw new Error('Subscription does not include recipe management feature');
      }
      
      return await recipeModel.getRecipeWithIngredients(id, tenantId);
    } catch (error) {
      logger.error('Failed to get recipe', { error, id, tenantId });
      throw error;
    }
  }
  
  /**
   * Delete a recipe
   * @param id Recipe ID
   * @param tenantId Tenant ID
   * @returns True if deleted, false if not found
   */
  async deleteRecipe(id: string, tenantId: string): Promise<boolean> {
    try {
      logger.info('Deleting recipe', { id, tenantId });
      
      // Check if tenant has access to recipe feature
      const hasAccess = await subscriptionService.validateFeatureAccess(
        tenantId,
        'recipes'
      );
      
      if (!hasAccess) {
        throw new Error('Subscription does not include recipe management feature');
      }
      
      return await recipeModel.delete(id, tenantId);
    } catch (error) {
      logger.error('Failed to delete recipe', { error, id, tenantId });
      throw error;
    }
  }
  
  /**
   * Search for recipes with advanced filtering and pagination
   * @param params Search parameters
   * @param tenantId Tenant ID
   * @returns Paginated recipe results
   */
  async searchRecipes(
    params: RecipeSearchParams,
    tenantId: string
  ): Promise<PaginatedResponse<Recipe>> {
    try {
      logger.info('Searching recipes', { params, tenantId });
      
      // Check if tenant has access to recipe feature
      const hasAccess = await subscriptionService.validateFeatureAccess(
        tenantId,
        'recipes'
      );
      
      if (!hasAccess) {
        throw new Error('Subscription does not include recipe management feature');
      }
      
      return await recipeModel.searchRecipes(params, tenantId);
    } catch (error) {
      logger.error('Failed to search recipes', { error, params, tenantId });
      throw error;
    }
  }
  
  /**
   * Scale a recipe by a factor
   * @param recipeId Recipe ID
   * @param scaleFactor Scale factor
   * @param tenantId Tenant ID
   * @returns Scaled recipe
   */
  async scaleRecipe(
    recipeId: string, 
    scaleFactor: number, 
    tenantId: string
  ): Promise<ScaledRecipe> {
    try {
      logger.info('Scaling recipe', { recipeId, scaleFactor, tenantId });
      
      // Check if tenant has access to recipe feature
      const hasAccess = await subscriptionService.validateFeatureAccess(
        tenantId,
        'recipes'
      );
      
      if (!hasAccess) {
        throw new Error('Subscription does not include recipe management feature');
      }
      
      // Validate scale factor
      if (scaleFactor <= 0) {
        throw new Error('Scale factor must be greater than zero');
      }
      
      return await recipeModel.scaleRecipe(recipeId, scaleFactor, tenantId);
    } catch (error) {
      logger.error('Failed to scale recipe', { error, recipeId, scaleFactor, tenantId });
      throw error;
    }
  }
  
  /**
   * Calculate cost breakdown for a recipe
   * @param recipeId Recipe ID
   * @param tenantId Tenant ID
   * @returns Cost breakdown
   */
  async calculateCost(recipeId: string, tenantId: string): Promise<CostBreakdown> {
    try {
      logger.info('Calculating recipe cost', { recipeId, tenantId });
      
      // Check if tenant has access to recipe feature
      const hasAccess = await subscriptionService.validateFeatureAccess(
        tenantId,
        'recipes'
      );
      
      if (!hasAccess) {
        throw new Error('Subscription does not include recipe management feature');
      }
      
      return await recipeModel.calculateCost(recipeId, tenantId);
    } catch (error) {
      logger.error('Failed to calculate recipe cost', { error, recipeId, tenantId });
      throw error;
    }
  }
}

// Export singleton instance
export default new RecipeService();