import { Router } from 'express';
import recipeController from '../controllers/recipe.controller';
import { authMiddleware } from '../middleware/mock-auth.middleware';

const router = Router();

/**
 * Recipe management routes
 */

// Apply authentication middleware to all recipe routes
router.use(authMiddleware);

// Recipe CRUD operations
router.post('/', recipeController.createRecipe);
router.get('/', recipeController.searchRecipes);
router.get('/:id', recipeController.getRecipe);
router.put('/:id', recipeController.updateRecipe);
router.delete('/:id', recipeController.deleteRecipe);

// Recipe ingredients management
router.put('/:id/ingredients', recipeController.updateRecipeIngredients);

// Recipe scaling
router.get('/:id/scale', recipeController.scaleRecipe);

// Recipe cost calculation
router.get('/:id/cost', recipeController.calculateCost);

export default router;