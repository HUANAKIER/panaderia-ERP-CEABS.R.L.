import React, { useState, useEffect } from 'react';
import { Recipe, RecipeSearchParams } from '@shared/types/recipe';
import { PaginatedResponse } from '@shared/types/common';
import { recipeService } from '../services/recipe.service';
import { Card, CardHeader, CardBody } from '../components/ui/Card';
import Button from '../components/ui/Button';
import Input from '../components/ui/Input';
import LoadingSpinner from '../components/ui/LoadingSpinner';
import SearchInput from '../components/ui/SearchInput';

const RecipesPage: React.FC = () => {
  const [recipes, setRecipes] = useState<Recipe[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('');
  const [categories, setCategories] = useState<string[]>([]);
  const [pagination, setPagination] = useState({
    page: 1,
    limit: 12,
    total: 0,
    totalPages: 0,
  });

  const loadRecipes = async (params?: RecipeSearchParams) => {
    try {
      setLoading(true);
      const response: PaginatedResponse<Recipe> = await recipeService.getRecipes(params);
      setRecipes(response.data);
      setPagination({
        page: response.page,
        limit: response.limit,
        total: response.total,
        totalPages: response.totalPages,
      });
    } catch (error) {
      console.error('Failed to load recipes:', error);
    } finally {
      setLoading(false);
    }
  };

  const loadCategories = async () => {
    try {
      const categoryList = await recipeService.getCategories();
      setCategories(categoryList);
    } catch (error) {
      console.error('Failed to load categories:', error);
    }
  };

  useEffect(() => {
    loadRecipes();
    loadCategories();
  }, []);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    loadRecipes({
      query: searchQuery,
      category: selectedCategory || undefined,
      pagination: { page: 1, limit: pagination.limit },
    });
  };

  const handlePageChange = (newPage: number) => {
    loadRecipes({
      query: searchQuery,
      category: selectedCategory || undefined,
      pagination: { page: newPage, limit: pagination.limit },
    });
  };

  const formatTime = (minutes: number) => {
    if (minutes < 60) return `${minutes}m`;
    const hours = Math.floor(minutes / 60);
    const mins = minutes % 60;
    return mins > 0 ? `${hours}h ${mins}m` : `${hours}h`;
  };

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
    }).format(amount);
  };

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Recipes</h1>
          <p className="text-gray-600">Manage your bakery recipes and ingredients</p>
        </div>
        <Button>Add Recipe</Button>
      </div>

      {/* Search and Filters */}
      <Card>
        <CardBody>
          <div className="space-y-4">
            {/* Search and category filter */}
            <div className="flex flex-col lg:flex-row gap-4">
              <div className="flex-1">
                <SearchInput
                  placeholder="Search recipes by name or ingredients..."
                  value={searchQuery}
                  onChange={setSearchQuery}
                  onSearch={(query) => loadRecipes({
                    query,
                    category: selectedCategory || undefined,
                    pagination: { page: 1, limit: pagination.limit },
                  })}
                  loading={loading}
                />
              </div>
              <div className="w-full lg:w-48">
                <select
                  className="input"
                  value={selectedCategory}
                  onChange={(e) => {
                    setSelectedCategory(e.target.value);
                    loadRecipes({
                      query: searchQuery,
                      category: e.target.value || undefined,
                      pagination: { page: 1, limit: pagination.limit },
                    });
                  }}
                >
                  <option value="">All Categories</option>
                  {categories.map((category) => (
                    <option key={category} value={category}>
                      {category}
                    </option>
                  ))}
                </select>
              </div>
              <Button 
                type="button" 
                variant="outline"
                onClick={() => {
                  setSearchQuery('');
                  setSelectedCategory('');
                  loadRecipes();
                }}
              >
                Clear All
              </Button>
            </div>

            {/* Quick filters */}
            <div className="flex flex-wrap gap-2">
              <button
                onClick={() => loadRecipes({ maxPrepTime: 30, pagination: { page: 1, limit: pagination.limit } })}
                className="inline-flex items-center px-3 py-1.5 rounded-full text-sm font-medium bg-green-100 text-green-800 hover:bg-green-200 transition-colors"
              >
                <span className="mr-1">⚡</span>
                Quick (≤30 min)
              </button>
              <button
                onClick={() => loadRecipes({ hasAllergen: 'gluten', pagination: { page: 1, limit: pagination.limit } })}
                className="inline-flex items-center px-3 py-1.5 rounded-full text-sm font-medium bg-yellow-100 text-yellow-800 hover:bg-yellow-200 transition-colors"
              >
                <span className="mr-1">🌾</span>
                Contains Gluten
              </button>
              <button
                onClick={() => loadRecipes({ hasAllergen: 'dairy', pagination: { page: 1, limit: pagination.limit } })}
                className="inline-flex items-center px-3 py-1.5 rounded-full text-sm font-medium bg-blue-100 text-blue-800 hover:bg-blue-200 transition-colors"
              >
                <span className="mr-1">🥛</span>
                Contains Dairy
              </button>
              <button
                onClick={() => loadRecipes({ category: 'Vegan', pagination: { page: 1, limit: pagination.limit } })}
                className="inline-flex items-center px-3 py-1.5 rounded-full text-sm font-medium bg-purple-100 text-purple-800 hover:bg-purple-200 transition-colors"
              >
                <span className="mr-1">🌱</span>
                Vegan
              </button>
            </div>
          </div>
        </CardBody>
      </Card>

      {/* Recipe Grid */}
      <div>
        <div className="flex justify-between items-center mb-4">
          <h3 className="text-lg font-medium text-gray-900">
            Recipes ({pagination.total} total)
          </h3>
        </div>

        {loading ? (
          <div className="flex justify-center py-12">
            <LoadingSpinner />
          </div>
        ) : recipes.length === 0 ? (
          <Card>
            <CardBody>
              <div className="text-center py-12 text-gray-500">
                No recipes found
              </div>
            </CardBody>
          </Card>
        ) : (
          <>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
              {recipes.map((recipe) => (
                <Card key={recipe.id} className="hover:shadow-lg transition-shadow">
                  <div className="aspect-w-16 aspect-h-9">
                    {recipe.imageUrl ? (
                      <img
                        src={recipe.imageUrl}
                        alt={recipe.name}
                        className="w-full h-48 object-cover rounded-t-lg"
                      />
                    ) : (
                      <div className="w-full h-48 bg-gray-200 rounded-t-lg flex items-center justify-center">
                        <span className="text-4xl">🍰</span>
                      </div>
                    )}
                  </div>
                  <CardBody>
                    <div className="space-y-3">
                      <div>
                        <h4 className="font-semibold text-gray-900 truncate">{recipe.name}</h4>
                        {recipe.category && (
                          <p className="text-sm text-gray-500">{recipe.category}</p>
                        )}
                      </div>

                      <div className="flex justify-between text-sm text-gray-600">
                        <span>⏱️ {formatTime(recipe.prepTimeMinutes)}</span>
                        <span>🍽️ Yield: {recipe.yield}</span>
                      </div>

                      <div className="flex justify-between items-center">
                        <span className="text-lg font-semibold text-primary-600">
                          {formatCurrency(recipe.costPerUnit)}
                        </span>
                        <span className="text-sm text-gray-500">per unit</span>
                      </div>

                      {recipe.allergens.length > 0 && (
                        <div className="flex flex-wrap gap-1">
                          {recipe.allergens.slice(0, 3).map((allergen, index) => (
                            <span
                              key={index}
                              className={`inline-flex items-center px-2 py-1 rounded-full text-xs font-medium ${
                                allergen.severity === 'severe'
                                  ? 'bg-red-100 text-red-800'
                                  : allergen.severity === 'moderate'
                                  ? 'bg-yellow-100 text-yellow-800'
                                  : 'bg-blue-100 text-blue-800'
                              }`}
                            >
                              {allergen.name}
                            </span>
                          ))}
                          {recipe.allergens.length > 3 && (
                            <span className="text-xs text-gray-500">
                              +{recipe.allergens.length - 3} more
                            </span>
                          )}
                        </div>
                      )}

                      <div className="flex space-x-2 pt-2">
                        <Button size="sm" variant="outline" className="flex-1">
                          View
                        </Button>
                        <Button size="sm" variant="outline" className="flex-1">
                          Edit
                        </Button>
                      </div>
                    </div>
                  </CardBody>
                </Card>
              ))}
            </div>

            {/* Pagination */}
            {pagination.totalPages > 1 && (
              <div className="mt-8 flex items-center justify-between">
                <div className="text-sm text-gray-700">
                  Showing {(pagination.page - 1) * pagination.limit + 1} to{' '}
                  {Math.min(pagination.page * pagination.limit, pagination.total)} of{' '}
                  {pagination.total} results
                </div>
                <div className="flex space-x-2">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={pagination.page === 1}
                    onClick={() => handlePageChange(pagination.page - 1)}
                  >
                    Previous
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={pagination.page === pagination.totalPages}
                    onClick={() => handlePageChange(pagination.page + 1)}
                  >
                    Next
                  </Button>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};

export default RecipesPage;