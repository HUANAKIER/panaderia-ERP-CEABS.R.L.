import {
  Recipe,
  CreateRecipeRequest,
  UpdateRecipeRequest,
  UpdateRecipeIngredientsRequest,
  RecipeSearchParams,
  ScaledRecipe,
  CostBreakdown
} from '@shared/types/recipe';
import { PaginatedResponse } from '@shared/types/common';
import { apiService } from './api';

export class RecipeService {
  async getRecipes(params?: RecipeSearchParams): Promise<PaginatedResponse<Recipe>> {
    const queryParams = new URLSearchParams();
    
    if (params?.query) queryParams.append('query', params.query);
    if (params?.name) queryParams.append('name', params.name);
    if (params?.category) queryParams.append('category', params.category);
    if (params?.tags) params.tags.forEach(tag => queryParams.append('tags', tag));
    if (params?.hasAllergen) queryParams.append('hasAllergen', params.hasAllergen);
    if (params?.maxPrepTime) queryParams.append('maxPrepTime', params.maxPrepTime.toString());
    if (params?.pagination?.page) queryParams.append('page', params.pagination.page.toString());
    if (params?.pagination?.limit) queryParams.append('limit', params.pagination.limit.toString());
    if (params?.sortBy) queryParams.append('sortBy', params.sortBy);
    if (params?.sortDirection) queryParams.append('sortDirection', params.sortDirection);

    const queryString = queryParams.toString();
    const url = queryString ? `/recipes?${queryString}` : '/recipes';
    
    return apiService.get<PaginatedResponse<Recipe>>(url);
  }

  async getRecipe(id: string): Promise<Recipe> {
    return apiService.get<Recipe>(`/recipes/${id}`);
  }

  async createRecipe(data: CreateRecipeRequest): Promise<Recipe> {
    return apiService.post<Recipe>('/recipes', data);
  }

  async updateRecipe(id: string, data: UpdateRecipeRequest): Promise<Recipe> {
    return apiService.put<Recipe>(`/recipes/${id}`, data);
  }

  async updateRecipeIngredients(id: string, data: UpdateRecipeIngredientsRequest): Promise<Recipe> {
    return apiService.put<Recipe>(`/recipes/${id}/ingredients`, data);
  }

  async deleteRecipe(id: string): Promise<void> {
    return apiService.delete<void>(`/recipes/${id}`);
  }

  async scaleRecipe(id: string, scaleFactor: number): Promise<ScaledRecipe> {
    return apiService.post<ScaledRecipe>(`/recipes/${id}/scale`, { scaleFactor });
  }

  async calculateCost(id: string): Promise<CostBreakdown> {
    return apiService.get<CostBreakdown>(`/recipes/${id}/cost`);
  }

  async getCategories(): Promise<string[]> {
    return apiService.get<string[]>('/recipes/categories');
  }
}

export const recipeService = new RecipeService();