import { Pool } from 'pg';
import { RecipeModel } from '../models/recipe.model';
import { CreateRecipeRequest, UpdateRecipeRequest, UpdateRecipeIngredientsRequest } from '@bakery-crm-erp/shared';
import { mockPool, mockClient } from './setup';

// Mock the database pool
jest.mock('pg', () => {
  const mockPool = {
    connect: jest.fn().mockResolvedValue(mockClient)
  };
  return { Pool: jest.fn(() => mockPool) };
});

describe('RecipeModel', () => {
  let recipeModel: RecipeModel;
  const tenantId = '123e4567-e89b-12d3-a456-426614174000';
  
  beforeEach(() => {
    jest.clearAllMocks();
    recipeModel = new RecipeModel(new Pool());
  });
  
  describe('createRecipe', () => {
    it('should create a recipe with ingredients', async () => {
      // Mock database responses
      mockClient.query
        // Begin transaction
        .mockResolvedValueOnce({ rows: [] })
        // Set tenant context
        .mockResolvedValueOnce({ rows: [] })
        // Insert recipe
        .mockResolvedValueOnce({ 
          rows: [{ 
            id: '123e4567-e89b-12d3-a456-426614174001',
            tenant_id: tenantId,
            name: 'Chocolate Cake',
            description: 'Delicious chocolate cake',
            instructions: JSON.stringify(['Mix ingredients', 'Bake at 350F']),
            yield: 8,
            prep_time_minutes: 45,
            cost_per_unit: 0,
            allergens: JSON.stringify([]),
            category: 'Desserts',
            tags: JSON.stringify(['chocolate', 'cake']),
            created_at: new Date(),
            updated_at: new Date()
          }] 
        })
        // Get inventory item 1
        .mockResolvedValueOnce({ 
          rows: [{ 
            id: '123e4567-e89b-12d3-a456-426614174002',
            name: 'Flour',
            unit_cost: 0.5,
            allergens: [{ name: 'gluten', severity: 'moderate' }]
          }] 
        })
        // Insert ingredient 1
        .mockResolvedValueOnce({ rows: [{ id: '123e4567-e89b-12d3-a456-426614174003' }] })
        // Get inventory item 2
        .mockResolvedValueOnce({ 
          rows: [{ 
            id: '123e4567-e89b-12d3-a456-426614174004',
            name: 'Sugar',
            unit_cost: 0.3,
            allergens: []
          }] 
        })
        // Insert ingredient 2
        .mockResolvedValueOnce({ rows: [{ id: '123e4567-e89b-12d3-a456-426614174005' }] })
        // Get recipe yield
        .mockResolvedValueOnce({ rows: [{ yield: 8 }] })
        // Update recipe with cost and allergens
        .mockResolvedValueOnce({ rows: [] })
        // Get updated recipe
        .mockResolvedValueOnce({ 
          rows: [{ 
            id: '123e4567-e89b-12d3-a456-426614174001',
            tenant_id: tenantId,
            name: 'Chocolate Cake',
            description: 'Delicious chocolate cake',
            instructions: JSON.stringify(['Mix ingredients', 'Bake at 350F']),
            yield: 8,
            prep_time_minutes: 45,
            cost_per_unit: 1.25,
            allergens: JSON.stringify([{ name: 'gluten', severity: 'moderate' }]),
            category: 'Desserts',
            tags: JSON.stringify(['chocolate', 'cake']),
            created_at: new Date(),
            updated_at: new Date()
          }] 
        })
        // Commit transaction
        .mockResolvedValueOnce({ rows: [] });
      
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
      
      const result = await recipeModel.createRecipe(createRecipeData);
      
      expect(result).toBeDefined();
      expect(result.id).toBe('123e4567-e89b-12d3-a456-426614174001');
      expect(result.name).toBe('Chocolate Cake');
      expect(result.ingredients).toHaveLength(2);
      expect(result.allergens).toHaveLength(1);
      expect(result.allergens[0].name).toBe('gluten');
      expect(mockClient.query).toHaveBeenCalledTimes(11);
      expect(mockClient.release).toHaveBeenCalled();
    });
  });
  
  describe('updateRecipe', () => {
    it('should update a recipe', async () => {
      // Mock database responses
      mockClient.query
        // Set tenant context
        .mockResolvedValueOnce({ rows: [] })
        // Get current recipe
        .mockResolvedValueOnce({ 
          rows: [{ 
            id: '123e4567-e89b-12d3-a456-426614174001',
            tenant_id: tenantId,
            name: 'Chocolate Cake',
            description: 'Delicious chocolate cake',
            instructions: JSON.stringify(['Mix ingredients', 'Bake at 350F']),
            yield: 8,
            prep_time_minutes: 45,
            cost_per_unit: 1.25,
            allergens: JSON.stringify([{ name: 'gluten', severity: 'moderate' }]),
            category: 'Desserts',
            tags: JSON.stringify(['chocolate', 'cake']),
            created_at: new Date(),
            updated_at: new Date()
          }] 
        })
        // Update recipe
        .mockResolvedValueOnce({ 
          rows: [{ 
            id: '123e4567-e89b-12d3-a456-426614174001',
            tenant_id: tenantId,
            name: 'Double Chocolate Cake',
            description: 'Delicious double chocolate cake',
            instructions: JSON.stringify(['Mix ingredients', 'Bake at 350F', 'Add frosting']),
            yield: 10,
            prep_time_minutes: 60,
            cost_per_unit: 1.25,
            allergens: JSON.stringify([{ name: 'gluten', severity: 'moderate' }]),
            category: 'Desserts',
            tags: JSON.stringify(['chocolate', 'cake', 'frosting']),
            created_at: new Date(),
            updated_at: new Date()
          }] 
        })
        // Get recipe ingredients
        .mockResolvedValueOnce({ 
          rows: [
            { 
              id: '123e4567-e89b-12d3-a456-426614174003',
              inventory_item_id: '123e4567-e89b-12d3-a456-426614174002',
              name: 'Flour',
              quantity: 2,
              unit: 'cups',
              unit_cost: 0.5,
              allergens: [{ name: 'gluten', severity: 'moderate' }]
            },
            { 
              id: '123e4567-e89b-12d3-a456-426614174005',
              inventory_item_id: '123e4567-e89b-12d3-a456-426614174004',
              name: 'Sugar',
              quantity: 1,
              unit: 'cups',
              unit_cost: 0.3,
              allergens: []
            }
          ] 
        });
      
      const updateRecipeData: UpdateRecipeRequest = {
        name: 'Double Chocolate Cake',
        description: 'Delicious double chocolate cake',
        instructions: ['Mix ingredients', 'Bake at 350F', 'Add frosting'],
        yield: 10,
        prepTimeMinutes: 60,
        tags: ['chocolate', 'cake', 'frosting']
      };
      
      const result = await recipeModel.updateRecipe('123e4567-e89b-12d3-a456-426614174001', updateRecipeData, tenantId);
      
      expect(result).toBeDefined();
      expect(result.name).toBe('Double Chocolate Cake');
      expect(result.yield).toBe(10);
      expect(result.prepTimeMinutes).toBe(60);
      expect(result.ingredients).toHaveLength(2);
      expect(mockClient.query).toHaveBeenCalledTimes(4);
      expect(mockClient.release).toHaveBeenCalled();
    });
  });
  
  describe('updateRecipeIngredients', () => {
    it('should update recipe ingredients', async () => {
      // Mock database responses
      mockClient.query
        // Begin transaction
        .mockResolvedValueOnce({ rows: [] })
        // Set tenant context
        .mockResolvedValueOnce({ rows: [] })
        // Verify recipe exists
        .mockResolvedValueOnce({ rows: [{ id: '123e4567-e89b-12d3-a456-426614174001' }] })
        // Delete existing ingredients
        .mockResolvedValueOnce({ rows: [] })
        // Get inventory item 1
        .mockResolvedValueOnce({ 
          rows: [{ 
            id: '123e4567-e89b-12d3-a456-426614174002',
            name: 'Flour',
            unit_cost: 0.5,
            allergens: [{ name: 'gluten', severity: 'moderate' }]
          }] 
        })
        // Insert ingredient 1
        .mockResolvedValueOnce({ rows: [{ id: '123e4567-e89b-12d3-a456-426614174003' }] })
        // Get inventory item 2
        .mockResolvedValueOnce({ 
          rows: [{ 
            id: '123e4567-e89b-12d3-a456-426614174004',
            name: 'Sugar',
            unit_cost: 0.3,
            allergens: []
          }] 
        })
        // Insert ingredient 2
        .mockResolvedValueOnce({ rows: [{ id: '123e4567-e89b-12d3-a456-426614174005' }] })
        // Get inventory item 3
        .mockResolvedValueOnce({ 
          rows: [{ 
            id: '123e4567-e89b-12d3-a456-426614174006',
            name: 'Chocolate',
            unit_cost: 1.2,
            allergens: [{ name: 'dairy', severity: 'moderate' }]
          }] 
        })
        // Insert ingredient 3
        .mockResolvedValueOnce({ rows: [{ id: '123e4567-e89b-12d3-a456-426614174007' }] })
        // Get recipe yield
        .mockResolvedValueOnce({ rows: [{ yield: 10 }] })
        // Update recipe with cost and allergens
        .mockResolvedValueOnce({ rows: [] })
        // Get updated recipe
        .mockResolvedValueOnce({ 
          rows: [{ 
            id: '123e4567-e89b-12d3-a456-426614174001',
            tenant_id: tenantId,
            name: 'Double Chocolate Cake',
            description: 'Delicious double chocolate cake',
            instructions: JSON.stringify(['Mix ingredients', 'Bake at 350F', 'Add frosting']),
            yield: 10,
            prep_time_minutes: 60,
            cost_per_unit: 1.5,
            allergens: JSON.stringify([
              { name: 'gluten', severity: 'moderate' },
              { name: 'dairy', severity: 'moderate' }
            ]),
            category: 'Desserts',
            tags: JSON.stringify(['chocolate', 'cake', 'frosting']),
            created_at: new Date(),
            updated_at: new Date()
          }] 
        })
        // Commit transaction
        .mockResolvedValueOnce({ rows: [] });
      
      const updateIngredientsData: UpdateRecipeIngredientsRequest = {
        ingredients: [
          { inventoryItemId: '123e4567-e89b-12d3-a456-426614174002', quantity: 2, unit: 'cups' },
          { inventoryItemId: '123e4567-e89b-12d3-a456-426614174004', quantity: 1, unit: 'cups' },
          { inventoryItemId: '123e4567-e89b-12d3-a456-426614174006', quantity: 0.5, unit: 'cups' }
        ]
      };
      
      const result = await recipeModel.updateRecipeIngredients('123e4567-e89b-12d3-a456-426614174001', updateIngredientsData, tenantId);
      
      expect(result).toBeDefined();
      expect(result.ingredients).toHaveLength(3);
      expect(result.allergens).toHaveLength(2);
      expect(result.allergens[0].name).toBe('gluten');
      expect(result.allergens[1].name).toBe('dairy');
      expect(mockClient.query).toHaveBeenCalledTimes(15);
      expect(mockClient.release).toHaveBeenCalled();
    });
  });
  
  describe('getRecipeWithIngredients', () => {
    it('should get a recipe with ingredients', async () => {
      // Mock database responses
      mockClient.query
        // Set tenant context
        .mockResolvedValueOnce({ rows: [] })
        // Get recipe
        .mockResolvedValueOnce({ 
          rows: [{ 
            id: '123e4567-e89b-12d3-a456-426614174001',
            tenant_id: tenantId,
            name: 'Chocolate Cake',
            description: 'Delicious chocolate cake',
            instructions: JSON.stringify(['Mix ingredients', 'Bake at 350F']),
            yield: 8,
            prep_time_minutes: 45,
            cost_per_unit: 1.25,
            allergens: JSON.stringify([{ name: 'gluten', severity: 'moderate' }]),
            category: 'Desserts',
            tags: JSON.stringify(['chocolate', 'cake']),
            created_at: new Date(),
            updated_at: new Date()
          }] 
        })
        // Set tenant context again
        .mockResolvedValueOnce({ rows: [] })
        // Get recipe ingredients
        .mockResolvedValueOnce({ 
          rows: [
            { 
              id: '123e4567-e89b-12d3-a456-426614174003',
              inventory_item_id: '123e4567-e89b-12d3-a456-426614174002',
              name: 'Flour',
              quantity: 2,
              unit: 'cups',
              unit_cost: 0.5,
              allergens: [{ name: 'gluten', severity: 'moderate' }]
            },
            { 
              id: '123e4567-e89b-12d3-a456-426614174005',
              inventory_item_id: '123e4567-e89b-12d3-a456-426614174004',
              name: 'Sugar',
              quantity: 1,
              unit: 'cups',
              unit_cost: 0.3,
              allergens: []
            }
          ] 
        });
      
      const result = await recipeModel.getRecipeWithIngredients('123e4567-e89b-12d3-a456-426614174001', tenantId);
      
      expect(result).toBeDefined();
      expect(result?.name).toBe('Chocolate Cake');
      expect(result?.ingredients).toHaveLength(2);
      expect(result?.ingredients[0].name).toBe('Flour');
      expect(result?.ingredients[1].name).toBe('Sugar');
      expect(mockClient.query).toHaveBeenCalledTimes(4);
      expect(mockClient.release).toHaveBeenCalled();
    });
  });
  
  describe('scaleRecipe', () => {
    it('should scale a recipe by a factor', async () => {
      // Mock database responses
      mockClient.query
        // Set tenant context
        .mockResolvedValueOnce({ rows: [] })
        // Get recipe
        .mockResolvedValueOnce({ 
          rows: [{ 
            id: '123e4567-e89b-12d3-a456-426614174001',
            tenant_id: tenantId,
            name: 'Chocolate Cake',
            description: 'Delicious chocolate cake',
            instructions: JSON.stringify(['Mix ingredients', 'Bake at 350F']),
            yield: 8,
            prep_time_minutes: 45,
            cost_per_unit: 1.25,
            allergens: JSON.stringify([{ name: 'gluten', severity: 'moderate' }]),
            category: 'Desserts',
            tags: JSON.stringify(['chocolate', 'cake']),
            created_at: new Date(),
            updated_at: new Date()
          }] 
        })
        // Set tenant context again
        .mockResolvedValueOnce({ rows: [] })
        // Get recipe ingredients
        .mockResolvedValueOnce({ 
          rows: [
            { 
              id: '123e4567-e89b-12d3-a456-426614174003',
              inventory_item_id: '123e4567-e89b-12d3-a456-426614174002',
              name: 'Flour',
              quantity: 2,
              unit: 'cups',
              unit_cost: 0.5,
              allergens: [{ name: 'gluten', severity: 'moderate' }]
            },
            { 
              id: '123e4567-e89b-12d3-a456-426614174005',
              inventory_item_id: '123e4567-e89b-12d3-a456-426614174004',
              name: 'Sugar',
              quantity: 1,
              unit: 'cups',
              unit_cost: 0.3,
              allergens: []
            }
          ] 
        });
      
      const result = await recipeModel.scaleRecipe('123e4567-e89b-12d3-a456-426614174001', 2, tenantId);
      
      expect(result).toBeDefined();
      expect(result.scaleFactor).toBe(2);
      expect(result.scaledYield).toBe(16);
      expect(result.scaledIngredients).toHaveLength(2);
      expect(result.scaledIngredients[0].originalQuantity).toBe(2);
      expect(result.scaledIngredients[0].scaledQuantity).toBe(4);
      expect(result.scaledIngredients[1].originalQuantity).toBe(1);
      expect(result.scaledIngredients[1].scaledQuantity).toBe(2);
      expect(mockClient.query).toHaveBeenCalledTimes(4);
      expect(mockClient.release).toHaveBeenCalled();
    });
  });
  
  describe('calculateCost', () => {
    it('should calculate cost breakdown for a recipe', async () => {
      // Mock database responses
      mockClient.query
        // Set tenant context
        .mockResolvedValueOnce({ rows: [] })
        // Get recipe
        .mockResolvedValueOnce({ 
          rows: [{ 
            id: '123e4567-e89b-12d3-a456-426614174001',
            tenant_id: tenantId,
            name: 'Chocolate Cake',
            description: 'Delicious chocolate cake',
            instructions: JSON.stringify(['Mix ingredients', 'Bake at 350F']),
            yield: 8,
            prep_time_minutes: 45,
            cost_per_unit: 1.25,
            allergens: JSON.stringify([{ name: 'gluten', severity: 'moderate' }]),
            category: 'Desserts',
            tags: JSON.stringify(['chocolate', 'cake']),
            created_at: new Date(),
            updated_at: new Date()
          }] 
        })
        // Set tenant context again
        .mockResolvedValueOnce({ rows: [] })
        // Get recipe ingredients
        .mockResolvedValueOnce({ 
          rows: [
            { 
              id: '123e4567-e89b-12d3-a456-426614174003',
              inventory_item_id: '123e4567-e89b-12d3-a456-426614174002',
              name: 'Flour',
              quantity: 2,
              unit: 'cups',
              unit_cost: 0.5,
              allergens: [{ name: 'gluten', severity: 'moderate' }]
            },
            { 
              id: '123e4567-e89b-12d3-a456-426614174005',
              inventory_item_id: '123e4567-e89b-12d3-a456-426614174004',
              name: 'Sugar',
              quantity: 1,
              unit: 'cups',
              unit_cost: 0.3,
              allergens: []
            }
          ] 
        });
      
      const result = await recipeModel.calculateCost('123e4567-e89b-12d3-a456-426614174001', tenantId);
      
      expect(result).toBeDefined();
      expect(result.recipeName).toBe('Chocolate Cake');
      expect(result.totalCost).toBe(1.3);
      expect(result.costPerUnit).toBe(1.25);
      expect(result.yield).toBe(8);
      expect(result.ingredients).toHaveLength(2);
      expect(result.ingredients[0].name).toBe('Flour');
      expect(result.ingredients[0].totalCost).toBe(1);
      expect(result.ingredients[0].percentageOfTotal).toBeCloseTo(76.92, 2);
      expect(result.ingredients[1].name).toBe('Sugar');
      expect(result.ingredients[1].totalCost).toBe(0.3);
      expect(result.ingredients[1].percentageOfTotal).toBeCloseTo(23.08, 2);
      expect(result.suggestedPriceRange.min).toBeCloseTo(0.4875, 4);
      expect(result.suggestedPriceRange.max).toBeCloseTo(0.8125, 4);
      expect(mockClient.query).toHaveBeenCalledTimes(4);
      expect(mockClient.release).toHaveBeenCalled();
    });
  });
});