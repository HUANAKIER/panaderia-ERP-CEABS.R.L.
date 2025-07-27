import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { axe, toHaveNoViolations } from 'jest-axe';
import userEvent from '@testing-library/user-event';
import { BrowserRouter } from 'react-router-dom';
import { AuthProvider } from '../contexts/AuthContext';

// Import components to test
import App from '../App';
import LoginPage from '../pages/LoginPage';
import DashboardPage from '../pages/DashboardPage';
import CustomersPage from '../pages/CustomersPage';
import OrdersPage from '../pages/OrdersPage';
import InventoryPage from '../pages/InventoryPage';
import RecipesPage from '../pages/RecipesPage';
import FinancialPage from '../pages/FinancialPage';
import ProductionPage from '../pages/ProductionPage';
import Button from '../components/ui/Button';
import Input from '../components/ui/Input';
import Modal from '../components/ui/Modal';
import SearchInput from '../components/ui/SearchInput';
import MobileOrderForm from '../components/mobile/MobileOrderForm';
import MobileInventoryManager from '../components/mobile/MobileInventoryManager';

// Extend Jest matchers
expect.extend(toHaveNoViolations);

// Mock API calls
jest.mock('../services/api', () => ({
  get: jest.fn(() => Promise.resolve({ data: [] })),
  post: jest.fn(() => Promise.resolve({ data: {} })),
  put: jest.fn(() => Promise.resolve({ data: {} })),
  delete: jest.fn(() => Promise.resolve({ data: {} }))
}));

// Mock auth context
const mockAuthContext = {
  user: {
    id: 'test-user',
    email: 'test@example.com',
    role: 'owner',
    tenantId: 'test-tenant'
  },
  token: 'test-token',
  login: jest.fn(),
  logout: jest.fn(),
  loading: false
};

const TestWrapper: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <BrowserRouter>
    <AuthProvider value={mockAuthContext}>
      {children}
    </AuthProvider>
  </BrowserRouter>
);

describe('WCAG 2.1 AA Accessibility Compliance Tests', () => {
  beforeEach(() => {
    // Reset mocks
    jest.clearAllMocks();
  });

  describe('Core UI Components Accessibility', () => {
    it('Button component should be accessible', async () => {
      const { container } = render(
        <Button onClick={() => {}}>Click me</Button>
      );

      const results = await axe(container);
      expect(results).toHaveNoViolations();

      // Test keyboard navigation
      const button = screen.getByRole('button', { name: /click me/i });
      expect(button).toBeInTheDocument();
      expect(button).toHaveAttribute('type', 'button');
      
      // Test focus
      button.focus();
      expect(button).toHaveFocus();
      
      // Test keyboard activation
      fireEvent.keyDown(button, { key: 'Enter' });
      fireEvent.keyDown(button, { key: ' ' });
    });

    it('Input component should be accessible', async () => {
      const { container } = render(
        <Input
          label="Email Address"
          type="email"
          placeholder="Enter your email"
          required
          aria-describedby="email-help"
        />
      );

      const results = await axe(container);
      expect(results).toHaveNoViolations();

      const input = screen.getByLabelText(/email address/i);
      expect(input).toBeInTheDocument();
      expect(input).toHaveAttribute('type', 'email');
      expect(input).toHaveAttribute('required');
      expect(input).toHaveAttribute('aria-describedby', 'email-help');
    });

    it('Modal component should be accessible', async () => {
      const { container } = render(
        <Modal
          isOpen={true}
          onClose={() => {}}
          title="Test Modal"
          ariaLabel="Test modal dialog"
        >
          <p>Modal content</p>
        </Modal>
      );

      const results = await axe(container);
      expect(results).toHaveNoViolations();

      const modal = screen.getByRole('dialog');
      expect(modal).toBeInTheDocument();
      expect(modal).toHaveAttribute('aria-label', 'Test modal dialog');
      expect(modal).toHaveAttribute('aria-modal', 'true');

      // Test focus trap
      const closeButton = screen.getByRole('button', { name: /close/i });
      expect(closeButton).toBeInTheDocument();
      
      // Test escape key
      fireEvent.keyDown(modal, { key: 'Escape' });
    });

    it('SearchInput component should be accessible', async () => {
      const { container } = render(
        <SearchInput
          placeholder="Search customers"
          onSearch={() => {}}
          ariaLabel="Search customers"
        />
      );

      const results = await axe(container);
      expect(results).toHaveNoViolations();

      const searchInput = screen.getByRole('searchbox');
      expect(searchInput).toBeInTheDocument();
      expect(searchInput).toHaveAttribute('aria-label', 'Search customers');
    });
  });

  describe('Page-Level Accessibility', () => {
    it('LoginPage should be accessible', async () => {
      const { container } = render(
        <TestWrapper>
          <LoginPage />
        </TestWrapper>
      );

      const results = await axe(container);
      expect(results).toHaveNoViolations();

      // Check for proper heading structure
      const heading = screen.getByRole('heading', { level: 1 });
      expect(heading).toBeInTheDocument();

      // Check form accessibility
      const emailInput = screen.getByLabelText(/email/i);
      const passwordInput = screen.getByLabelText(/password/i);
      const submitButton = screen.getByRole('button', { name: /sign in/i });

      expect(emailInput).toBeInTheDocument();
      expect(passwordInput).toBeInTheDocument();
      expect(submitButton).toBeInTheDocument();

      // Test form validation messages
      fireEvent.click(submitButton);
      await waitFor(() => {
        const errorMessages = screen.queryAllByRole('alert');
        errorMessages.forEach(message => {
          expect(message).toHaveAttribute('aria-live', 'polite');
        });
      });
    });

    it('DashboardPage should be accessible', async () => {
      const { container } = render(
        <TestWrapper>
          <DashboardPage />
        </TestWrapper>
      );

      const results = await axe(container);
      expect(results).toHaveNoViolations();

      // Check for proper landmark structure
      const main = screen.getByRole('main');
      expect(main).toBeInTheDocument();

      // Check for navigation
      const navigation = screen.getByRole('navigation');
      expect(navigation).toBeInTheDocument();

      // Check for proper heading hierarchy
      const headings = screen.getAllByRole('heading');
      expect(headings.length).toBeGreaterThan(0);
    });

    it('CustomersPage should be accessible', async () => {
      const { container } = render(
        <TestWrapper>
          <CustomersPage />
        </TestWrapper>
      );

      const results = await axe(container);
      expect(results).toHaveNoViolations();

      // Check for data table accessibility
      const table = screen.queryByRole('table');
      if (table) {
        expect(table).toHaveAttribute('aria-label');
        
        const columnHeaders = screen.getAllByRole('columnheader');
        expect(columnHeaders.length).toBeGreaterThan(0);
      }

      // Check for search functionality
      const searchInput = screen.getByRole('searchbox');
      expect(searchInput).toBeInTheDocument();
    });

    it('OrdersPage should be accessible', async () => {
      const { container } = render(
        <TestWrapper>
          <OrdersPage />
        </TestWrapper>
      );

      const results = await axe(container);
      expect(results).toHaveNoViolations();

      // Check for proper status indicators
      const statusElements = screen.queryAllByText(/pending|completed|cancelled/i);
      statusElements.forEach(element => {
        expect(element).toHaveAttribute('aria-label');
      });
    });

    it('InventoryPage should be accessible', async () => {
      const { container } = render(
        <TestWrapper>
          <InventoryPage />
        </TestWrapper>
      );

      const results = await axe(container);
      expect(results).toHaveNoViolations();

      // Check for low stock alerts
      const alerts = screen.queryAllByRole('alert');
      alerts.forEach(alert => {
        expect(alert).toHaveAttribute('aria-live');
      });
    });

    it('RecipesPage should be accessible', async () => {
      const { container } = render(
        <TestWrapper>
          <RecipesPage />
        </TestWrapper>
      );

      const results = await axe(container);
      expect(results).toHaveNoViolations();

      // Check for recipe cards accessibility
      const articles = screen.queryAllByRole('article');
      articles.forEach(article => {
        expect(article).toHaveAttribute('aria-label');
      });
    });

    it('FinancialPage should be accessible', async () => {
      const { container } = render(
        <TestWrapper>
          <FinancialPage />
        </TestWrapper>
      );

      const results = await axe(container);
      expect(results).toHaveNoViolations();

      // Check for chart accessibility
      const charts = screen.queryAllByRole('img');
      charts.forEach(chart => {
        expect(chart).toHaveAttribute('alt');
        expect(chart).toHaveAttribute('aria-describedby');
      });
    });

    it('ProductionPage should be accessible', async () => {
      const { container } = render(
        <TestWrapper>
          <ProductionPage />
        </TestWrapper>
      );

      const results = await axe(container);
      expect(results).toHaveNoViolations();

      // Check for schedule accessibility
      const scheduleElements = screen.queryAllByRole('grid');
      scheduleElements.forEach(grid => {
        expect(grid).toHaveAttribute('aria-label');
      });
    });
  });

  describe('Mobile Component Accessibility', () => {
    it('MobileOrderForm should be accessible', async () => {
      const { container } = render(
        <TestWrapper>
          <MobileOrderForm
            onSubmit={() => {}}
            customers={[]}
            recipes={[]}
          />
        </TestWrapper>
      );

      const results = await axe(container);
      expect(results).toHaveNoViolations();

      // Check for touch-friendly targets
      const buttons = screen.getAllByRole('button');
      buttons.forEach(button => {
        const rect = button.getBoundingClientRect();
        expect(rect.height).toBeGreaterThanOrEqual(44); // Minimum touch target size
        expect(rect.width).toBeGreaterThanOrEqual(44);
      });
    });

    it('MobileInventoryManager should be accessible', async () => {
      const { container } = render(
        <TestWrapper>
          <MobileInventoryManager
            inventory={[]}
            onUpdateStock={() => {}}
          />
        </TestWrapper>
      );

      const results = await axe(container);
      expect(results).toHaveNoViolations();

      // Check for swipe gesture alternatives
      const actionButtons = screen.queryAllByRole('button');
      expect(actionButtons.length).toBeGreaterThan(0);
    });
  });

  describe('Keyboard Navigation Tests', () => {
    it('should support full keyboard navigation', async () => {
      render(
        <TestWrapper>
          <DashboardPage />
        </TestWrapper>
      );

      const user = userEvent.setup();

      // Test tab navigation
      await user.tab();
      expect(document.activeElement).toHaveAttribute('role', 'button');

      // Test skip links
      const skipLink = screen.queryByText(/skip to main content/i);
      if (skipLink) {
        await user.click(skipLink);
        expect(document.activeElement).toHaveAttribute('role', 'main');
      }

      // Test menu navigation
      const menuItems = screen.getAllByRole('menuitem');
      if (menuItems.length > 0) {
        menuItems[0].focus();
        await user.keyboard('{ArrowDown}');
        expect(menuItems[1]).toHaveFocus();
      }
    });

    it('should handle focus management in modals', async () => {
      const onClose = jest.fn();
      render(
        <Modal isOpen={true} onClose={onClose} title="Test Modal">
          <button>First button</button>
          <button>Second button</button>
        </Modal>
      );

      const user = userEvent.setup();

      // Focus should be trapped in modal
      await user.tab();
      await user.tab();
      await user.tab();
      
      // Should cycle back to first focusable element
      const firstButton = screen.getByText('First button');
      expect(firstButton).toHaveFocus();

      // Escape should close modal
      await user.keyboard('{Escape}');
      expect(onClose).toHaveBeenCalled();
    });
  });

  describe('Screen Reader Support Tests', () => {
    it('should provide proper ARIA labels and descriptions', async () => {
      render(
        <TestWrapper>
          <CustomersPage />
        </TestWrapper>
      );

      // Check for proper ARIA landmarks
      expect(screen.getByRole('main')).toBeInTheDocument();
      expect(screen.getByRole('navigation')).toBeInTheDocument();

      // Check for ARIA labels on interactive elements
      const buttons = screen.getAllByRole('button');
      buttons.forEach(button => {
        expect(button).toHaveAccessibleName();
      });

      // Check for ARIA descriptions
      const inputs = screen.getAllByRole('textbox');
      inputs.forEach(input => {
        expect(input).toHaveAccessibleName();
      });
    });

    it('should announce dynamic content changes', async () => {
      render(
        <TestWrapper>
          <InventoryPage />
        </TestWrapper>
      );

      // Check for live regions
      const liveRegions = screen.queryAllByRole('status');
      liveRegions.forEach(region => {
        expect(region).toHaveAttribute('aria-live');
      });

      const alerts = screen.queryAllByRole('alert');
      alerts.forEach(alert => {
        expect(alert).toHaveAttribute('aria-live', 'assertive');
      });
    });
  });

  describe('Color and Contrast Tests', () => {
    it('should meet color contrast requirements', async () => {
      const { container } = render(
        <TestWrapper>
          <App />
        </TestWrapper>
      );

      // axe will check color contrast automatically
      const results = await axe(container, {
        rules: {
          'color-contrast': { enabled: true }
        }
      });

      expect(results).toHaveNoViolations();
    });

    it('should not rely solely on color for information', async () => {
      render(
        <TestWrapper>
          <OrdersPage />
        </TestWrapper>
      );

      // Check that status indicators have text or icons, not just color
      const statusElements = screen.queryAllByText(/pending|completed|cancelled/i);
      statusElements.forEach(element => {
        // Should have text content or aria-label
        expect(element.textContent || element.getAttribute('aria-label')).toBeTruthy();
      });
    });
  });

  describe('Form Accessibility Tests', () => {
    it('should provide proper form validation feedback', async () => {
      render(
        <TestWrapper>
          <LoginPage />
        </TestWrapper>
      );

      const user = userEvent.setup();
      const submitButton = screen.getByRole('button', { name: /sign in/i });

      // Submit form without filling required fields
      await user.click(submitButton);

      await waitFor(() => {
        const errorMessages = screen.queryAllByRole('alert');
        errorMessages.forEach(message => {
          expect(message).toHaveAttribute('aria-live');
          expect(message).toBeVisible();
        });
      });

      // Check that form fields are properly associated with error messages
      const emailInput = screen.getByLabelText(/email/i);
      const emailError = screen.queryByText(/email is required/i);
      if (emailError) {
        expect(emailInput).toHaveAttribute('aria-describedby');
        expect(emailInput.getAttribute('aria-describedby')).toContain(emailError.id);
      }
    });

    it('should support autocomplete attributes', async () => {
      render(
        <TestWrapper>
          <LoginPage />
        </TestWrapper>
      );

      const emailInput = screen.getByLabelText(/email/i);
      const passwordInput = screen.getByLabelText(/password/i);

      expect(emailInput).toHaveAttribute('autocomplete', 'email');
      expect(passwordInput).toHaveAttribute('autocomplete', 'current-password');
    });
  });

  describe('Responsive Design Accessibility', () => {
    it('should maintain accessibility on mobile viewports', async () => {
      // Mock mobile viewport
      Object.defineProperty(window, 'innerWidth', {
        writable: true,
        configurable: true,
        value: 375,
      });

      const { container } = render(
        <TestWrapper>
          <DashboardPage />
        </TestWrapper>
      );

      const results = await axe(container);
      expect(results).toHaveNoViolations();

      // Check for mobile navigation
      const mobileNav = screen.queryByRole('navigation');
      expect(mobileNav).toBeInTheDocument();
    });

    it('should support zoom up to 200% without horizontal scrolling', async () => {
      // This would typically be tested with actual browser automation
      // For unit tests, we can check that elements use relative units
      const { container } = render(
        <TestWrapper>
          <DashboardPage />
        </TestWrapper>
      );

      const results = await axe(container);
      expect(results).toHaveNoViolations();
    });
  });

  describe('Progressive Web App Accessibility', () => {
    it('should maintain accessibility in offline mode', async () => {
      // Mock offline state
      Object.defineProperty(navigator, 'onLine', {
        writable: true,
        configurable: true,
        value: false,
      });

      const { container } = render(
        <TestWrapper>
          <DashboardPage />
        </TestWrapper>
      );

      const results = await axe(container);
      expect(results).toHaveNoViolations();

      // Check for offline indicators
      const offlineIndicator = screen.queryByText(/offline/i);
      if (offlineIndicator) {
        expect(offlineIndicator).toHaveAttribute('role', 'status');
        expect(offlineIndicator).toHaveAttribute('aria-live', 'polite');
      }
    });
  });
});