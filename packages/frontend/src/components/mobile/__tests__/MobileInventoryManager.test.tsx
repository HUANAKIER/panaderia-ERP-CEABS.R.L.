import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';
import MobileInventoryManager from '../MobileInventoryManager';

// Mock the offline sync hook
vi.mock('../../hooks/useOfflineSync', () => ({
  useOfflineSync: () => ({
    isOnline: true,
    saveForOfflineSync: vi.fn().mockResolvedValue(undefined),
    isSyncing: false,
  }),
}));

describe('MobileInventoryManager', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders inventory items', async () => {
    render(<MobileInventoryManager />);
    
    expect(screen.getByText('Inventory')).toBeInTheDocument();
    
    // Wait for mock data to load
    await waitFor(() => {
      expect(screen.getByText('All-Purpose Flour')).toBeInTheDocument();
      expect(screen.getByText('Sugar')).toBeInTheDocument();
      expect(screen.getByText('Eggs')).toBeInTheDocument();
    });
  });

  it('shows stock status correctly', async () => {
    render(<MobileInventoryManager />);
    
    await waitFor(() => {
      // Sugar has 5 current stock vs 8 minimum threshold = Low Stock
      expect(screen.getByText('Low Stock')).toBeInTheDocument();
      
      // All-Purpose Flour has 25 current stock vs 10 minimum = In Stock
      expect(screen.getByText('In Stock')).toBeInTheDocument();
    });
  });

  it('filters items by search term', async () => {
    const user = userEvent.setup();
    render(<MobileInventoryManager />);
    
    await waitFor(() => {
      expect(screen.getByText('All-Purpose Flour')).toBeInTheDocument();
    });

    // Search for flour
    const searchInput = screen.getByPlaceholderText('Search items...');
    await user.type(searchInput, 'flour');

    expect(screen.getByText('All-Purpose Flour')).toBeInTheDocument();
    expect(screen.queryByText('Sugar')).not.toBeInTheDocument();
  });

  it('filters items by category', async () => {
    const user = userEvent.setup();
    render(<MobileInventoryManager />);
    
    await waitFor(() => {
      expect(screen.getByText('All-Purpose Flour')).toBeInTheDocument();
    });

    // Click on Packaging category
    await user.click(screen.getByText('Packaging'));

    expect(screen.getByText('Cake Boxes (Small)')).toBeInTheDocument();
    expect(screen.queryByText('All-Purpose Flour')).not.toBeInTheDocument();
  });

  it('shows only low stock items when filtered', async () => {
    const user = userEvent.setup();
    render(<MobileInventoryManager />);
    
    await waitFor(() => {
      expect(screen.getByText('All-Purpose Flour')).toBeInTheDocument();
    });

    // Enable low stock filter
    const lowStockCheckbox = screen.getByLabelText('Show only low stock items');
    await user.click(lowStockCheckbox);

    // Should only show items with low stock
    expect(screen.getByText('Sugar')).toBeInTheDocument(); // 5 vs 8 threshold
    expect(screen.getByText('Cake Boxes (Small)')).toBeInTheDocument(); // 15 vs 20 threshold
    expect(screen.queryByText('All-Purpose Flour')).not.toBeInTheDocument(); // 25 vs 10 threshold
  });

  it('allows stock updates', async () => {
    const user = userEvent.setup();
    const mockSaveForOfflineSync = vi.fn().mockResolvedValue(undefined);
    
    vi.mocked(require('../../hooks/useOfflineSync').useOfflineSync).mockReturnValue({
      isOnline: true,
      saveForOfflineSync: mockSaveForOfflineSync,
      isSyncing: false,
    });

    render(<MobileInventoryManager />);
    
    await waitFor(() => {
      expect(screen.getByText('All-Purpose Flour')).toBeInTheDocument();
    });

    // Click update button for first item
    const updateButtons = screen.getAllByText('Update');
    await user.click(updateButtons[0]);

    // Should show quick adjustment buttons
    expect(screen.getByText('+1')).toBeInTheDocument();
    expect(screen.getByText('+5')).toBeInTheDocument();
    expect(screen.getByText('-1')).toBeInTheDocument();
    expect(screen.getByText('-5')).toBeInTheDocument();

    // Click +5 button
    await user.click(screen.getByText('+5'));

    await waitFor(() => {
      expect(mockSaveForOfflineSync).toHaveBeenCalledWith(
        'inventory',
        'update',
        expect.objectContaining({
          name: 'All-Purpose Flour',
          currentStock: 30, // 25 + 5
        })
      );
    });
  });

  it('allows manual stock setting', async () => {
    const user = userEvent.setup();
    const mockSaveForOfflineSync = vi.fn().mockResolvedValue(undefined);
    
    vi.mocked(require('../../hooks/useOfflineSync').useOfflineSync).mockReturnValue({
      isOnline: true,
      saveForOfflineSync: mockSaveForOfflineSync,
      isSyncing: false,
    });

    render(<MobileInventoryManager />);
    
    await waitFor(() => {
      expect(screen.getByText('All-Purpose Flour')).toBeInTheDocument();
    });

    // Click update button
    const updateButtons = screen.getAllByText('Update');
    await user.click(updateButtons[0]);

    // Enter new stock amount
    const stockInput = screen.getByPlaceholderText('New stock amount');
    await user.clear(stockInput);
    await user.type(stockInput, '50');

    // Click Set button
    await user.click(screen.getByText('Set'));

    await waitFor(() => {
      expect(mockSaveForOfflineSync).toHaveBeenCalledWith(
        'inventory',
        'update',
        expect.objectContaining({
          name: 'All-Purpose Flour',
          currentStock: 50,
        })
      );
    });
  });

  it('displays summary statistics', async () => {
    render(<MobileInventoryManager />);
    
    await waitFor(() => {
      expect(screen.getByText('4')).toBeInTheDocument(); // Total Items
      expect(screen.getByText('Total Items')).toBeInTheDocument();
      expect(screen.getByText('Low Stock')).toBeInTheDocument();
      expect(screen.getByText('Out of Stock')).toBeInTheDocument();
    });
  });

  it('shows offline indicator when offline', () => {
    vi.mocked(require('../../hooks/useOfflineSync').useOfflineSync).mockReturnValue({
      isOnline: false,
      saveForOfflineSync: vi.fn(),
      isSyncing: false,
    });

    render(<MobileInventoryManager />);
    
    expect(screen.getByText('Offline')).toBeInTheDocument();
  });

  it('has proper touch targets for mobile interactions', async () => {
    render(<MobileInventoryManager />);
    
    await waitFor(() => {
      const updateButtons = screen.getAllByText('Update');
      const buttonStyles = window.getComputedStyle(updateButtons[0]);
      
      // Check minimum height for touch targets
      expect(parseInt(buttonStyles.minHeight)).toBeGreaterThanOrEqual(36);
    });
  });

  it('handles category buttons with proper touch interactions', async () => {
    const user = userEvent.setup();
    render(<MobileInventoryManager />);
    
    await waitFor(() => {
      const categoryButtons = screen.getAllByRole('button');
      const ingredientsButton = categoryButtons.find(button => 
        button.textContent === 'Ingredients'
      );
      
      expect(ingredientsButton).toBeInTheDocument();
      
      // Check that category buttons have touch-friendly styling
      if (ingredientsButton) {
        const buttonStyles = window.getComputedStyle(ingredientsButton);
        expect(buttonStyles.touchAction).toBe('manipulation');
      }
    });
  });
});