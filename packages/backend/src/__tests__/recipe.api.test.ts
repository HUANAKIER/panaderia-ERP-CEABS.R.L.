import request from 'supertest';
import express from 'express';
import { Recipe, ScaledRecipe, CostBreakdown } from '@bakery-crm-erp/shared';
import recipeController from '../controllers/recipe.controller';
import recipeService from '../services/recipe.service';
import { authMiddleware } from '../middleware/auth.middleware';

// Mock dependencies
jest.mock('../services/recipe.service');
jest.mock('../middleware/auth.middleware', () => ({
  authMiddleware: jest.fn((req, res, next) => {
    req.user = {
      id: '123e4567-e89b-12d3-a456-426614174000',
      tenantId: '123e4567-e89b-12d3-a456-426614174000',
      email: 'test@example.com',
      role: 'owner'
    };
    next();
  })
}));

describe('Recipe API', () => {
  let app: express.Application;
  const tenantId = '123e4567-e89b-12d3-a456-426614174000';
  
  beforeEach(() => {
    jest.clearAllMocks();
    
    app = express();
    app.use(express.json());
    
    // Setup routes
    app.post('/api/recipes', recipeController.createRecipe);
    app.get('/api/recipes', recipeController.searchRecipes);
    app.get('/api/recipes/:id', recipeController.getRecipe);
    app.put('/api/recipes/:id', recipeController.updateRecipe);
    app.delete('/api/recipes/:id', recipeController.deleteRecipe);
    app.put('/api/recipes/:id/ingredients', recipeController.updateRecipeIngredients);
    app.get('/api/recipes/:id/scale', recipeController.scaleRecipe);
    app.get('/api/recipes/:id/cost', recipeController.calculateCost);
  });
  
  describe('POST /api/recipes', () => {
    it('should create a recipe', async () => {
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
      
      const requestBody = {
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
      
      // Mock service
      (recipeService.createRecipe as jest.Mock).mockResolvedValue(mockRecipe);
      
      const response = await request(app)
        .post('/api/recipes')
        .send(requestBody)
        .expect(201);
      
      expect(response.body).toEqual(expect.objectContaining({
        id: mockRecipe.id,
        name: mockRecipe.name
      }));
      
      expect(recipeService.createRecipe).toHaveBeenCalledWith({
        ...requestBody,
        tenantId
      });
    });
    
    it('should return 403 when subscription does not allow recipe feature', async () => {
      const requestBody = {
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
      
      // Mock service
      (recipeService.createRecipe as jest.Mock).mockRejectedValue(
        new Error('Subscription does not include recipe management feature')
      );
      
      const response = await request(app)
        .post('/api/recipes')
        .send(requestBody)
        .expect(403);
      
      expect(response.body).toEqual({
        error: 'Subscription does not include recipe management feature'
      });
    });
  });
  
  describe('GET /api/recipes/:id', () => {
    it('should get a recipe by ID', async () => {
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
      
      // Mock service
      (recipeService.getRecipe as jest.Mock).mockResolvedValue(mockRecipe);
      
      const response = await request(app)
        .get('/api/recipes/123e4567-e89b-12d3-a456-426614174001')
        .expect(200);
      
      expect(response.body).toEqual(expect.objectContaining({
        id: mockRecipe.id,
        name: mockRecipe.name
      }));
      
      expect(recipeService.getRecipe).toHaveBeenCalledWith('123e4567-e89b-12d3-a456-426614174001', tenantId);
    });
    
    it('should return 404 when recipe is not found', async () => {
      // Mock service
      (recipeService.getRecipe as jest.Mock).mockResolvedValue(null);
      
      const response = await request(app)
        .get('/api/recipes/123e4567-e89b-12d3-a456-426614174001')
        .expect(404);
      
      expect(response.body).toEqual({
        error: 'Recipe with ID 123e4567-e89b-12d3-a456-426614174001 not found'
      });
    });
  });
  
  describe('PUT /api/recipes/:id', () => {
    it('should update a recipe', async () => {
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
      
      const requestBody = {
        name: 'Double Chocolate Cake',
        description: 'Delicious double chocolate cake',
        instructions: ['Mix ingredients', 'Bake at 350F', 'Add frosting'],
        yield: 10,
        prepTimeMinutes: 60,
        tags: ['chocolate', 'cake', 'frosting']
      };
      
      // Mock service
      (recipeService.updateRecipe as jest.Mock).mockResolvedValue(mockRecipe);
      
      const response = await request(app)
        .put('/api/recipes/123e4567-e89b-12d3-a456-426614174001')
        .send(requestBody)
        .expect(200);
      
      expect(response.body).toEqual(expect.objectContaining({
        id: mockRecipe.id,
        name: mockRecipe.name
      }));
      
      expect(recipeService.updateRecipe).toHaveBeenCalledWith(
        '123e4567-e89b-12d3-a456-426614174001',
        requestBody,
        tenantId
      );
    });
  });
  
  describe('PUT /api/recipes/:id/ingredients', () => {
    it('should update recipe ingredients', async () => {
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
      
      const requestBody = {
        ingredients: [
          { inventoryItemId: '123e4567-e89b-12d3-a456-426614174002', quantity: 2, unit: 'cups' },
          { inventoryItemId: '123e4567-e89b-12d3-a456-426614174004', quantity: 1, unit: 'cups' },
          { inventoryItemId: '123e4567-e89b-12d3-a456-426614174006', quantity: 0.5, unit: 'cups' }
        ]
      };
      
      // Mock service
      (recipeService.updateRecipeIngredients as jest.Mock).mockResolvedValue(mockRecipe);
      
      const response = await request(app)
        .put('/api/recipes/123e4567-e89b-12d3-a456-426614174001/ingredients')
        .send(requestBody)
        .expect(200);
      
      expect(response.body).toEqual(expect.objectContaining({
        id: mockRecipe.id,
        ingredients: expect.arrayContaining([
          expect.objectContaining({ name: 'Flour' }),
          expect.objectContaining({ name: 'Sugar' }),
          expect.objectContaining({ name: 'Chocolate' })
        ])
      }));
      
      expect(recipeService.updateRecipeIngredients).toHaveBeenCalledWith(
        '123e4567-e89b-12d3-a456-426614174001',
        requestBody,
        tenantId
      );
    });
  });
  
  describe('GET /api/recipes/:id/scale', () => {
    it('should scale a recipe', async () => {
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
      
      // Mock service
      (recipeService.scaleRecipe as jest.Mock).mockResolvedValue(mockScaledRecipe);
      
      const response = await request(app)
        .get('/api/recipes/123e4567-e89b-12d3-a456-426614174001/scale?factor=2')
        .expect(200);
      
      expect(response.body).toEqual(expect.objectContaining({
        scaleFactor: 2,
        scaledYield: 16,
        scaledIngredients: expect.arrayContaining([
          expect.objectContaining({
            name: 'Flour',
            originalQuantity: 2,
            scaledQuantity: 4
          }),
          expect.objectContaining({
            name: 'Sugar',
            originalQuantity: 1,
            scaledQuantity: 2
          })
        ])
      }));
      
      expect(recipeService.scaleRecipe).toHaveBeenCalledWith(
        '123e4567-e89b-12d3-a456-426614174001',
        2,
        tenantId
      );
    });
    
    it('should return 400 when scale factor is invalid', async () => {
      const response = await request(app)
        .get('/api/recipes/123e4567-e89b-12d3-a456-426614174001/scale?factor=0')
        .expect(400);
      
      expect(response.body).toEqual({
        error: 'Scale factor must be a positive number'
      });
      
      expect(recipeService.scaleRecipe).not.toHaveBeenCalled();
    });
  });
  
  describe('GET /api/recipes/:id/cost', () => {
    it('should calculate recipe cost', async () => {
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
      
      // Mock service
      (recipeService.calculateCost as jest.Mock).mockResolvedValue(mockCostBreakdown);
      
      const response = await request(app)
        .get('/api/recipes/123e4567-e89b-12d3-a456-426614174001/cost')
        .expect(200);
      
      expect(response.body).toEqual(expect.objectContaining({
        recipeId: mockCostBreakdown.recipeId,
        recipeName: mockCostBreakdown.recipeName,
        totalCost: mockCostBreakdown.totalCost,
        ingredients: expect.arrayContaining([
          expect.objectContaining({
            name: 'Flour',
            totalCost: 1,
            percentageOfTotal: 76.92
          }),
          expect.objectContaining({
            name: 'Sugar',
            totalCost: 0.3,
            percentageOfTotal: 23.08
          })
        ]),
        suggestedPriceRange: expect.objectContaining({
          min: 0.4875,
          max: 0.8125
        })
      }));
      
      expect(recipeService.calculateCost).toHaveBeenCalledWith(
        '123e4567-e89b-12d3-a456-426614174001',
        tenantId
      );
    });
  });
});