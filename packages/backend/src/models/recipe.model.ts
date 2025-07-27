import { Pool } from 'pg';
import { 
  Recipe, 
  CreateRecipeRequest, 
  UpdateRecipeRequest,
  RecipeSearchParams,
  RecipeIngredient,
  UpdateRecipeIngredientsRequest,
  PaginatedResponse,
  ScaledRecipe,
  ScaledIngredient,
  CostBreakdown,
  IngredientCost
} from '@bakery-crm-erp/shared';
import { BaseModel } from './base.model';
import { createLogger } from '../utils/logger';

const logger = createLogger('RecipeModel');

/**
 * Recipe model for recipe management functionality
 */
export class RecipeModel extends BaseModel<Recipe> {
  constructor(pool: Pool) {
    super('recipes', pool);
  }
  
  /**
   * Create a new recipe with ingredients
   * @param data Recipe creation data
   * @returns Created recipe
   */
  async createRecipe(data: CreateRecipeRequest): Promise<Recipe> {
    try {
      return await this.transaction(async (client) => {
        // Create recipe first
        const recipeData: Partial<Recipe> = {
          tenantId: data.tenantId,
          name: data.name,
          description: data.description || null,
          instructions: data.instructions,
          yield: data.yield,
          prepTimeMinutes: data.prepTimeMinutes,
          costPerUnit: 0, // Will be calculated after ingredients are added
          allergens: [], // Will be populated after ingredients are added
          category: data.category || null,
          tags: data.tags || []
        };
        
        // Insert recipe
        const recipeResult = await client.query(
          `INSERT INTO recipes (
            tenant_id, name, description, instructions, yield, 
            prep_time_minutes, cost_per_unit, allergens, category, tags
          ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
          RETURNING *`,
          [
            data.tenantId,
            data.name,
            data.description || null,
            JSON.stringify(data.instructions),
            data.yield,
            data.prepTimeMinutes,
            0, // Initial cost per unit
            JSON.stringify([]), // Initial allergens
            data.category || null,
            JSON.stringify(data.tags || [])
          ]
        );
        
        const recipeId = recipeResult.rows[0].id;
        
        // Add ingredients
        const ingredients: RecipeIngredient[] = [];
        let totalCost = 0;
        const allergens = new Set<string>();
        
        for (const ingredient of data.ingredients) {
          // Get inventory item details
          const inventoryItemResult = await client.query(
            `SELECT id, name, unit_cost, allergens FROM inventory_items 
             WHERE id = $1 AND tenant_id = $2`,
            [ingredient.inventoryItemId, data.tenantId]
          );
          
          if (inventoryItemResult.rows.length === 0) {
            throw new Error(`Inventory item with ID ${ingredient.inventoryItemId} not found`);
          }
          
          const inventoryItem = inventoryItemResult.rows[0];
          const itemCost = parseFloat(inventoryItem.unit_cost) * ingredient.quantity;
          totalCost += itemCost;
          
          // Add ingredient allergens to the set
          const itemAllergens = inventoryItem.allergens || [];
          itemAllergens.forEach((allergen: any) => {
            allergens.add(allergen.name);
          });
          
          // Insert recipe ingredient
          const ingredientResult = await client.query(
            `INSERT INTO recipe_ingredients (
              recipe_id, inventory_item_id, quantity, unit
            ) VALUES ($1, $2, $3, $4)
            RETURNING id`,
            [recipeId, ingredient.inventoryItemId, ingredient.quantity, ingredient.unit]
          );
          
          ingredients.push({
            id: ingredientResult.rows[0].id,
            inventoryItemId: ingredient.inventoryItemId,
            name: inventoryItem.name,
            quantity: ingredient.quantity,
            unit: ingredient.unit,
            cost: itemCost,
            allergens: itemAllergens
          });
        }
        
        // Calculate cost per unit
        const costPerUnit = data.yield > 0 ? totalCost / data.yield : totalCost;
        
        // Convert allergens set to array of objects
        const allergensArray = Array.from(allergens).map(name => ({
          name,
          severity: 'moderate' // Default severity
        }));
        
        // Update recipe with calculated cost and allergens
        await client.query(
          `UPDATE recipes 
           SET cost_per_unit = $1, allergens = $2
           WHERE id = $3`,
          [costPerUnit, JSON.stringify(allergensArray), recipeId]
        );
        
        // Get the complete recipe
        const updatedRecipeResult = await client.query(
          `SELECT * FROM recipes WHERE id = $1`,
          [recipeId]
        );
        
        const recipe = this.mapRowToEntity(updatedRecipeResult.rows[0]);
        recipe.ingredients = ingredients;
        
        return recipe;
      }, data.tenantId);
    } catch (error) {
      logger.error('Error creating recipe', { error, name: data.name, tenantId: data.tenantId });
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
  async updateRecipe(id: string, data: UpdateRecipeRequest, tenantId: string): Promise<Recipe> {
    try {
      // Get current recipe
      const currentRecipe = await this.findById(id, tenantId);
      
      if (!currentRecipe) {
        throw new Error(`Recipe with ID ${id} not found in tenant ${tenantId}`);
      }
      
      // Prepare update data
      const updateData: Partial<Recipe> = {};
      
      if (data.name !== undefined) updateData.name = data.name;
      if (data.description !== undefined) updateData.description = data.description;
      if (data.instructions !== undefined) updateData.instructions = data.instructions;
      if (data.yield !== undefined) updateData.yield = data.yield;
      if (data.prepTimeMinutes !== undefined) updateData.prepTimeMinutes = data.prepTimeMinutes;
      if (data.category !== undefined) updateData.category = data.category;
      if (data.tags !== undefined) updateData.tags = data.tags;
      if (data.imageUrl !== undefined) updateData.imageUrl = data.imageUrl;
      
      // Update recipe
      const updatedRecipe = await this.update(id, updateData, tenantId);
      
      // Get ingredients
      const ingredients = await this.getRecipeIngredients(id, tenantId);
      updatedRecipe.ingredients = ingredients;
      
      return updatedRecipe;
    } catch (error) {
      logger.error('Error updating recipe', { error, id, tenantId });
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
      return await this.transaction(async (client) => {
        // Verify recipe exists and belongs to tenant
        const recipeCheck = await client.query(
          'SELECT id FROM recipes WHERE id = $1 AND tenant_id = $2',
          [id, tenantId]
        );
        
        if (recipeCheck.rows.length === 0) {
          throw new Error(`Recipe with ID ${id} not found in tenant ${tenantId}`);
        }
        
        // Delete existing ingredients
        await client.query(
          'DELETE FROM recipe_ingredients WHERE recipe_id = $1',
          [id]
        );
        
        // Add new ingredients
        const ingredients: RecipeIngredient[] = [];
        let totalCost = 0;
        const allergens = new Set<string>();
        
        for (const ingredient of data.ingredients) {
          // Get inventory item details
          const inventoryItemResult = await client.query(
            `SELECT id, name, unit_cost, allergens FROM inventory_items 
             WHERE id = $1 AND tenant_id = $2`,
            [ingredient.inventoryItemId, tenantId]
          );
          
          if (inventoryItemResult.rows.length === 0) {
            throw new Error(`Inventory item with ID ${ingredient.inventoryItemId} not found`);
          }
          
          const inventoryItem = inventoryItemResult.rows[0];
          const itemCost = parseFloat(inventoryItem.unit_cost) * ingredient.quantity;
          totalCost += itemCost;
          
          // Add ingredient allergens to the set
          const itemAllergens = inventoryItem.allergens || [];
          itemAllergens.forEach((allergen: any) => {
            allergens.add(allergen.name);
          });
          
          // Insert recipe ingredient
          const ingredientResult = await client.query(
            `INSERT INTO recipe_ingredients (
              recipe_id, inventory_item_id, quantity, unit
            ) VALUES ($1, $2, $3, $4)
            RETURNING id`,
            [id, ingredient.inventoryItemId, ingredient.quantity, ingredient.unit]
          );
          
          ingredients.push({
            id: ingredientResult.rows[0].id,
            inventoryItemId: ingredient.inventoryItemId,
            name: inventoryItem.name,
            quantity: ingredient.quantity,
            unit: ingredient.unit,
            cost: itemCost,
            allergens: itemAllergens
          });
        }
        
        // Get recipe yield
        const recipeResult = await client.query(
          'SELECT yield FROM recipes WHERE id = $1',
          [id]
        );
        
        const yield_ = recipeResult.rows[0].yield;
        
        // Calculate cost per unit
        const costPerUnit = yield_ > 0 ? totalCost / yield_ : totalCost;
        
        // Convert allergens set to array of objects
        const allergensArray = Array.from(allergens).map(name => ({
          name,
          severity: 'moderate' // Default severity
        }));
        
        // Update recipe with calculated cost and allergens
        await client.query(
          `UPDATE recipes 
           SET cost_per_unit = $1, allergens = $2
           WHERE id = $3`,
          [costPerUnit, JSON.stringify(allergensArray), id]
        );
        
        // Get the complete recipe
        const updatedRecipeResult = await client.query(
          `SELECT * FROM recipes WHERE id = $1`,
          [id]
        );
        
        const recipe = this.mapRowToEntity(updatedRecipeResult.rows[0]);
        recipe.ingredients = ingredients;
        
        return recipe;
      }, tenantId);
    } catch (error) {
      logger.error('Error updating recipe ingredients', { error, id, tenantId });
      throw error;
    }
  }
  
  /**
   * Get recipe ingredients
   * @param recipeId Recipe ID
   * @param tenantId Tenant ID
   * @returns Array of recipe ingredients
   */
  async getRecipeIngredients(recipeId: string, tenantId: string): Promise<RecipeIngredient[]> {
    try {
      const client = await this.pool.connect();
      
      try {
        // Set tenant context
        await client.query('SET LOCAL app.current_tenant_id TO $1', [tenantId]);
        
        const result = await client.query(
          `SELECT 
            ri.id, 
            ri.inventory_item_id, 
            ri.quantity, 
            ri.unit,
            i.name,
            i.unit_cost,
            i.allergens
          FROM recipe_ingredients ri
          JOIN inventory_items i ON ri.inventory_item_id = i.id
          WHERE ri.recipe_id = $1`,
          [recipeId]
        );
        
        return result.rows.map(row => ({
          id: row.id,
          inventoryItemId: row.inventory_item_id,
          name: row.name,
          quantity: parseFloat(row.quantity),
          unit: row.unit,
          cost: parseFloat(row.unit_cost) * parseFloat(row.quantity),
          allergens: row.allergens || []
        }));
      } finally {
        client.release();
      }
    } catch (error) {
      logger.error('Error getting recipe ingredients', { error, recipeId, tenantId });
      throw error;
    }
  }
  
  /**
   * Get a recipe with its ingredients
   * @param id Recipe ID
   * @param tenantId Tenant ID
   * @returns Recipe with ingredients or null if not found
   */
  async getRecipeWithIngredients(id: string, tenantId: string): Promise<Recipe | null> {
    try {
      // Get recipe
      const recipe = await this.findById(id, tenantId);
      
      if (!recipe) {
        return null;
      }
      
      // Get ingredients
      const ingredients = await this.getRecipeIngredients(id, tenantId);
      recipe.ingredients = ingredients;
      
      return recipe;
    } catch (error) {
      logger.error('Error getting recipe with ingredients', { error, id, tenantId });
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
      const client = await this.pool.connect();
      
      try {
        // Set tenant context
        await client.query('SET LOCAL app.current_tenant_id TO $1', [tenantId]);
        
        // Build query
        let queryParams: any[] = [tenantId];
        let paramIndex = 2;
        let whereConditions: string[] = ['tenant_id = $1'];
        
        // Add text search if query is provided
        if (params.query && params.query.trim()) {
          whereConditions.push(`(name ILIKE ${paramIndex} OR description ILIKE ${paramIndex})`);
          queryParams.push(`%${params.query.trim()}%`);
          paramIndex++;
        }
        
        // Add specific filters
        if (params.name) {
          whereConditions.push(`name ILIKE ${paramIndex}`);
          queryParams.push(`%${params.name}%`);
          paramIndex++;
        }
        
        if (params.category) {
          whereConditions.push(`category = ${paramIndex}`);
          queryParams.push(params.category);
          paramIndex++;
        }
        
        if (params.tags && params.tags.length > 0) {
          const tagConditions = params.tags.map(tag => {
            queryParams.push(tag);
            return `tags @> $${paramIndex++}::jsonb`;
          });
          whereConditions.push(`(${tagConditions.join(' OR ')})`);
        }
        
        if (params.hasAllergen) {
          whereConditions.push(`allergens @> ${paramIndex}::jsonb`);
          queryParams.push(JSON.stringify([{ name: params.hasAllergen }]));
          paramIndex++;
        }
        
        if (params.maxPrepTime) {
          whereConditions.push(`prep_time_minutes <= ${paramIndex}`);
          queryParams.push(params.maxPrepTime);
          paramIndex++;
        }
        
        // Build the WHERE clause
        const whereClause = whereConditions.length > 0 
          ? `WHERE ${whereConditions.join(' AND ')}` 
          : '';
        
        // Add sorting
        const sortField = params.sortBy || 'name';
        const sortDirection = params.sortDirection === 'asc' ? 'ASC' : 'DESC';
        
        // Get total count
        const countQuery = `
          SELECT COUNT(*) 
          FROM recipes 
          ${whereClause}
        `;
        
        const countResult = await client.query(countQuery, queryParams);
        const total = parseInt(countResult.rows[0].count, 10);
        
        // Get paginated results
        const page = params.pagination?.page || 1;
        const limit = params.pagination?.limit || 20;
        const offset = (page - 1) * limit;
        
        const dataQuery = `
          SELECT * 
          FROM recipes 
          ${whereClause}
          ORDER BY ${sortField} ${sortDirection}
          LIMIT ${limit} OFFSET ${offset}
        `;
        
        const dataResult = await client.query(dataQuery, queryParams);
        const recipes = await Promise.all(
          dataResult.rows.map(async row => {
            const recipe = this.mapRowToEntity(row);
            recipe.ingredients = await this.getRecipeIngredients(recipe.id, tenantId);
            return recipe;
          })
        );
        
        return {
          data: recipes,
          total,
          page,
          limit,
          totalPages: Math.ceil(total / limit)
        };
      } finally {
        client.release();
      }
    } catch (error) {
      logger.error('Error searching recipes', { error, params, tenantId });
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
      // Get recipe with ingredients
      const recipe = await this.getRecipeWithIngredients(recipeId, tenantId);
      
      if (!recipe) {
        throw new Error(`Recipe with ID ${recipeId} not found in tenant ${tenantId}`);
      }
      
      // Calculate scaled yield
      const scaledYield = recipe.yield * scaleFactor;
      
      // Scale ingredients
      const scaledIngredients: ScaledIngredient[] = recipe.ingredients.map(ingredient => ({
        id: ingredient.id,
        inventoryItemId: ingredient.inventoryItemId,
        name: ingredient.name,
        originalQuantity: ingredient.quantity,
        scaledQuantity: ingredient.quantity * scaleFactor,
        unit: ingredient.unit,
        cost: ingredient.cost * scaleFactor
      }));
      
      // Calculate scaled cost per unit
      const scaledCostPerUnit = recipe.costPerUnit;
      
      return {
        originalRecipe: recipe,
        scaleFactor,
        scaledYield,
        scaledIngredients,
        scaledCostPerUnit
      };
    } catch (error) {
      logger.error('Error scaling recipe', { error, recipeId, scaleFactor, tenantId });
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
      // Get recipe with ingredients
      const recipe = await this.getRecipeWithIngredients(recipeId, tenantId);
      
      if (!recipe) {
        throw new Error(`Recipe with ID ${recipeId} not found in tenant ${tenantId}`);
      }
      
      // Calculate total cost
      const totalCost = recipe.ingredients.reduce((sum, ingredient) => sum + ingredient.cost, 0);
      
      // Calculate ingredient costs with percentages
      const ingredientCosts: IngredientCost[] = recipe.ingredients.map(ingredient => ({
        id: ingredient.id,
        name: ingredient.name,
        quantity: ingredient.quantity,
        unit: ingredient.unit,
        unitCost: ingredient.cost / ingredient.quantity,
        totalCost: ingredient.cost,
        percentageOfTotal: totalCost > 0 ? (ingredient.cost / totalCost) * 100 : 0
      }));
      
      // Calculate suggested price range (e.g., 3x to 5x cost)
      const suggestedPriceRange = {
        min: totalCost * 3 / recipe.yield,
        max: totalCost * 5 / recipe.yield
      };
      
      return {
        recipeId: recipe.id,
        recipeName: recipe.name,
        totalCost,
        costPerUnit: recipe.costPerUnit,
        yield: recipe.yield,
        ingredients: ingredientCosts,
        suggestedPriceRange
      };
    } catch (error) {
      logger.error('Error calculating recipe cost', { error, recipeId, tenantId });
      throw error;
    }
  }
  
  /**
   * Map a database row to a Recipe entity
   * @param row Database row
   * @returns Recipe entity
   */
  protected mapRowToEntity(row: any): Recipe {
    return {
      id: row.id,
      tenantId: row.tenant_id,
      name: row.name,
      description: row.description,
      instructions: Array.isArray(row.instructions) ? row.instructions : JSON.parse(row.instructions),
      yield: parseFloat(row.yield),
      prepTimeMinutes: row.prep_time_minutes,
      costPerUnit: parseFloat(row.cost_per_unit),
      allergens: Array.isArray(row.allergens) ? row.allergens : JSON.parse(row.allergens),
      ingredients: [], // Populated separately
      category: row.category,
      tags: Array.isArray(row.tags) ? row.tags : JSON.parse(row.tags),
      imageUrl: row.image_url,
      createdAt: row.created_at,
      updatedAt: row.updated_at
    };
  }
}