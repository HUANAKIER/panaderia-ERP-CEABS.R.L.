import { Request, Response } from 'express';
import { 
  CreateRecipeRequest, 
  UpdateRecipeRequest,
  RecipeSearchParams,
  UpdateRecipeIngredientsRequest
} from '@bakery-crm-erp/shared';
import recipeService from '../services/recipe.service';
import { createLogger } from '../utils/logger';

const logger = createLogger('RecipeController');

/**
 * Controller for recipe management endpoints
 */
export class RecipeController {
  /**
   * Create a new recipe
   * @route POST /api/recipes
   */
  async createRecipe(req: Request, res: Response): Promise<void> {
    try {
      const tenantId = req.user?.tenantId;
      
      if (!tenantId) {
        res.status(401).json({ 
          error: 'Unauthorized: Missing tenant context' 
        });
        return;
      }
      
      const data: CreateRecipeRequest = {
        ...req.body,
        tenantId
      };
      
      const recipe = await recipeService.createRecipe(data);
      
      res.status(201).json(recipe);
    } catch (error) {
      logger.error('Error creating recipe', { error });
      
      if (error instanceof Error && error.message.includes('Subscription does not include')) {
        res.status(403).json({ 
          error: error.message 
        });
        return;
      }
      
      if (error instanceof Error && error.message.includes('Recipe limit reached')) {
        res.status(403).json({ 
          error: error.message 
        });
        return;
      }
      
      res.status(500).json({ 
        error: 'Failed to create recipe' 
      });
    }
  }
  
  /**
   * Update an existing recipe
   * @route PUT /api/recipes/:id
   */
  async updateRecipe(req: Request, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const tenantId = req.user?.tenantId;
      
      if (!tenantId) {
        res.status(401).json({ 
          error: 'Unauthorized: Missing tenant context' 
        });
        return;
      }
      
      const data: UpdateRecipeRequest = req.body;
      
      const recipe = await recipeService.updateRecipe(id, data, tenantId);
      
      res.status(200).json(recipe);
    } catch (error) {
      logger.error('Error updating recipe', { error, id: req.params.id });
      
      if (error instanceof Error && error.message.includes('not found')) {
        res.status(404).json({ 
          error: error.message 
        });
        return;
      }
      
      if (error instanceof Error && error.message.includes('Subscription does not include')) {
        res.status(403).json({ 
          error: error.message 
        });
        return;
      }
      
      res.status(500).json({ 
        error: 'Failed to update recipe' 
      });
    }
  }
  
  /**
   * Update recipe ingredients
   * @route PUT /api/recipes/:id/ingredients
   */
  async updateRecipeIngredients(req: Request, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const tenantId = req.user?.tenantId;
      
      if (!tenantId) {
        res.status(401).json({ 
          error: 'Unauthorized: Missing tenant context' 
        });
        return;
      }
      
      const data: UpdateRecipeIngredientsRequest = req.body;
      
      const recipe = await recipeService.updateRecipeIngredients(id, data, tenantId);
      
      res.status(200).json(recipe);
    } catch (error) {
      logger.error('Error updating recipe ingredients', { error, id: req.params.id });
      
      if (error instanceof Error && error.message.includes('not found')) {
        res.status(404).json({ 
          error: error.message 
        });
        return;
      }
      
      if (error instanceof Error && error.message.includes('Subscription does not include')) {
        res.status(403).json({ 
          error: error.message 
        });
        return;
      }
      
      res.status(500).json({ 
        error: 'Failed to update recipe ingredients' 
      });
    }
  }
  
  /**
   * Get a recipe by ID
   * @route GET /api/recipes/:id
   */
  async getRecipe(req: Request, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const tenantId = req.user?.tenantId;
      
      if (!tenantId) {
        res.status(401).json({ 
          error: 'Unauthorized: Missing tenant context' 
        });
        return;
      }
      
      const recipe = await recipeService.getRecipe(id, tenantId);
      
      if (!recipe) {
        res.status(404).json({ 
          error: `Recipe with ID ${id} not found` 
        });
        return;
      }
      
      res.status(200).json(recipe);
    } catch (error) {
      logger.error('Error getting recipe', { error, id: req.params.id });
      
      if (error instanceof Error && error.message.includes('Subscription does not include')) {
        res.status(403).json({ 
          error: error.message 
        });
        return;
      }
      
      res.status(500).json({ 
        error: 'Failed to get recipe' 
      });
    }
  }
  
  /**
   * Delete a recipe
   * @route DELETE /api/recipes/:id
   */
  async deleteRecipe(req: Request, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const tenantId = req.user?.tenantId;
      
      if (!tenantId) {
        res.status(401).json({ 
          error: 'Unauthorized: Missing tenant context' 
        });
        return;
      }
      
      const deleted = await recipeService.deleteRecipe(id, tenantId);
      
      if (!deleted) {
        res.status(404).json({ 
          error: `Recipe with ID ${id} not found` 
        });
        return;
      }
      
      res.status(204).end();
    } catch (error) {
      logger.error('Error deleting recipe', { error, id: req.params.id });
      
      if (error instanceof Error && error.message.includes('Subscription does not include')) {
        res.status(403).json({ 
          error: error.message 
        });
        return;
      }
      
      res.status(500).json({ 
        error: 'Failed to delete recipe' 
      });
    }
  }
  
  /**
   * Search for recipes
   * @route GET /api/recipes
   */
  async searchRecipes(req: Request, res: Response): Promise<void> {
    try {
      const tenantId = req.user?.tenantId;
      
      if (!tenantId) {
        res.status(401).json({ 
          error: 'Unauthorized: Missing tenant context' 
        });
        return;
      }
      
      // Parse search parameters from query
      const params: RecipeSearchParams = {
        query: req.query.query as string || '',
        name: req.query.name as string,
        category: req.query.category as string,
        tags: req.query.tags ? (req.query.tags as string).split(',') : undefined,
        hasAllergen: req.query.hasAllergen as string,
        maxPrepTime: req.query.maxPrepTime ? parseInt(req.query.maxPrepTime as string, 10) : undefined,
        pagination: {
          page: parseInt(req.query.page as string || '1', 10),
          limit: parseInt(req.query.limit as string || '20', 10)
        },
        sortBy: req.query.sortBy as string || 'name',
        sortDirection: (req.query.sortDirection as 'asc' | 'desc') || 'asc'
      };
      
      const result = await recipeService.searchRecipes(params, tenantId);
      
      res.status(200).json(result);
    } catch (error) {
      logger.error('Error searching recipes', { error });
      
      if (error instanceof Error && error.message.includes('Subscription does not include')) {
        res.status(403).json({ 
          error: error.message 
        });
        return;
      }
      
      res.status(500).json({ 
        error: 'Failed to search recipes' 
      });
    }
  }
  
  /**
   * Scale a recipe
   * @route GET /api/recipes/:id/scale
   */
  async scaleRecipe(req: Request, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const tenantId = req.user?.tenantId;
      
      if (!tenantId) {
        res.status(401).json({ 
          error: 'Unauthorized: Missing tenant context' 
        });
        return;
      }
      
      const scaleFactor = parseFloat(req.query.factor as string || '1');
      
      if (isNaN(scaleFactor) || scaleFactor <= 0) {
        res.status(400).json({ 
          error: 'Scale factor must be a positive number' 
        });
        return;
      }
      
      const scaledRecipe = await recipeService.scaleRecipe(id, scaleFactor, tenantId);
      
      res.status(200).json(scaledRecipe);
    } catch (error) {
      logger.error('Error scaling recipe', { error, id: req.params.id });
      
      if (error instanceof Error && error.message.includes('not found')) {
        res.status(404).json({ 
          error: error.message 
        });
        return;
      }
      
      if (error instanceof Error && error.message.includes('Subscription does not include')) {
        res.status(403).json({ 
          error: error.message 
        });
        return;
      }
      
      res.status(500).json({ 
        error: 'Failed to scale recipe' 
      });
    }
  }
  
  /**
   * Calculate recipe cost
   * @route GET /api/recipes/:id/cost
   */
  async calculateCost(req: Request, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const tenantId = req.user?.tenantId;
      
      if (!tenantId) {
        res.status(401).json({ 
          error: 'Unauthorized: Missing tenant context' 
        });
        return;
      }
      
      const costBreakdown = await recipeService.calculateCost(id, tenantId);
      
      res.status(200).json(costBreakdown);
    } catch (error) {
      logger.error('Error calculating recipe cost', { error, id: req.params.id });
      
      if (error instanceof Error && error.message.includes('not found')) {
        res.status(404).json({ 
          error: error.message 
        });
        return;
      }
      
      if (error instanceof Error && error.message.includes('Subscription does not include')) {
        res.status(403).json({ 
          error: error.message 
        });
        return;
      }
      
      res.status(500).json({ 
        error: 'Failed to calculate recipe cost' 
      });
    }
  }
}

// Export singleton instance
export default new RecipeController();