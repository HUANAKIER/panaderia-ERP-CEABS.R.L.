import React, { useState, useEffect } from 'react';
import { InventoryItem, InventorySearchParams, LowStockAlert } from '@shared/types/inventory';
import { PaginatedResponse } from '@shared/types/common';
import { inventoryService } from '../services/inventory.service';
import { Card, CardHeader, CardBody } from '../components/ui/Card';
import Button from '../components/ui/Button';
import Input from '../components/ui/Input';
import LoadingSpinner from '../components/ui/LoadingSpinner';
import SearchInput from '../components/ui/SearchInput';

const InventoryPage: React.FC = () => {
  const [inventoryItems, setInventoryItems] = useState<InventoryItem[]>([]);
  const [lowStockAlerts, setLowStockAlerts] = useState<LowStockAlert[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('');
  const [showLowStockOnly, setShowLowStockOnly] = useState(false);
  const [categories, setCategories] = useState<string[]>([]);
  const [pagination, setPagination] = useState({
    page: 1,
    limit: 20,
    total: 0,
    totalPages: 0,
  });

  const loadInventoryItems = async (params?: InventorySearchParams) => {
    try {
      setLoading(true);
      const response: PaginatedResponse<InventoryItem> = await inventoryService.getInventoryItems(params);
      setInventoryItems(response.data);
      setPagination({
        page: response.page,
        limit: response.limit,
        total: response.total,
        totalPages: response.totalPages,
      });
    } catch (error) {
      console.error('Failed to load inventory items:', error);
    } finally {
      setLoading(false);
    }
  };

  const loadLowStockAlerts = async () => {
    try {
      const alerts = await inventoryService.getLowStockAlerts();
      setLowStockAlerts(alerts);
    } catch (error) {
      console.error('Failed to load low stock alerts:', error);
    }
  };

  const loadCategories = async () => {
    try {
      const categoryList = await inventoryService.getCategories();
      setCategories(categoryList);
    } catch (error) {
      console.error('Failed to load categories:', error);
    }
  };

  useEffect(() => {
    loadInventoryItems();
    loadLowStockAlerts();
    loadCategories();
  }, []);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    loadInventoryItems({
      query: searchQuery,
      category: selectedCategory || undefined,
      lowStock: showLowStockOnly || undefined,
      pagination: { page: 1, limit: pagination.limit },
    });
  };

  const handlePageChange = (newPage: number) => {
    loadInventoryItems({
      query: searchQuery,
      category: selectedCategory || undefined,
      lowStock: showLowStockOnly || undefined,
      pagination: { page: newPage, limit: pagination.limit },
    });
  };

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
    }).format(amount);
  };

  const getStockStatus = (item: InventoryItem) => {
    if (item.currentStock <= 0) {
      return { status: 'out-of-stock', color: 'bg-red-100 text-red-800', text: 'Out of Stock' };
    } else if (item.currentStock <= item.minimumThreshold) {
      return { status: 'low-stock', color: 'bg-yellow-100 text-yellow-800', text: 'Low Stock' };
    } else {
      return { status: 'in-stock', color: 'bg-green-100 text-green-800', text: 'In Stock' };
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Inventory</h1>
          <p className="text-gray-600">Manage your ingredient and supply inventory</p>
        </div>
        <div className="flex space-x-3">
          <Button variant="outline">Generate Shopping List</Button>
          <Button>Add Item</Button>
        </div>
      </div>

      {/* Low Stock Alerts */}
      {lowStockAlerts.length > 0 && (
        <Card>
          <CardHeader>
            <div className="flex items-center">
              <span className="text-yellow-500 mr-2">⚠️</span>
              <h3 className="text-lg font-medium text-gray-900">
                Low Stock Alerts ({lowStockAlerts.length})
              </h3>
            </div>
          </CardHeader>
          <CardBody>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {lowStockAlerts.slice(0, 6).map((alert) => (
                <div key={alert.inventoryItemId} className="bg-yellow-50 border border-yellow-200 rounded-lg p-3">
                  <div className="flex justify-between items-start">
                    <div>
                      <h4 className="font-medium text-gray-900">{alert.name}</h4>
                      <p className="text-sm text-gray-600">{alert.category}</p>
                    </div>
                    <span className="text-xs bg-yellow-100 text-yellow-800 px-2 py-1 rounded-full">
                      Low Stock
                    </span>
                  </div>
                  <div className="mt-2 text-sm text-gray-600">
                    <p>Current: {alert.currentStock} {alert.unit}</p>
                    <p>Minimum: {alert.minimumThreshold} {alert.unit}</p>
                    <p className="text-red-600 font-medium">
                      Need: {alert.deficitAmount} {alert.unit}
                    </p>
                  </div>
                </div>
              ))}
            </div>
            {lowStockAlerts.length > 6 && (
              <div className="mt-4 text-center">
                <Button variant="outline" size="sm">
                  View All {lowStockAlerts.length} Alerts
                </Button>
              </div>
            )}
          </CardBody>
        </Card>
      )}

      {/* Search and Filters */}
      <Card>
        <CardBody>
          <div className="space-y-4">
            {/* Search and filters */}
            <div className="flex flex-col lg:flex-row gap-4">
              <div className="flex-1">
                <SearchInput
                  placeholder="Search inventory by name, SKU, or supplier..."
                  value={searchQuery}
                  onChange={setSearchQuery}
                  onSearch={(query) => loadInventoryItems({
                    query,
                    category: selectedCategory || undefined,
                    lowStock: showLowStockOnly || undefined,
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
                    loadInventoryItems({
                      query: searchQuery,
                      category: e.target.value || undefined,
                      lowStock: showLowStockOnly || undefined,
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
              <div className="flex items-center">
                <label className="flex items-center">
                  <input
                    type="checkbox"
                    className="rounded border-gray-300 text-primary-600 focus:ring-primary-500"
                    checked={showLowStockOnly}
                    onChange={(e) => {
                      setShowLowStockOnly(e.target.checked);
                      loadInventoryItems({
                        query: searchQuery,
                        category: selectedCategory || undefined,
                        lowStock: e.target.checked || undefined,
                        pagination: { page: 1, limit: pagination.limit },
                      });
                    }}
                  />
                  <span className="ml-2 text-sm text-gray-700">Low stock only</span>
                </label>
              </div>
              <Button 
                type="button" 
                variant="outline"
                onClick={() => {
                  setSearchQuery('');
                  setSelectedCategory('');
                  setShowLowStockOnly(false);
                  loadInventoryItems();
                }}
              >
                Clear All
              </Button>
            </div>

            {/* Quick actions */}
            <div className="flex flex-wrap gap-2">
              <button
                onClick={() => loadInventoryItems({ lowStock: true, pagination: { page: 1, limit: pagination.limit } })}
                className="inline-flex items-center px-3 py-1.5 rounded-full text-sm font-medium bg-red-100 text-red-800 hover:bg-red-200 transition-colors"
              >
                <span className="mr-1">⚠️</span>
                Low Stock Items
              </button>
              <button
                onClick={() => loadInventoryItems({ category: 'Flour & Grains', pagination: { page: 1, limit: pagination.limit } })}
                className="inline-flex items-center px-3 py-1.5 rounded-full text-sm font-medium bg-yellow-100 text-yellow-800 hover:bg-yellow-200 transition-colors"
              >
                <span className="mr-1">🌾</span>
                Flour & Grains
              </button>
              <button
                onClick={() => loadInventoryItems({ category: 'Dairy', pagination: { page: 1, limit: pagination.limit } })}
                className="inline-flex items-center px-3 py-1.5 rounded-full text-sm font-medium bg-blue-100 text-blue-800 hover:bg-blue-200 transition-colors"
              >
                <span className="mr-1">🥛</span>
                Dairy Products
              </button>
              <button
                onClick={() => loadInventoryItems({ category: 'Spices & Flavorings', pagination: { page: 1, limit: pagination.limit } })}
                className="inline-flex items-center px-3 py-1.5 rounded-full text-sm font-medium bg-green-100 text-green-800 hover:bg-green-200 transition-colors"
              >
                <span className="mr-1">🌿</span>
                Spices & Flavorings
              </button>
            </div>
          </div>
        </CardBody>
      </Card>

      {/* Inventory List */}
      <Card>
        <CardHeader>
          <div className="flex justify-between items-center">
            <h3 className="text-lg font-medium text-gray-900">
              Inventory Items ({pagination.total} total)
            </h3>
          </div>
        </CardHeader>
        <CardBody className="p-0">
          {loading ? (
            <div className="p-8">
              <LoadingSpinner />
            </div>
          ) : inventoryItems.length === 0 ? (
            <div className="p-8 text-center text-gray-500">
              No inventory items found
            </div>
          ) : (
            <>
              {/* Desktop Table */}
              <div className="hidden lg:block overflow-x-auto">
                <table className="table">
                  <thead className="table-header">
                    <tr>
                      <th className="table-header-cell">Item</th>
                      <th className="table-header-cell">Category</th>
                      <th className="table-header-cell">Current Stock</th>
                      <th className="table-header-cell">Min. Threshold</th>
                      <th className="table-header-cell">Unit Cost</th>
                      <th className="table-header-cell">Status</th>
                      <th className="table-header-cell">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="table-body">
                    {inventoryItems.map((item) => {
                      const stockStatus = getStockStatus(item);
                      return (
                        <tr key={item.id}>
                          <td className="table-cell">
                            <div>
                              <div className="font-medium text-gray-900">{item.name}</div>
                              {item.sku && (
                                <div className="text-sm text-gray-500">SKU: {item.sku}</div>
                              )}
                              {item.supplier && (
                                <div className="text-sm text-gray-500">Supplier: {item.supplier}</div>
                              )}
                            </div>
                          </td>
                          <td className="table-cell">{item.category}</td>
                          <td className="table-cell">
                            <span className={`font-medium ${
                              item.currentStock <= item.minimumThreshold ? 'text-red-600' : 'text-gray-900'
                            }`}>
                              {item.currentStock} {item.unit}
                            </span>
                          </td>
                          <td className="table-cell">{item.minimumThreshold} {item.unit}</td>
                          <td className="table-cell">{formatCurrency(item.unitCost)}</td>
                          <td className="table-cell">
                            <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${stockStatus.color}`}>
                              {stockStatus.text}
                            </span>
                          </td>
                          <td className="table-cell">
                            <div className="flex space-x-2">
                              <Button size="sm" variant="outline">
                                Update Stock
                              </Button>
                              <Button size="sm" variant="outline">
                                Edit
                              </Button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Mobile Cards */}
              <div className="lg:hidden space-y-4 p-4">
                {inventoryItems.map((item) => {
                  const stockStatus = getStockStatus(item);
                  return (
                    <div key={item.id} className="bg-gray-50 rounded-lg p-4">
                      <div className="flex justify-between items-start mb-3">
                        <div>
                          <h4 className="font-medium text-gray-900">{item.name}</h4>
                          <p className="text-sm text-gray-500">{item.category}</p>
                          {item.sku && (
                            <p className="text-xs text-gray-500">SKU: {item.sku}</p>
                          )}
                        </div>
                        <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${stockStatus.color}`}>
                          {stockStatus.text}
                        </span>
                      </div>
                      
                      <div className="grid grid-cols-2 gap-4 text-sm mb-3">
                        <div>
                          <p className="text-gray-500">Current Stock</p>
                          <p className={`font-medium ${
                            item.currentStock <= item.minimumThreshold ? 'text-red-600' : 'text-gray-900'
                          }`}>
                            {item.currentStock} {item.unit}
                          </p>
                        </div>
                        <div>
                          <p className="text-gray-500">Min. Threshold</p>
                          <p className="font-medium text-gray-900">{item.minimumThreshold} {item.unit}</p>
                        </div>
                        <div>
                          <p className="text-gray-500">Unit Cost</p>
                          <p className="font-medium text-gray-900">{formatCurrency(item.unitCost)}</p>
                        </div>
                        {item.supplier && (
                          <div>
                            <p className="text-gray-500">Supplier</p>
                            <p className="font-medium text-gray-900">{item.supplier}</p>
                          </div>
                        )}
                      </div>

                      <div className="flex space-x-2">
                        <Button size="sm" variant="outline" className="flex-1">
                          Update Stock
                        </Button>
                        <Button size="sm" variant="outline" className="flex-1">
                          Edit
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Pagination */}
              {pagination.totalPages > 1 && (
                <div className="px-6 py-4 border-t border-gray-200">
                  <div className="flex items-center justify-between">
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
                </div>
              )}
            </>
          )}
        </CardBody>
      </Card>
    </div>
  );
};

export default InventoryPage;