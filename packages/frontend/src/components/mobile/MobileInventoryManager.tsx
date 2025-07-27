import React, { useState, useEffect } from 'react';
import { useOfflineSync } from '../../hooks/useOfflineSync';
import Button from '../ui/Button';
import Input from '../ui/Input';
import LoadingSpinner from '../ui/LoadingSpinner';
import { cn } from '../../utils/cn';

interface InventoryItem {
  id: string;
  name: string;
  currentStock: number;
  minimumThreshold: number;
  unit: string;
  unitCost: number;
  category: string;
  lastUpdated: string;
}

interface MobileInventoryManagerProps {
  className?: string;
}

const MobileInventoryManager: React.FC<MobileInventoryManagerProps> = ({
  className
}) => {
  const { isOnline, saveForOfflineSync, isSyncing } = useOfflineSync();
  const [items, setItems] = useState<InventoryItem[]>([]);
  const [filteredItems, setFilteredItems] = useState<InventoryItem[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [showLowStock, setShowLowStock] = useState(false);
  const [editingItem, setEditingItem] = useState<string | null>(null);
  const [stockUpdate, setStockUpdate] = useState<{ [key: string]: number }>({});

  // Mock inventory data - in real app, this would come from API/offline storage
  useEffect(() => {
    const mockItems: InventoryItem[] = [
      {
        id: '1',
        name: 'All-Purpose Flour',
        currentStock: 25,
        minimumThreshold: 10,
        unit: 'kg',
        unitCost: 2.50,
        category: 'Ingredients',
        lastUpdated: new Date().toISOString()
      },
      {
        id: '2',
        name: 'Sugar',
        currentStock: 5,
        minimumThreshold: 8,
        unit: 'kg',
        unitCost: 3.00,
        category: 'Ingredients',
        lastUpdated: new Date().toISOString()
      },
      {
        id: '3',
        name: 'Eggs',
        currentStock: 48,
        minimumThreshold: 24,
        unit: 'pieces',
        unitCost: 0.25,
        category: 'Ingredients',
        lastUpdated: new Date().toISOString()
      },
      {
        id: '4',
        name: 'Cake Boxes (Small)',
        currentStock: 15,
        minimumThreshold: 20,
        unit: 'pieces',
        unitCost: 1.50,
        category: 'Packaging',
        lastUpdated: new Date().toISOString()
      }
    ];
    setItems(mockItems);
  }, []);

  // Filter items based on search and category
  useEffect(() => {
    let filtered = items;

    if (searchTerm) {
      filtered = filtered.filter(item =>
        item.name.toLowerCase().includes(searchTerm.toLowerCase())
      );
    }

    if (selectedCategory !== 'all') {
      filtered = filtered.filter(item => item.category === selectedCategory);
    }

    if (showLowStock) {
      filtered = filtered.filter(item => item.currentStock <= item.minimumThreshold);
    }

    setFilteredItems(filtered);
  }, [items, searchTerm, selectedCategory, showLowStock]);

  const categories = ['all', ...Array.from(new Set(items.map(item => item.category)))];

  const handleStockUpdate = async (itemId: string, newStock: number) => {
    const item = items.find(i => i.id === itemId);
    if (!item) return;

    const updatedItem = {
      ...item,
      currentStock: newStock,
      lastUpdated: new Date().toISOString()
    };

    try {
      await saveForOfflineSync('inventory', 'update', updatedItem);
      
      setItems(items.map(i => i.id === itemId ? updatedItem : i));
      setEditingItem(null);
      setStockUpdate({ ...stockUpdate, [itemId]: 0 });
    } catch (error) {
      console.error('Error updating stock:', error);
    }
  };

  const handleQuickAdjustment = async (itemId: string, adjustment: number) => {
    const item = items.find(i => i.id === itemId);
    if (!item) return;

    const newStock = Math.max(0, item.currentStock + adjustment);
    await handleStockUpdate(itemId, newStock);
  };

  const getStockStatus = (item: InventoryItem) => {
    if (item.currentStock <= 0) return 'out-of-stock';
    if (item.currentStock <= item.minimumThreshold) return 'low-stock';
    return 'in-stock';
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'out-of-stock': return 'bg-red-100 text-red-800';
      case 'low-stock': return 'bg-yellow-100 text-yellow-800';
      default: return 'bg-green-100 text-green-800';
    }
  };

  const getStatusText = (status: string) => {
    switch (status) {
      case 'out-of-stock': return 'Out of Stock';
      case 'low-stock': return 'Low Stock';
      default: return 'In Stock';
    }
  };

  return (
    <div className={cn('bg-white rounded-lg shadow-sm border', className)}>
      {/* Header */}
      <div className="p-4 border-b bg-gray-50">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-lg font-semibold text-gray-900">Inventory</h2>
          <div className="flex items-center space-x-2">
            {!isOnline && (
              <span className="inline-flex items-center px-2 py-1 rounded-full text-xs font-medium bg-yellow-100 text-yellow-800">
                Offline
              </span>
            )}
            {isSyncing && <LoadingSpinner size="sm" />}
          </div>
        </div>

        {/* Search and Filters */}
        <div className="space-y-3">
          <Input
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search items..."
            className="w-full"
          />
          
          <div className="flex flex-wrap gap-2">
            {categories.map((category) => (
              <button
                key={category}
                onClick={() => setSelectedCategory(category)}
                className={cn(
                  'px-3 py-1.5 rounded-full text-sm font-medium transition-colors touch-manipulation',
                  selectedCategory === category
                    ? 'bg-amber-100 text-amber-800'
                    : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                )}
              >
                {category === 'all' ? 'All' : category}
              </button>
            ))}
          </div>

          <label className="flex items-center space-x-2">
            <input
              type="checkbox"
              checked={showLowStock}
              onChange={(e) => setShowLowStock(e.target.checked)}
              className="rounded border-gray-300 text-amber-600 focus:ring-amber-500"
            />
            <span className="text-sm text-gray-700">Show only low stock items</span>
          </label>
        </div>
      </div>

      {/* Items List */}
      <div className="divide-y divide-gray-200">
        {filteredItems.length === 0 ? (
          <div className="p-8 text-center text-gray-500">
            <p>No items found</p>
          </div>
        ) : (
          filteredItems.map((item) => {
            const status = getStockStatus(item);
            const isEditing = editingItem === item.id;
            
            return (
              <div key={item.id} className="p-4">
                <div className="flex items-start justify-between">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center space-x-2 mb-1">
                      <h3 className="text-sm font-medium text-gray-900 truncate">
                        {item.name}
                      </h3>
                      <span className={cn(
                        'inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium',
                        getStatusColor(status)
                      )}>
                        {getStatusText(status)}
                      </span>
                    </div>
                    
                    <div className="text-sm text-gray-500 space-y-1">
                      <p>Category: {item.category}</p>
                      <p>Current: {item.currentStock} {item.unit}</p>
                      <p>Minimum: {item.minimumThreshold} {item.unit}</p>
                      <p>Unit Cost: ${item.unitCost.toFixed(2)}</p>
                    </div>
                  </div>

                  <div className="ml-4 flex-shrink-0">
                    {!isEditing ? (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => setEditingItem(item.id)}
                      >
                        Update
                      </Button>
                    ) : (
                      <div className="space-y-2">
                        <div className="flex items-center space-x-1">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => handleQuickAdjustment(item.id, -1)}
                          >
                            -1
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => handleQuickAdjustment(item.id, -5)}
                          >
                            -5
                          </Button>
                        </div>
                        <div className="flex items-center space-x-1">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => handleQuickAdjustment(item.id, 1)}
                          >
                            +1
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => handleQuickAdjustment(item.id, 5)}
                          >
                            +5
                          </Button>
                        </div>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => setEditingItem(null)}
                        >
                          Done
                        </Button>
                      </div>
                    )}
                  </div>
                </div>

                {isEditing && (
                  <div className="mt-3 pt-3 border-t">
                    <div className="flex items-center space-x-2">
                      <Input
                        type="number"
                        value={stockUpdate[item.id] || item.currentStock}
                        onChange={(e) => setStockUpdate({
                          ...stockUpdate,
                          [item.id]: parseInt(e.target.value) || 0
                        })}
                        placeholder="New stock amount"
                        className="flex-1"
                      />
                      <Button
                        size="sm"
                        onClick={() => handleStockUpdate(item.id, stockUpdate[item.id] || item.currentStock)}
                      >
                        Set
                      </Button>
                    </div>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Summary */}
      <div className="p-4 border-t bg-gray-50">
        <div className="grid grid-cols-3 gap-4 text-center">
          <div>
            <p className="text-2xl font-bold text-gray-900">{items.length}</p>
            <p className="text-sm text-gray-500">Total Items</p>
          </div>
          <div>
            <p className="text-2xl font-bold text-yellow-600">
              {items.filter(item => getStockStatus(item) === 'low-stock').length}
            </p>
            <p className="text-sm text-gray-500">Low Stock</p>
          </div>
          <div>
            <p className="text-2xl font-bold text-red-600">
              {items.filter(item => getStockStatus(item) === 'out-of-stock').length}
            </p>
            <p className="text-sm text-gray-500">Out of Stock</p>
          </div>
        </div>
      </div>
    </div>
  );
};

export default MobileInventoryManager;