import { RecipeService } from '../services/recipe.service';
import { RecipeModel } from '../models/recipe.model';
import subscriptionService from '../services/subscription.service';
import { 
  CreateRecipeRequest, 
  UpdateRecipeRequest, 
  UpdateRecipeIngredientsRequest,
  Recipe,
  ScaledRecipe,
  CostBreakdown
} from '@bakery-crm-erp/shared';

// Mock dependencies
jest.mock('../models/recipe.model');
jest.mock('../services/subscription.service');
jest.mock('../utils/database', () => ({
  pool: {}
}));

describe('RecipeService', () => {
  let recipeService: RecipeService;
  const tenantId = '123e4567-e89b-12d3-a456-426614174000';
  
  beforeEach(() => {
    jest.clearAllMocks();
    recipeService = new RecipeService();
  });
  
  describe('createRecipe', () => {
    it('should create a recipe when subscription allows', async () => {
      // Mock data
      const mockRecipe: Recipe = {
        id: '123e4567-e89b-12d3-a456-426614174001',
        tenantId,
        name: 'Chocolate Cake',
        description: 'Delicious chocolate cake',
        instructions: ['Mix ingredients', 'Bake at 350F'],
        yield: 8,
        prepTimeMinutes: 45,
        costPerUnit: 1.25,
        allergens: [{ name: 'gluten', severity: 'moderate' }],
        ingredients: [
          {
            id: '123e4567-e89b-12d3-a456-426614174003',
            inventoryItemId: '123e4567-e89b-12d3-a456-426614174002',
            name: 'Flour',
            quantity: 2,
            unit: 'cups',
            cost: 1,
            allergens: [{ name: 'gluten', severity: 'moderate' }]
          },
          {
            id: '123e4567-e89b-12d3-a456-426614174005',
            inventoryItemId: '123e4567-e89b-12d3-a456-426614174004',
            name: 'Sugar',
            quantity: 1,
            unit: 'cups',
            cost: 0.3,
            allergens: []
          }
        ],
        category: 'Desserts',
        tags: ['chocolate', 'cake'],
        createdAt: new Date(),
        updatedAt: new Date()
      };
      
      const createRecipeData: CreateRecipeRequest = {
        tenantId,
        name: 'Chocolate Cake',
        description: 'Delicious chocolate cake',
        instructions: ['Mix ingredients', 'Bake at 350F'],
        yield: 8,
        prepTimeMinutes: 45,
        ingredients: [
          { inventoryItemId: '123e4567-e89b-12d3-a456-426614174002', quantity: 2, unit: 'cups' },
          { inventoryItemId: '123e4567-e89b-12d3-a456-426614174004', quantity: 1, unit: 'cups' }
        ],
        category: 'Desserts',
        tags: ['chocolate', 'cake']
      };
      
      // Mock subscription service
      (subscriptionService.validateFeatureAccess as jest.Mock).mockResolvedValue(true);
      (subscriptionService.checkQuota as jest.Mock).mockResolvedValue({
        allowed: true,
        resource: 'recipes',
        currentUsage: 5,
        limit: 100,
        percentage: 5
      });
      
      // Mock recipe model
      (RecipeModel.prototype.createRecipe as jest.Mock).mockResolvedValue(mockRecipe);
      
      const result = await recipeService.createRecipe(createRecipeData);
      
      expect(result).toEqual(mockRecipe);
      expect(subscriptionService.validateFeatureAccess).toHaveBeenCalledWith(tenantId, 'recipes');
      expect(subscriptionService.checkQuota).toHaveBeenCalledWith(tenantId, 'recipes');
      expect(RecipeModel.prototype.createRecipe).toHaveBeenCalledWith(createRecipeData);
    });
    
    it('should throw error when subscription does not allow recipe feature', async () => {
      // Mock data
      const createRecipeData: CreateRecipeRequest = {
        tenantId,
        name: 'Chocolate Cake',
        description: 'Delicious chocolate cake',
        instructions: ['Mix ingredients', 'Bake at 350F'],
        yield: 8,
        prepTimeMinutes: 45,
        ingredients: [
          { inventoryItemId: '123e4567-e89b-12d3-a456-426614174002', quantity: 2, unit: 'cups' },
          { inventoryItemId: '123e4567-e89b-12d3-a456-426614174004', quantity: 1, unit: 'cups' }
        ],
        category: 'Desserts',
        tags: ['chocolate', 'cake']
      };
      
      // Mock subscription service
      (subscriptionService.validateFeatureAccess as jest.Mock).mockResolvedValue(false);
      
      await expect(recipeService.createRecipe(createRecipeData)).rejects.toThrow(
        'Subscription does not include recipe management feature'
      );
      
      expect(subscriptionService.validateFeatureAccess).toHaveBeenCalledWith(tenantId, 'recipes');
      expect(RecipeModel.prototype.createRecipe).not.toHaveBeenCalled();
    });
    
    it('should throw error when recipe quota is exceeded', async () => {
      // Mock data
      const createRecipeData: CreateRecipeRequest = {
        tenantId,
        name: 'Chocolate Cake',
        description: 'Delicious chocolate cake',
        instructions: ['Mix ingredients', 'Bake at 350F'],
        yield: 8,
        prepTimeMinutes: 45,
        ingredients: [
          { inventoryItemId: '123e4567-e89b-12d3-a456-426614174002', quantity: 2, unit: 'cups' },
          { inventoryItemId: '123e4567-e89b-12d3-a456-426614174004', quantity: 1, unit: 'cups' }
        ],
        category: 'Desserts',
        tags: ['chocolate', 'cake']
      };
      
      // Mock subscription service
      (subscriptionService.validateFeatureAccess as jest.Mock).mockResolvedValue(true);
      (subscriptionService.checkQuota as jest.Mock).mockResolvedValue({
        allowed: false,
        resource: 'recipes',
        currentUsage: 100,
        limit: 100,
        percentage: 100
      });
      
      await expect(recipeService.createRecipe(createRecipeData)).rejects.toThrow(
        'Recipe limit reached: 100/100'
      );
      
      expect(subscriptionService.validateFeatureAccess).toHaveBeenCalledWith(tenantId, 'recipes');
      expect(subscriptionService.checkQuota).toHaveBeenCalledWith(tenantId, 'recipes');
      expect(RecipeModel.prototype.createRecipe).not.toHaveBeenCalled();
    });
  });
  
  describe('updateRecipe', () => {
    it('should update a recipe when subscription allows', async () => {
      // Mock data
      const mockRecipe: Recipe = {
        id: '123e4567-e89b-12d3-a456-426614174001',
        tenantId,
        name: 'Double Chocolate Cake',
        description: 'Delicious double chocolate cake',
        instructions: ['Mix ingredients', 'Bake at 350F', 'Add frosting'],
        yield: 10,
        prepTimeMinutes: 60,
        costPerUnit: 1.25,
        allergens: [{ name: 'gluten', severity: 'moderate' }],
        ingredients: [
          {
            id: '123e4567-e89b-12d3-a456-426614174003',
            inventoryItemId: '123e4567-e89b-12d3-a456-426614174002',
            name: 'Flour',
            quantity: 2,
            unit: 'cups',
            cost: 1,
            allergens: [{ name: 'gluten', severity: 'moderate' }]
          },
          {
            id: '123e4567-e89b-12d3-a456-426614174005',
            inventoryItemId: '123e4567-e89b-12d3-a456-426614174004',
            name: 'Sugar',
            quantity: 1,
            unit: 'cups',
            cost: 0.3,
            allergens: []
          }
        ],
        category: 'Desserts',
        tags: ['chocolate', 'cake', 'frosting'],
        createdAt: new Date(),
        updatedAt: new Date()
      };
      
      const updateRecipeData: UpdateRecipeRequest = {
        name: 'Double Chocolate Cake',
        description: 'Delicious double chocolate cake',
        instructions: ['Mix ingredients', 'Bake at 350F', 'Add frosting'],
        yield: 10,
        prepTimeMinutes: 60,
        tags: ['chocolate', 'cake', 'frosting']
      };
      
      // Mock subscription service
      (subscriptionService.validateFeatureAccess as jest.Mock).mockResolvedValue(true);
      
      // Mock recipe model
      (RecipeModel.prototype.updateRecipe as jest.Mock).mockResolvedValue(mockRecipe);
      
      const result = await recipeService.updateRecipe('123e4567-e89b-12d3-a456-426614174001', updateRecipeData, tenantId);
      
      expect(result).toEqual(mockRecipe);
      expect(subscriptionService.validateFeatureAccess).toHaveBeenCalledWith(tenantId, 'recipes');
      expect(RecipeModel.prototype.updateRecipe).toHaveBeenCalledWith('123e4567-e89b-12d3-a456-426614174001', updateRecipeData, tenantId);
    });
  });
  
  describe('updateRecipeIngredients', () => {
    it('should update recipe ingredients when subscription allows', async () => {
      // Mock data
      const mockRecipe: Recipe = {
        id: '123e4567-e89b-12d3-a456-426614174001',
        tenantId,
        name: 'Chocolate Cake',
        description: 'Delicious chocolate cake',
        instructions: ['Mix ingredients', 'Bake at 350F'],
        yield: 8,
        prepTimeMinutes: 45,
        costPerUnit: 1.5,
        allergens: [
          { name: 'gluten', severity: 'moderate' },
          { name: 'dairy', severity: 'moderate' }
        ],
        ingredients: [
          {
            id: '123e4567-e89b-12d3-a456-426614174003',
            inventoryItemId: '123e4567-e89b-12d3-a456-426614174002',
            name: 'Flour',
            quantity: 2,
            unit: 'cups',
            cost: 1,
            allergens: [{ name: 'gluten', severity: 'moderate' }]
          },
          {
            id: '123e4567-e89b-12d3-a456-426614174005',
            inventoryItemId: '123e4567-e89b-12d3-a456-426614174004',
            name: 'Sugar',
            quantity: 1,
            unit: 'cups',
            cost: 0.3,
            allergens: []
          },
          {
            id: '123e4567-e89b-12d3-a456-426614174007',
            inventoryItemId: '123e4567-e89b-12d3-a456-426614174006',
            name: 'Chocolate',
            quantity: 0.5,
            unit: 'cups',
            cost: 0.6,
            allergens: [{ name: 'dairy', severity: 'moderate' }]
          }
        ],
        category: 'Desserts',
        tags: ['chocolate', 'cake'],
        createdAt: new Date(),
        updatedAt: new Date()
      };
      
      const updateIngredientsData: UpdateRecipeIngredientsRequest = {
        ingredients: [
          { inventoryItemId: '123e4567-e89b-12d3-a456-426614174002', quantity: 2, unit: 'cups' },
          { inventoryItemId: '123e4567-e89b-12d3-a456-426614174004', quantity: 1, unit: 'cups' },
          { inventoryItemId: '123e4567-e89b-12d3-a456-426614174006', quantity: 0.5, unit: 'cups' }
        ]
      };
      
      // Mock subscription service
      (subscriptionService.validateFeatureAccess as jest.Mock).mockResolvedValue(true);
      
      // Mock recipe model
      (RecipeModel.prototype.updateRecipeIngredients as jest.Mock).mockResolvedValue(mockRecipe);
      
      const result = await recipeService.updateRecipeIngredients('123e4567-e89b-12d3-a456-426614174001', updateIngredientsData, tenantId);
      
      expect(result).toEqual(mockRecipe);
      expect(subscriptionService.validateFeatureAccess).toHaveBeenCalledWith(tenantId, 'recipes');
      expect(RecipeModel.prototype.updateRecipeIngredients).toHaveBeenCalledWith('123e4567-e89b-12d3-a456-426614174001', updateIngredientsData, tenantId);
    });
  });
  
  describe('getRecipe', () => {
    it('should get a recipe when subscription allows', async () => {
      // Mock data
      const mockRecipe: Recipe = {
        id: '123e4567-e89b-12d3-a456-426614174001',
        tenantId,
        name: 'Chocolate Cake',
        description: 'Delicious chocolate cake',
        instructions: ['Mix ingredients', 'Bake at 350F'],
        yield: 8,
        prepTimeMinutes: 45,
        costPerUnit: 1.25,
        allergens: [{ name: 'gluten', severity: 'moderate' }],
        ingredients: [
          {
            id: '123e4567-e89b-12d3-a456-426614174003',
            inventoryItemId: '123e4567-e89b-12d3-a456-426614174002',
            name: 'Flour',
            quantity: 2,
            unit: 'cups',
            cost: 1,
            allergens: [{ name: 'gluten', severity: 'moderate' }]
          },
          {
            id: '123e4567-e89b-12d3-a456-426614174005',
            inventoryItemId: '123e4567-e89b-12d3-a456-426614174004',
            name: 'Sugar',
            quantity: 1,
            unit: 'cups',
            cost: 0.3,
            allergens: []
          }
        ],
        category: 'Desserts',
        tags: ['chocolate', 'cake'],
        createdAt: new Date(),
        updatedAt: new Date()
      };
      
      // Mock subscription service
      (subscriptionService.validateFeatureAccess as jest.Mock).mockResolvedValue(true);
      
      // Mock recipe model
      (RecipeModel.prototype.getRecipeWithIngredients as jest.Mock).mockResolvedValue(mockRecipe);
      
      const result = await recipeService.getRecipe('123e4567-e89b-12d3-a456-426614174001', tenantId);
      
      expect(result).toEqual(mockRecipe);
      expect(subscriptionService.validateFeatureAccess).toHaveBeenCalledWith(tenantId, 'recipes');
      expect(RecipeModel.prototype.getRecipeWithIngredients).toHaveBeenCalledWith('123e4567-e89b-12d3-a456-426614174001', tenantId);
    });
  });
  
  describe('scaleRecipe', () => {
    it('should scale a recipe when subscription allows', async () => {
      // Mock data
      const mockRecipe: Recipe = {
        id: '123e4567-e89b-12d3-a456-426614174001',
        tenantId,
        name: 'Chocolate Cake',
        description: 'Delicious chocolate cake',
        instructions: ['Mix ingredients', 'Bake at 350F'],
        yield: 8,
        prepTimeMinutes: 45,
        costPerUnit: 1.25,
        allergens: [{ name: 'gluten', severity: 'moderate' }],
        ingredients: [
          {
            id: '123e4567-e89b-12d3-a456-426614174003',
            inventoryItemId: '123e4567-e89b-12d3-a456-426614174002',
            name: 'Flour',
            quantity: 2,
            unit: 'cups',
            cost: 1,
            allergens: [{ name: 'gluten', severity: 'moderate' }]
          },
          {
            id: '123e4567-e89b-12d3-a456-426614174005',
            inventoryItemId: '123e4567-e89b-12d3-a456-426614174004',
            name: 'Sugar',
            quantity: 1,
            unit: 'cups',
            cost: 0.3,
            allergens: []
          }
        ],
        category: 'Desserts',
        tags: ['chocolate', 'cake'],
        createdAt: new Date(),
        updatedAt: new Date()
      };
      
      const mockScaledRecipe: ScaledRecipe = {
        originalRecipe: mockRecipe,
        scaleFactor: 2,
        scaledYield: 16,
        scaledIngredients: [
          {
            id: '123e4567-e89b-12d3-a456-426614174003',
            inventoryItemId: '123e4567-e89b-12d3-a456-426614174002',
            name: 'Flour',
            originalQuantity: 2,
            scaledQuantity: 4,
            unit: 'cups',
            cost: 2
          },
          {
            id: '123e4567-e89b-12d3-a456-426614174005',
            inventoryItemId: '123e4567-e89b-12d3-a456-426614174004',
            name: 'Sugar',
            originalQuantity: 1,
            scaledQuantity: 2,
            unit: 'cups',
            cost: 0.6
          }
        ],
        scaledCostPerUnit: 1.25
      };
      
      // Mock subscription service
      (subscriptionService.validateFeatureAccess as jest.Mock).mockResolvedValue(true);
      
      // Mock recipe model
      (RecipeModel.prototype.scaleRecipe as jest.Mock).mockResolvedValue(mockScaledRecipe);
      
      const result = await recipeService.scaleRecipe('123e4567-e89b-12d3-a456-426614174001', 2, tenantId);
      
      expect(result).toEqual(mockScaledRecipe);
      expect(subscriptionService.validateFeatureAccess).toHaveBeenCalledWith(tenantId, 'recipes');
      expect(RecipeModel.prototype.scaleRecipe).toHaveBeenCalledWith('123e4567-e89b-12d3-a456-426614174001', 2, tenantId);
    });
    
    it('should throw error when scale factor is invalid', async () => {
      // Mock subscription service
      (subscriptionService.validateFeatureAccess as jest.Mock).mockResolvedValue(true);
      
      await expect(recipeService.scaleRecipe('123e4567-e89b-12d3-a456-426614174001', 0, tenantId)).rejects.toThrow(
        'Scale factor must be greater than zero'
      );
      
      expect(subscriptionService.validateFeatureAccess).toHaveBeenCalledWith(tenantId, 'recipes');
      expect(RecipeModel.prototype.scaleRecipe).not.toHaveBeenCalled();
    });
  });
  
  describe('calculateCost', () => {
    it('should calculate recipe cost when subscription allows', async () => {
      // Mock data
      const mockCostBreakdown: CostBreakdown = {
        recipeId: '123e4567-e89b-12d3-a456-426614174001',
        recipeName: 'Chocolate Cake',
        totalCost: 1.3,
        costPerUnit: 1.25,
        yield: 8,
        ingredients: [
          {
            id: '123e4567-e89b-12d3-a456-426614174003',
            name: 'Flour',
            quantity: 2,
            unit: 'cups',
            unitCost: 0.5,
            totalCost: 1,
            percentageOfTotal: 76.92
          },
          {
            id: '123e4567-e89b-12d3-a456-426614174005',
            name: 'Sugar',
            quantity: 1,
            unit: 'cups',
            unitCost: 0.3,
            totalCost: 0.3,
            percentageOfTotal: 23.08
          }
        ],
        suggestedPriceRange: {
          min: 0.4875,
          max: 0.8125
        }
      };
      
      // Mock subscription service
      (subscriptionService.validateFeatureAccess as jest.Mock).mockResolvedValue(true);
      
      // Mock recipe model
      (RecipeModel.prototype.calculateCost as jest.Mock).mockResolvedValue(mockCostBreakdown);
      
      const result = await recipeService.calculateCost('123e4567-e89b-12d3-a456-426614174001', tenantId);
      
      expect(result).toEqual(mockCostBreakdown);
      expect(subscriptionService.validateFeatureAccess).toHaveBeenCalledWith(tenantId, 'recipes');
      expect(RecipeModel.prototype.calculateCost).toHaveBeenCalledWith('123e4567-e89b-12d3-a456-426614174001', tenantId);
    });
  });
});