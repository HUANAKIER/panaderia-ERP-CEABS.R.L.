import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';
import MobileOrderForm from '../MobileOrderForm';

// Mock the offline sync hook
vi.mock('../../hooks/useOfflineSync', () => ({
  useOfflineSync: () => ({
    isOnline: true,
    saveForOfflineSync: vi.fn().mockResolvedValue(undefined),
    isSyncing: false,
  }),
}));

describe('MobileOrderForm', () => {
  const mockOnOrderCreated = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders customer step initially', () => {
    render(<MobileOrderForm onOrderCreated={mockOnOrderCreated} />);
    
    expect(screen.getByText('New Order')).toBeInTheDocument();
    expect(screen.getByText('Select Customer')).toBeInTheDocument();
    expect(screen.getByLabelText('Name *')).toBeInTheDocument();
    expect(screen.getByLabelText('Phone *')).toBeInTheDocument();
  });

  it('shows offline indicator when offline', () => {
    vi.mocked(require('../../hooks/useOfflineSync').useOfflineSync).mockReturnValue({
      isOnline: false,
      saveForOfflineSync: vi.fn(),
      isSyncing: false,
    });

    render(<MobileOrderForm onOrderCreated={mockOnOrderCreated} />);
    
    expect(screen.getByText('Offline')).toBeInTheDocument();
  });

  it('progresses through steps correctly', async () => {
    const user = userEvent.setup();
    render(<MobileOrderForm onOrderCreated={mockOnOrderCreated} />);

    // Fill customer information
    await user.type(screen.getByLabelText('Name *'), 'John Doe');
    await user.type(screen.getByLabelText('Phone *'), '555-1234');
    
    // Continue to items step
    await user.click(screen.getByText('Continue to Items'));
    
    expect(screen.getByText('Add Items')).toBeInTheDocument();
    expect(screen.getByText('Customer: John Doe')).toBeInTheDocument();
  });

  it('allows adding items to order', async () => {
    const user = userEvent.setup();
    render(<MobileOrderForm onOrderCreated={mockOnOrderCreated} />);

    // Complete customer step
    await user.type(screen.getByLabelText('Name *'), 'John Doe');
    await user.type(screen.getByLabelText('Phone *'), '555-1234');
    await user.click(screen.getByText('Continue to Items'));

    // Add an item
    const addButtons = screen.getAllByText('Add');
    await user.click(addButtons[0]);

    expect(screen.getByText('Order Items')).toBeInTheDocument();
    expect(screen.getByText('Review Order')).toBeInTheDocument();
  });

  it('calculates total correctly', async () => {
    const user = userEvent.setup();
    render(<MobileOrderForm onOrderCreated={mockOnOrderCreated} />);

    // Complete customer step
    await user.type(screen.getByLabelText('Name *'), 'John Doe');
    await user.type(screen.getByLabelText('Phone *'), '555-1234');
    await user.click(screen.getByText('Continue to Items'));

    // Add items
    const addButtons = screen.getAllByText('Add');
    await user.click(addButtons[0]); // Chocolate Cake $25.00
    await user.click(addButtons[1]); // Vanilla Cupcakes $18.00

    // Check total
    expect(screen.getByText('Total: $43.00')).toBeInTheDocument();
  });

  it('handles quantity updates', async () => {
    const user = userEvent.setup();
    render(<MobileOrderForm onOrderCreated={mockOnOrderCreated} />);

    // Complete customer step and add item
    await user.type(screen.getByLabelText('Name *'), 'John Doe');
    await user.type(screen.getByLabelText('Phone *'), '555-1234');
    await user.click(screen.getByText('Continue to Items'));
    
    const addButtons = screen.getAllByText('Add');
    await user.click(addButtons[0]);

    // Increase quantity
    const plusButton = screen.getByText('+');
    await user.click(plusButton);

    expect(screen.getByText('2')).toBeInTheDocument();
    expect(screen.getByText('Total: $50.00')).toBeInTheDocument();
  });

  it('creates order successfully', async () => {
    const user = userEvent.setup();
    const mockSaveForOfflineSync = vi.fn().mockResolvedValue(undefined);
    
    vi.mocked(require('../../hooks/useOfflineSync').useOfflineSync).mockReturnValue({
      isOnline: true,
      saveForOfflineSync: mockSaveForOfflineSync,
      isSyncing: false,
    });

    render(<MobileOrderForm onOrderCreated={mockOnOrderCreated} />);

    // Complete all steps
    await user.type(screen.getByLabelText('Name *'), 'John Doe');
    await user.type(screen.getByLabelText('Phone *'), '555-1234');
    await user.click(screen.getByText('Continue to Items'));
    
    const addButtons = screen.getAllByText('Add');
    await user.click(addButtons[0]);
    await user.click(screen.getByText('Review Order'));
    
    // Create order
    await user.click(screen.getByText('Create Order'));

    await waitFor(() => {
      expect(mockSaveForOfflineSync).toHaveBeenCalledWith(
        'orders',
        'create',
        expect.objectContaining({
          customerName: 'John Doe',
          totalAmount: 25,
          status: 'pending',
        })
      );
    });

    expect(mockOnOrderCreated).toHaveBeenCalled();
  });

  it('validates required fields', async () => {
    const user = userEvent.setup();
    render(<MobileOrderForm onOrderCreated={mockOnOrderCreated} />);

    const continueButton = screen.getByText('Continue to Items');
    expect(continueButton).toBeDisabled();

    // Fill only name
    await user.type(screen.getByLabelText('Name *'), 'John Doe');
    expect(continueButton).toBeDisabled();

    // Fill phone as well
    await user.type(screen.getByLabelText('Phone *'), '555-1234');
    expect(continueButton).not.toBeDisabled();
  });

  it('has proper touch targets for mobile', () => {
    render(<MobileOrderForm onOrderCreated={mockOnOrderCreated} />);
    
    const continueButton = screen.getByText('Continue to Items');
    const buttonStyles = window.getComputedStyle(continueButton);
    
    // Check minimum height for touch targets (44px is Apple's recommendation)
    expect(parseInt(buttonStyles.minHeight)).toBeGreaterThanOrEqual(44);
  });
});