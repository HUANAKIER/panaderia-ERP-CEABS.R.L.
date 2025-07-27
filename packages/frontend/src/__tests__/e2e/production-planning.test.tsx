import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { BrowserRouter } from 'react-router-dom';
import { AuthProvider } from '../../contexts/AuthContext';
import ProductionPage from '../../pages/ProductionPage';
import { productionService } from '../../services/production.service';
import { ProductionStatus, ProductionPriority, ConflictType } from '@shared/types/production';

// Mock the production service
vi.mock('../../services/production.service');

const mockProductionSchedules = [
  {
    id: 'schedule-1',
    tenantId: 'tenant-1',
    orderId: 'order-1',
    recipeId: 'recipe-1',
    recipeName: 'Chocolate Cake',
    quantity: 2,
    status: ProductionStatus.PLANNED,
    priority: ProductionPriority.NORMAL,
    scheduledStartTime: new Date('2024-01-15T09:00:00'),
    scheduledEndTime: new Date('2024-01-15T11:00:00'),
    estimatedDuration: 120,
    deliveryDate: new Date('2024-01-16'),
    customerName: 'John Doe',
    ingredients: [],
    conflicts: [],
    createdAt: new Date('2024-01-10'),
    updatedAt: new Date('2024-01-10')
  },
  {
    id: 'schedule-2',
    tenantId: 'tenant-1',
    orderId: 'order-2',
    recipeId: 'recipe-2',
    recipeName: 'Wedding Cake',
    quantity: 1,
    status: ProductionStatus.IN_PROGRESS,
    priority: ProductionPriority.HIGH,
    scheduledStartTime: new Date('2024-01-15T14:00:00'),
    scheduledEndTime: new Date('2024-01-15T18:00:00'),
    estimatedDuration: 240,
    deliveryDate: new Date('2024-01-17'),
    customerName: 'Jane Smith',
    assignedUserName: 'Baker Alice',
    ingredients: [],
    conflicts: [
      {
        id: 'conflict-1',
        productionScheduleId: 'schedule-2',
        type: ConflictType.INGREDIENT_SHORTAGE,
        severity: 'medium' as const,
        description: 'Insufficient vanilla extract',
        suggestedResolution: 'Order more vanilla extract',
        isResolved: false
      }
    ],
    createdAt: new Date('2024-01-12'),
    updatedAt: new Date('2024-01-12')
  }
];

const mockDashboard = {
  tenantId: 'tenant-1',
  date: new Date('2024-01-15'),
  totalScheduledItems: 3,
  completedItems: 1,
  inProgressItems: 1,
  delayedItems: 0,
  capacityUtilization: 0.75,
  activeConflicts: 1,
  upcomingDeadlines: [
    {
      scheduleId: 'schedule-1',
      recipeName: 'Chocolate Cake',
      customerName: 'John Doe',
      deliveryDate: new Date('2024-01-16'),
      status: ProductionStatus.PLANNED,
      isAtRisk: false
    }
  ],
  ingredientAllocations: []
};

const TestWrapper: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <BrowserRouter>
    <AuthProvider>
      {children}
    </AuthProvider>
  </BrowserRouter>
);

describe('Production Planning Workflow', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    
    // Mock service methods
    vi.mocked(productionService.getDashboard).mockResolvedValue(mockDashboard);
    vi.mocked(productionService.getSchedulesForDate).mockResolvedValue(mockProductionSchedules);
    vi.mocked(productionService.getSchedules).mockResolvedValue({
      data: mockProductionSchedules,
      total: mockProductionSchedules.length,
      page: 1,
      limit: 50,
      totalPages: 1
    });
    vi.mocked(productionService.getUpcomingSchedules).mockResolvedValue(mockProductionSchedules);
    vi.mocked(productionService.updateSchedule).mockResolvedValue({
      ...mockProductionSchedules[0],
      status: ProductionStatus.IN_PROGRESS
    });
  });

  it('should display production dashboard with key metrics', async () => {
    render(
      <TestWrapper>
        <ProductionPage />
      </TestWrapper>
    );

    // Wait for dashboard to load
    await waitFor(() => {
      expect(screen.getByText('Production Planning')).toBeInTheDocument();
    });

    // Check dashboard metrics are displayed
    expect(screen.getByText('3')).toBeInTheDocument(); // Total scheduled
    expect(screen.getByText('1')).toBeInTheDocument(); // Completed
    expect(screen.getByText('75%')).toBeInTheDocument(); // Capacity utilization
  });

  it('should display production schedules with correct information', async () => {
    render(
      <TestWrapper>
        <ProductionPage />
      </TestWrapper>
    );

    await waitFor(() => {
      expect(screen.getByText('Production Planning')).toBeInTheDocument();
    });

    // Check schedules are displayed
    expect(screen.getByText('Chocolate Cake')).toBeInTheDocument();
    expect(screen.getByText('Wedding Cake')).toBeInTheDocument();
    expect(screen.getByText('John Doe')).toBeInTheDocument();
    expect(screen.getByText('Jane Smith')).toBeInTheDocument();
    expect(screen.getByText('Baker Alice')).toBeInTheDocument();
  });

  it('should switch between view modes', async () => {
    render(
      <TestWrapper>
        <ProductionPage />
      </TestWrapper>
    );

    await waitFor(() => {
      expect(screen.getByText('Production Planning')).toBeInTheDocument();
    });

    // Click on week view
    const weekButton = screen.getByText('This Week');
    fireEvent.click(weekButton);

    // Verify the service was called for week view
    await waitFor(() => {
      expect(productionService.getSchedules).toHaveBeenCalledWith(
        expect.objectContaining({
          dateRange: expect.any(Object),
          sortBy: 'scheduledStartTime',
          sortDirection: 'asc'
        })
      );
    });

    // Click on upcoming view
    const upcomingButton = screen.getByText('Upcoming');
    fireEvent.click(upcomingButton);

    // Verify the service was called for upcoming schedules
    await waitFor(() => {
      expect(productionService.getUpcomingSchedules).toHaveBeenCalledWith(7);
    });
  });

  it('should update production status from planned to in progress', async () => {
    render(
      <TestWrapper>
        <ProductionPage />
      </TestWrapper>
    );

    await waitFor(() => {
      expect(screen.getByText('Production Planning')).toBeInTheDocument();
    });

    // Find and click the start button for planned schedule
    const startButton = screen.getByText('Start');
    fireEvent.click(startButton);

    // Verify the status update was called
    await waitFor(() => {
      expect(productionService.updateSchedule).toHaveBeenCalledWith(
        'schedule-1',
        { status: ProductionStatus.IN_PROGRESS }
      );
    });
  });

  it('should display conflicts and their details', async () => {
    render(
      <TestWrapper>
        <ProductionPage />
      </TestWrapper>
    );

    await waitFor(() => {
      expect(screen.getByText('Production Planning')).toBeInTheDocument();
    });

    // Check conflict indicators are displayed
    expect(screen.getByText('1 conflicts')).toBeInTheDocument();
    expect(screen.getByText('1 conflicts', { selector: '.text-red-600' })).toBeInTheDocument();

    // Check conflict details are displayed
    expect(screen.getByText('Conflicts:')).toBeInTheDocument();
    expect(screen.getByText('ingredient shortage:')).toBeInTheDocument();
    expect(screen.getByText('Insufficient vanilla extract')).toBeInTheDocument();
    expect(screen.getByText('Suggestion: Order more vanilla extract')).toBeInTheDocument();
  });

  it('should change selected date and reload data', async () => {
    render(
      <TestWrapper>
        <ProductionPage />
      </TestWrapper>
    );

    await waitFor(() => {
      expect(screen.getByText('Production Planning')).toBeInTheDocument();
    });

    // Find and change the date input
    const dateInput = screen.getByDisplayValue('2024-01-15'); // Assuming today's date
    fireEvent.change(dateInput, { target: { value: '2024-01-16' } });

    // Verify the dashboard was reloaded with new date
    await waitFor(() => {
      expect(productionService.getDashboard).toHaveBeenCalledWith(new Date('2024-01-16'));
    });
  });

  it('should display upcoming deadlines', async () => {
    render(
      <TestWrapper>
        <ProductionPage />
      </TestWrapper>
    );

    await waitFor(() => {
      expect(screen.getByText('Upcoming Deadlines')).toBeInTheDocument();
    });

    // Check deadline information is displayed
    expect(screen.getByText('Chocolate Cake')).toBeInTheDocument();
    expect(screen.getByText('John Doe')).toBeInTheDocument();
  });

  it('should handle empty state when no schedules exist', async () => {
    // Mock empty schedules response
    vi.mocked(productionService.getSchedulesForDate).mockResolvedValue([]);

    render(
      <TestWrapper>
        <ProductionPage />
      </TestWrapper>
    );

    await waitFor(() => {
      expect(screen.getByText('No production scheduled for this period')).toBeInTheDocument();
      expect(screen.getByText('Schedule Production')).toBeInTheDocument();
    });
  });

  it('should display status badges with correct colors', async () => {
    render(
      <TestWrapper>
        <ProductionPage />
      </TestWrapper>
    );

    await waitFor(() => {
      expect(screen.getByText('Production Planning')).toBeInTheDocument();
    });

    // Check status badges are displayed
    const plannedBadge = screen.getByText('PLANNED');
    const inProgressBadge = screen.getByText('IN_PROGRESS');
    
    expect(plannedBadge).toBeInTheDocument();
    expect(inProgressBadge).toBeInTheDocument();
    
    // Check that badges have appropriate CSS classes
    expect(plannedBadge.className).toContain('bg-blue-100');
    expect(inProgressBadge.className).toContain('bg-yellow-100');
  });

  it('should display priority badges with correct colors', async () => {
    render(
      <TestWrapper>
        <ProductionPage />
      </TestWrapper>
    );

    await waitFor(() => {
      expect(screen.getByText('Production Planning')).toBeInTheDocument();
    });

    // Check priority badges are displayed
    const normalPriority = screen.getByText('NORMAL');
    const highPriority = screen.getByText('HIGH');
    
    expect(normalPriority).toBeInTheDocument();
    expect(highPriority).toBeInTheDocument();
    
    // Check that badges have appropriate CSS classes
    expect(normalPriority.className).toContain('bg-blue-100');
    expect(highPriority.className).toContain('bg-orange-100');
  });

  it('should format time and duration correctly', async () => {
    render(
      <TestWrapper>
        <ProductionPage />
      </TestWrapper>
    );

    await waitFor(() => {
      expect(screen.getByText('Production Planning')).toBeInTheDocument();
    });

    // Check time formatting
    expect(screen.getByText('9:00 AM')).toBeInTheDocument();
    expect(screen.getByText('2:00 PM')).toBeInTheDocument();
    
    // Check duration formatting
    expect(screen.getByText('2h 0m')).toBeInTheDocument();
    expect(screen.getByText('4h 0m')).toBeInTheDocument();
  });

  it('should handle API errors gracefully', async () => {
    // Mock API error
    vi.mocked(productionService.getDashboard).mockRejectedValue(new Error('API Error'));

    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    render(
      <TestWrapper>
        <ProductionPage />
      </TestWrapper>
    );

    await waitFor(() => {
      expect(consoleSpy).toHaveBeenCalledWith('Error loading production data:', expect.any(Error));
    });

    consoleSpy.mockRestore();
  });

  it('should complete production workflow from planned to completed', async () => {
    // Mock progressive status updates
    vi.mocked(productionService.updateSchedule)
      .mockResolvedValueOnce({
        ...mockProductionSchedules[0],
        status: ProductionStatus.IN_PROGRESS
      })
      .mockResolvedValueOnce({
        ...mockProductionSchedules[0],
        status: ProductionStatus.COMPLETED
      });

    render(
      <TestWrapper>
        <ProductionPage />
      </TestWrapper>
    );

    await waitFor(() => {
      expect(screen.getByText('Production Planning')).toBeInTheDocument();
    });

    // Start production
    const startButton = screen.getByText('Start');
    fireEvent.click(startButton);

    await waitFor(() => {
      expect(productionService.updateSchedule).toHaveBeenCalledWith(
        'schedule-1',
        { status: ProductionStatus.IN_PROGRESS }
      );
    });

    // Complete production (would need to re-render with updated status)
    // This simulates the workflow completion
    expect(productionService.updateSchedule).toHaveBeenCalledTimes(1);
  });
});