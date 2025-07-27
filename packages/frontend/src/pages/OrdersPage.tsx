import React, { useState, useEffect } from 'react';
import { Order, OrderStatus, OrderSearchParams } from '@shared/types/order';
import { Customer } from '@shared/types/customer';
import { orderService } from '../services/order.service';
import { customerService } from '../services/customer.service';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { SearchInput } from '../components/ui/SearchInput';
import { Modal } from '../components/ui/Modal';
import { LoadingSpinner } from '../components/ui/LoadingSpinner';

const OrdersPage: React.FC = () => {
  const [orders, setOrders] = useState<Order[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<OrderStatus | ''>('');
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [showOrderModal, setShowOrderModal] = useState(false);
  const [showCreateModal, setShowCreateModal] = useState(false);

  useEffect(() => {
    loadOrders();
    loadCustomers();
  }, [searchQuery, statusFilter]);

  const loadOrders = async () => {
    try {
      setLoading(true);
      const params: OrderSearchParams = {
        query: searchQuery || undefined,
        status: statusFilter || undefined,
        pagination: { page: 1, limit: 50 },
        sortBy: 'createdAt',
        sortDirection: 'desc'
      };
      
      const response = await orderService.getOrders(params);
      setOrders(response.data);
    } catch (error) {
      console.error('Error loading orders:', error);
    } finally {
      setLoading(false);
    }
  };

  const loadCustomers = async () => {
    try {
      const response = await customerService.getCustomers({ pagination: { page: 1, limit: 100 } });
      setCustomers(response.data);
    } catch (error) {
      console.error('Error loading customers:', error);
    }
  };

  const handleStatusUpdate = async (orderId: string, newStatus: OrderStatus) => {
    try {
      await orderService.updateOrderStatus(orderId, { status: newStatus });
      await loadOrders();
    } catch (error) {
      console.error('Error updating order status:', error);
    }
  };

  const getStatusColor = (status: OrderStatus): string => {
    switch (status) {
      case OrderStatus.PENDING:
        return 'bg-yellow-100 text-yellow-800';
      case OrderStatus.CONFIRMED:
        return 'bg-blue-100 text-blue-800';
      case OrderStatus.IN_PRODUCTION:
        return 'bg-purple-100 text-purple-800';
      case OrderStatus.READY:
        return 'bg-green-100 text-green-800';
      case OrderStatus.DELIVERED:
        return 'bg-gray-100 text-gray-800';
      case OrderStatus.CANCELLED:
        return 'bg-red-100 text-red-800';
      default:
        return 'bg-gray-100 text-gray-800';
    }
  };

  const formatCurrency = (amount: number): string => {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD'
    }).format(amount);
  };

  const formatDate = (date: Date | string): string => {
    return new Date(date).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <LoadingSpinner />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Orders</h1>
          <p className="text-gray-600">Manage customer orders and track their progress</p>
        </div>
        <Button onClick={() => setShowCreateModal(true)}>
          Create Order
        </Button>
      </div>

      {/* Filters */}
      <Card>
        <div className="flex flex-col sm:flex-row gap-4">
          <div className="flex-1">
            <SearchInput
              placeholder="Search orders by customer name, order ID, or items..."
              value={searchQuery}
              onChange={setSearchQuery}
            />
          </div>
          <div className="sm:w-48">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as OrderStatus | '')}
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="">All Statuses</option>
              <option value={OrderStatus.PENDING}>Pending</option>
              <option value={OrderStatus.CONFIRMED}>Confirmed</option>
              <option value={OrderStatus.IN_PRODUCTION}>In Production</option>
              <option value={OrderStatus.READY}>Ready</option>
              <option value={OrderStatus.DELIVERED}>Delivered</option>
              <option value={OrderStatus.CANCELLED}>Cancelled</option>
            </select>
          </div>
        </div>
      </Card>

      {/* Orders List */}
      <div className="grid gap-4">
        {orders.length === 0 ? (
          <Card>
            <div className="text-center py-12">
              <p className="text-gray-500">No orders found</p>
              <Button 
                onClick={() => setShowCreateModal(true)}
                className="mt-4"
              >
                Create Your First Order
              </Button>
            </div>
          </Card>
        ) : (
          orders.map((order) => (
            <Card key={order.id} className="hover:shadow-md transition-shadow">
              <div className="flex items-center justify-between">
                <div className="flex-1">
                  <div className="flex items-center gap-3 mb-2">
                    <h3 className="font-semibold text-gray-900">
                      Order #{order.id.slice(-8)}
                    </h3>
                    <span className={`px-2 py-1 rounded-full text-xs font-medium ${getStatusColor(order.status)}`}>
                      {order.status.replace('_', ' ').toUpperCase()}
                    </span>
                  </div>
                  
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-sm text-gray-600">
                    <div>
                      <span className="font-medium">Customer:</span> {order.customerName || 'Unknown'}
                    </div>
                    <div>
                      <span className="font-medium">Total:</span> {formatCurrency(order.totalAmount)}
                    </div>
                    <div>
                      <span className="font-medium">Delivery:</span> {formatDate(order.deliveryDate)}
                    </div>
                  </div>
                  
                  <div className="mt-2 text-sm text-gray-600">
                    <span className="font-medium">Items:</span> {order.items.length} item(s)
                    {order.items.slice(0, 2).map((item, index) => (
                      <span key={index} className="ml-2">
                        {item.name} ({item.quantity})
                      </span>
                    ))}
                    {order.items.length > 2 && (
                      <span className="ml-2">+{order.items.length - 2} more</span>
                    )}
                  </div>
                </div>
                
                <div className="flex items-center gap-2">
                  {order.status === OrderStatus.PENDING && (
                    <Button
                      size="sm"
                      onClick={() => handleStatusUpdate(order.id, OrderStatus.CONFIRMED)}
                    >
                      Confirm
                    </Button>
                  )}
                  {order.status === OrderStatus.CONFIRMED && (
                    <Button
                      size="sm"
                      onClick={() => handleStatusUpdate(order.id, OrderStatus.IN_PRODUCTION)}
                    >
                      Start Production
                    </Button>
                  )}
                  {order.status === OrderStatus.IN_PRODUCTION && (
                    <Button
                      size="sm"
                      onClick={() => handleStatusUpdate(order.id, OrderStatus.READY)}
                    >
                      Mark Ready
                    </Button>
                  )}
                  {order.status === OrderStatus.READY && (
                    <Button
                      size="sm"
                      onClick={() => handleStatusUpdate(order.id, OrderStatus.DELIVERED)}
                    >
                      Mark Delivered
                    </Button>
                  )}
                  
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setSelectedOrder(order);
                      setShowOrderModal(true);
                    }}
                  >
                    View Details
                  </Button>
                </div>
              </div>
            </Card>
          ))
        )}
      </div>

      {/* Order Details Modal */}
      {selectedOrder && (
        <Modal
          isOpen={showOrderModal}
          onClose={() => {
            setShowOrderModal(false);
            setSelectedOrder(null);
          }}
          title={`Order #${selectedOrder.id.slice(-8)}`}
        >
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700">Status</label>
                <span className={`inline-block px-2 py-1 rounded-full text-xs font-medium ${getStatusColor(selectedOrder.status)}`}>
                  {selectedOrder.status.replace('_', ' ').toUpperCase()}
                </span>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700">Total Amount</label>
                <p className="text-lg font-semibold">{formatCurrency(selectedOrder.totalAmount)}</p>
              </div>
            </div>
            
            <div>
              <label className="block text-sm font-medium text-gray-700">Customer</label>
              <p>{selectedOrder.customerName || 'Unknown'}</p>
            </div>
            
            <div>
              <label className="block text-sm font-medium text-gray-700">Delivery Date</label>
              <p>{formatDate(selectedOrder.deliveryDate)}</p>
            </div>
            
            {selectedOrder.specialInstructions && (
              <div>
                <label className="block text-sm font-medium text-gray-700">Special Instructions</label>
                <p className="text-gray-600">{selectedOrder.specialInstructions}</p>
              </div>
            )}
            
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Order Items</label>
              <div className="space-y-2">
                {selectedOrder.items.map((item, index) => (
                  <div key={index} className="flex justify-between items-center p-2 bg-gray-50 rounded">
                    <div>
                      <p className="font-medium">{item.name}</p>
                      {item.notes && <p className="text-sm text-gray-600">{item.notes}</p>}
                    </div>
                    <div className="text-right">
                      <p>Qty: {item.quantity}</p>
                      <p className="font-medium">{formatCurrency(item.totalPrice)}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </Modal>
      )}

      {/* Create Order Modal */}
      <Modal
        isOpen={showCreateModal}
        onClose={() => setShowCreateModal(false)}
        title="Create New Order"
      >
        <div className="text-center py-8">
          <p className="text-gray-600">Order creation form will be implemented here</p>
          <Button 
            onClick={() => setShowCreateModal(false)}
            className="mt-4"
          >
            Close
          </Button>
        </div>
      </Modal>
    </div>
  );
};

export default OrdersPage;