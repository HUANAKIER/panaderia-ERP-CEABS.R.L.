import React, { useState, useEffect } from 'react';
import { useOfflineSync } from '../../hooks/useOfflineSync';
import Button from '../ui/Button';
import Input from '../ui/Input';
import LoadingSpinner from '../ui/LoadingSpinner';
import { cn } from '../../utils/cn';

interface OrderItem {
  id: string;
  name: string;
  price: number;
  quantity: number;
  customizations?: string;
}

interface Customer {
  id: string;
  name: string;
  phone: string;
  email?: string;
}

interface MobileOrderFormProps {
  onOrderCreated?: (order: any) => void;
  className?: string;
}

const MobileOrderForm: React.FC<MobileOrderFormProps> = ({
  onOrderCreated,
  className
}) => {
  const { isOnline, saveForOfflineSync, isSyncing } = useOfflineSync();
  const [step, setStep] = useState<'customer' | 'items' | 'review'>('customer');
  const [customer, setCustomer] = useState<Customer | null>(null);
  const [items, setItems] = useState<OrderItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [customerSearch, setCustomerSearch] = useState('');
  const [newCustomer, setNewCustomer] = useState({
    name: '',
    phone: '',
    email: ''
  });

  // Mock product data - in real app, this would come from API/offline storage
  const products = [
    { id: '1', name: 'Chocolate Cake', price: 25.00, category: 'Cakes' },
    { id: '2', name: 'Vanilla Cupcakes (6)', price: 18.00, category: 'Cupcakes' },
    { id: '3', name: 'Croissants (4)', price: 12.00, category: 'Pastries' },
    { id: '4', name: 'Sourdough Bread', price: 8.00, category: 'Bread' },
  ];

  const addItem = (product: typeof products[0]) => {
    const existingItem = items.find(item => item.id === product.id);
    if (existingItem) {
      setItems(items.map(item =>
        item.id === product.id
          ? { ...item, quantity: item.quantity + 1 }
          : item
      ));
    } else {
      setItems([...items, {
        id: product.id,
        name: product.name,
        price: product.price,
        quantity: 1
      }]);
    }
  };

  const updateQuantity = (id: string, quantity: number) => {
    if (quantity <= 0) {
      setItems(items.filter(item => item.id !== id));
    } else {
      setItems(items.map(item =>
        item.id === id ? { ...item, quantity } : item
      ));
    }
  };

  const getTotalAmount = () => {
    return items.reduce((total, item) => total + (item.price * item.quantity), 0);
  };

  const handleSubmitOrder = async () => {
    if (!customer || items.length === 0) return;

    setLoading(true);
    try {
      const order = {
        id: `order-${Date.now()}`,
        customerId: customer.id,
        customerName: customer.name,
        items,
        totalAmount: getTotalAmount(),
        status: 'pending',
        createdAt: new Date().toISOString(),
        deliveryDate: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(), // Tomorrow
      };

      await saveForOfflineSync('orders', 'create', order);
      
      if (onOrderCreated) {
        onOrderCreated(order);
      }

      // Reset form
      setCustomer(null);
      setItems([]);
      setStep('customer');
      setCustomerSearch('');
      setNewCustomer({ name: '', phone: '', email: '' });
    } catch (error) {
      console.error('Error creating order:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleCreateCustomer = () => {
    if (!newCustomer.name || !newCustomer.phone) return;

    const customer: Customer = {
      id: `customer-${Date.now()}`,
      name: newCustomer.name,
      phone: newCustomer.phone,
      email: newCustomer.email
    };

    setCustomer(customer);
    setStep('items');
  };

  return (
    <div className={cn('bg-white rounded-lg shadow-sm border', className)}>
      {/* Header with offline indicator */}
      <div className="p-4 border-b bg-gray-50">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold text-gray-900">New Order</h2>
          <div className="flex items-center space-x-2">
            {!isOnline && (
              <span className="inline-flex items-center px-2 py-1 rounded-full text-xs font-medium bg-yellow-100 text-yellow-800">
                Offline
              </span>
            )}
            {isSyncing && (
              <LoadingSpinner size="sm" />
            )}
          </div>
        </div>
        
        {/* Progress indicator */}
        <div className="mt-3 flex space-x-2">
          {['customer', 'items', 'review'].map((stepName, index) => (
            <div
              key={stepName}
              className={cn(
                'flex-1 h-2 rounded-full',
                step === stepName || ['customer', 'items', 'review'].indexOf(step) > index
                  ? 'bg-amber-500'
                  : 'bg-gray-200'
              )}
            />
          ))}
        </div>
      </div>

      <div className="p-4">
        {/* Customer Selection Step */}
        {step === 'customer' && (
          <div className="space-y-4">
            <h3 className="text-md font-medium text-gray-900">Select Customer</h3>
            
            <Input
              label="Search existing customer"
              value={customerSearch}
              onChange={(e) => setCustomerSearch(e.target.value)}
              placeholder="Search by name or phone..."
            />

            <div className="text-center text-gray-500 text-sm">or</div>

            <div className="space-y-3">
              <h4 className="text-sm font-medium text-gray-700">Create New Customer</h4>
              <Input
                label="Name *"
                value={newCustomer.name}
                onChange={(e) => setNewCustomer({ ...newCustomer, name: e.target.value })}
                placeholder="Customer name"
              />
              <Input
                label="Phone *"
                type="tel"
                value={newCustomer.phone}
                onChange={(e) => setNewCustomer({ ...newCustomer, phone: e.target.value })}
                placeholder="Phone number"
              />
              <Input
                label="Email"
                type="email"
                value={newCustomer.email}
                onChange={(e) => setNewCustomer({ ...newCustomer, email: e.target.value })}
                placeholder="Email address (optional)"
              />
            </div>

            <Button
              onClick={handleCreateCustomer}
              disabled={!newCustomer.name || !newCustomer.phone}
              className="w-full min-h-[44px]"
            >
              Continue to Items
            </Button>
          </div>
        )}

        {/* Items Selection Step */}
        {step === 'items' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-md font-medium text-gray-900">Add Items</h3>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setStep('customer')}
              >
                Back
              </Button>
            </div>

            {customer && (
              <div className="bg-gray-50 p-3 rounded-md">
                <p className="text-sm text-gray-600">Customer: {customer.name}</p>
                <p className="text-sm text-gray-600">Phone: {customer.phone}</p>
              </div>
            )}

            {/* Product Grid */}
            <div className="grid grid-cols-1 gap-3">
              {products.map((product) => (
                <div
                  key={product.id}
                  className="flex items-center justify-between p-3 border rounded-md"
                >
                  <div className="flex-1">
                    <h4 className="font-medium text-gray-900">{product.name}</h4>
                    <p className="text-sm text-gray-500">${product.price.toFixed(2)}</p>
                  </div>
                  <Button
                    size="sm"
                    onClick={() => addItem(product)}
                    className="ml-3 touch-manipulation"
                  >
                    Add
                  </Button>
                </div>
              ))}
            </div>

            {/* Current Items */}
            {items.length > 0 && (
              <div className="space-y-3">
                <h4 className="font-medium text-gray-900">Order Items</h4>
                {items.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between p-3 bg-amber-50 rounded-md"
                  >
                    <div className="flex-1">
                      <h5 className="font-medium text-gray-900">{item.name}</h5>
                      <p className="text-sm text-gray-600">
                        ${item.price.toFixed(2)} × {item.quantity} = ${(item.price * item.quantity).toFixed(2)}
                      </p>
                    </div>
                    <div className="flex items-center space-x-2">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => updateQuantity(item.id, item.quantity - 1)}
                        className="touch-manipulation min-h-[44px] min-w-[44px]"
                      >
                        -
                      </Button>
                      <span className="w-8 text-center">{item.quantity}</span>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => updateQuantity(item.id, item.quantity + 1)}
                        className="touch-manipulation min-h-[44px] min-w-[44px]"
                      >
                        +
                      </Button>
                    </div>
                  </div>
                ))}
                
                <div className="flex justify-between items-center pt-3 border-t">
                  <span className="font-semibold text-lg">Total: ${getTotalAmount().toFixed(2)}</span>
                  <Button onClick={() => setStep('review')}>
                    Review Order
                  </Button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Review Step */}
        {step === 'review' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-md font-medium text-gray-900">Review Order</h3>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setStep('items')}
              >
                Back
              </Button>
            </div>

            {customer && (
              <div className="bg-gray-50 p-3 rounded-md">
                <h4 className="font-medium text-gray-900">Customer</h4>
                <p className="text-sm text-gray-600">{customer.name}</p>
                <p className="text-sm text-gray-600">{customer.phone}</p>
                {customer.email && (
                  <p className="text-sm text-gray-600">{customer.email}</p>
                )}
              </div>
            )}

            <div className="space-y-2">
              <h4 className="font-medium text-gray-900">Items</h4>
              {items.map((item) => (
                <div key={item.id} className="flex justify-between text-sm">
                  <span>{item.name} × {item.quantity}</span>
                  <span>${(item.price * item.quantity).toFixed(2)}</span>
                </div>
              ))}
              <div className="flex justify-between font-semibold text-lg pt-2 border-t">
                <span>Total</span>
                <span>${getTotalAmount().toFixed(2)}</span>
              </div>
            </div>

            <Button
              onClick={handleSubmitOrder}
              loading={loading}
              className="w-full"
              size="lg"
            >
              Create Order
            </Button>
          </div>
        )}
      </div>
    </div>
  );
};

export default MobileOrderForm;