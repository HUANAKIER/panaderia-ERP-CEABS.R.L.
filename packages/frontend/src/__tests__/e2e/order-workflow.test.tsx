import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { BrowserRouter } from 'react-router-dom';
import { AuthProvider } from '../../contexts/AuthContext';
import OrdersPage from '../../pages/OrdersPage';
import { orderService } from '../../services/order.service';
import { customerService } from '../../services/customer.service';
import { OrderStatus } from '@shared/types/order';

// Mock the services
vi.mock('../../services/order.service');
vi.mock('../../services/customer.service');

const mockOrders = [
  {
    id: 'order-1',
    tenantId: 'tenant-1',
    customerId: 'customer-1',
    customerName: 'John Doe',
    status: OrderStatus.PENDING,
    items: [
      {
        id: 'item-1',
        orderId: 'order-1',
        name: 'Chocolate Cake',
        quantity: 2,
        unitPrice: 25.00,
        totalPrice: 50.00,
        isCustom: false
      }
    ],
    totalAmount: 50.00,
    deliveryDate: new Date('2024-01-15'),
    paymentStatus: 'pending' as const,
    isCustomOrder: false,
    createdAt: new Date('2024-01-10'),
    updatedAt: new Date('2024-01-10')
  },
  {
    id: 'order-2',
    tenantId: 'tenant-1',
    customerId: 'customer-2',
    customerName: 'Jane Smith',
    status: OrderStatus.CONFIRMED,
    items: [
      {
        id: 'item-2',
        orderId: 'order-2',
        name: 'Wedding Cake',
        quantity: 1,
        unitPrice: 150.00,
        totalPrice: 150.00,
        isCustom: true
      }
    ],
    totalAmount: 150.00,
    deliveryDate: new Date('2024-01-20'),
    paymentStatus: 'paid' as const,
    isCustomOrder: true,
    createdAt: new Date('2024-01-12'),
    updatedAt: new Date('2024-01-12')
  }
];

const mockCustomers = [
  {
    id: 'customer-1',
    tenantId: 'tenant-1',
    personalInfo: {
      firstName: 'John',
      lastName: 'Doe',
      email: 'john@example.com',
      phone: '555-0123'
    },
    preferences: {},
    allergies: [],
    createdAt: new Date('2024-01-01'),
    updatedAt: new Date('2024-01-01')
  }
];

const TestWrapper: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <BrowserRouter>
    <AuthProvider>
      {children}
    </AuthProvider>
  </BrowserRouter>
);

describe('Order Management Workflow', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    
    // Mock successful API responses
    vi.mocked(orderService.getOrders).mockResolvedValue({
      data: mockOrders,
      total: mockOrders.length,
      page: 1,
      limit: 50,
      totalPages: 1
    });
    
    vi.mocked(customerService.getCustomers).mockResolvedValue({
      data: mockCustomers,
      total: mockCustomers.length,
      page: 1,
      limit: 100,
      totalPages: 1
    });
    
    vi.mocked(orderService.updateOrderStatus).mockResolvedValue({
      ...mockOrders[0],
      status: OrderStatus.CONFIRMED
    });
  });

  it('should display orders list with correct information', async () => {
    render(
      <TestWrapper>
        <OrdersPage />
      </TestWrapper>
    );

    // Wait for orders to load
    await waitFor(() => {
      expect(screen.getByText('Orders')).toBeInTheDocument();
    });

    // Check if orders are displayed
    expect(screen.getByText('John Doe')).toBeInTheDocument();
    expect(screen.getByText('Jane Smith')).toBeInTheDocument();
    expect(screen.getByText('$50.00')).toBeInTheDocument();
    expect(screen.getByText('$150.00')).toBeInTheDocument();
  });

  it('should filter orders by status', async () => {
    render(
      <TestWrapper>
        <OrdersPage />
      </TestWrapper>
    );

    await waitFor(() => {
      expect(screen.getByText('Orders')).toBeInTheDocument();
    });

    // Find and click the status filter
    const statusFilter = screen.getByDisplayValue('All Statuses');
    fireEvent.change(statusFilter, { target: { value: OrderStatus.PENDING } });

    // Verify the filter was applied
    await waitFor(() => {
      expect(orderService.getOrders).toHaveBeenCalledWith(
        expect.objectContaining({
          status: OrderStatus.PENDING
        })
      );
    });
  });

  it('should search orders by query', async () => {
    render(
      <TestWrapper>
        <OrdersPage />
      </TestWrapper>
    );

    await waitFor(() => {
      expect(screen.getByText('Orders')).toBeInTheDocument();
    });

    // Find and use the search input
    const searchInput = screen.getByPlaceholderText(/search orders/i);
    fireEvent.change(searchInput, { target: { value: 'John' } });

    // Verify the search was applied
    await waitFor(() => {
      expect(orderService.getOrders).toHaveBeenCalledWith(
        expect.objectContaining({
          query: 'John'
        })
      );
    });
  });

  it('should update order status from pending to confirmed', async () => {
    render(
      <TestWrapper>
        <OrdersPage />
      </TestWrapper>
    );

    await waitFor(() => {
      expect(screen.getByText('Orders')).toBeInTheDocument();
    });

    // Find and click the confirm button for pending order
    const confirmButton = screen.getByText('Confirm');
    fireEvent.click(confirmButton);

    // Verify the status update was called
    await waitFor(() => {
      expect(orderService.updateOrderStatus).toHaveBeenCalledWith(
        'order-1',
        { status: OrderStatus.CONFIRMED }
      );
    });
  });

  it('should open order details modal', async () => {
    render(
      <TestWrapper>
        <OrdersPage />
      </TestWrapper>
    );

    await waitFor(() => {
      expect(screen.getByText('Orders')).toBeInTheDocument();
    });

    // Find and click the view details button
    const viewDetailsButtons = screen.getAllByText('View Details');
    fireEvent.click(viewDetailsButtons[0]);

    // Verify modal is opened with order details
    await waitFor(() => {
      expect(screen.getByText('Order #order-1')).toBeInTheDocument();
      expect(screen.getByText('Chocolate Cake')).toBeInTheDocument();
    });
  });

  it('should handle order creation workflow', async () => {
    render(
      <TestWrapper>
        <OrdersPage />
      </TestWrapper>
    );

    await waitFor(() => {
      expect(screen.getByText('Orders')).toBeInTheDocument();
    });

    // Find and click the create order button
    const createButton = screen.getByText('Create Order');
    fireEvent.click(createButton);

    // Verify create modal is opened
    await waitFor(() => {
      expect(screen.getByText('Create New Order')).toBeInTheDocument();
    });
  });

  it('should display empty state when no orders exist', async () => {
    // Mock empty orders response
    vi.mocked(orderService.getOrders).mockResolvedValue({
      data: [],
      total: 0,
      page: 1,
      limit: 50,
      totalPages: 0
    });

    render(
      <TestWrapper>
        <OrdersPage />
      </TestWrapper>
    );

    await waitFor(() => {
      expect(screen.getByText('No orders found')).toBeInTheDocument();
      expect(screen.getByText('Create Your First Order')).toBeInTheDocument();
    });
  });

  it('should handle API errors gracefully', async () => {
    // Mock API error
    vi.mocked(orderService.getOrders).mockRejectedValue(new Error('API Error'));

    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    render(
      <TestWrapper>
        <OrdersPage />
      </TestWrapper>
    );

    await waitFor(() => {
      expect(consoleSpy).toHaveBeenCalledWith('Error loading orders:', expect.any(Error));
    });

    consoleSpy.mockRestore();
  });

  it('should complete full order lifecycle', async () => {
    const orderStatuses = [
      OrderStatus.PENDING,
      OrderStatus.CONFIRMED,
      OrderStatus.IN_PRODUCTION,
      OrderStatus.READY,
      OrderStatus.DELIVERED
    ];

    let currentStatus = 0;

    // Mock progressive status updates
    vi.mocked(orderService.updateOrderStatus).mockImplementation(async (id, update) => {
      currentStatus++;
      return {
        ...mockOrders[0],
        status: orderStatuses[currentStatus] || OrderStatus.DELIVERED
      };
    });

    render(
      <TestWrapper>
        <OrdersPage />
      </TestWrapper>
    );

    await waitFor(() => {
      expect(screen.getByText('Orders')).toBeInTheDocument();
    });

    // Simulate clicking through each status
    const statusButtons = ['Confirm', 'Start Production', 'Mark Ready', 'Mark Delivered'];
    
    for (let i = 0; i < statusButtons.length; i++) {
      const button = screen.getByText(statusButtons[i]);
      fireEvent.click(button);
      
      await waitFor(() => {
        expect(orderService.updateOrderStatus).toHaveBeenCalledWith(
          'order-1',
          { status: orderStatuses[i + 1] }
        );
      });
    }
  });
});