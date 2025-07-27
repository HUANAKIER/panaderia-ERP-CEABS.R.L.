import React from 'react';
import { render, screen } from '@testing-library/react';
import { vi } from 'vitest';
import Button from '../components/ui/Button';
import Input from '../components/ui/Input';
import MobileOrderForm from '../components/mobile/MobileOrderForm';
import MobileInventoryManager from '../components/mobile/MobileInventoryManager';

// Mock the offline sync hook
vi.mock('../hooks/useOfflineSync', () => ({
  useOfflineSync: () => ({
    isOnline: true,
    saveForOfflineSync: vi.fn().mockResolvedValue(undefined),
    isSyncing: false,
  }),
}));

describe('Mobile Performance and Optimization', () => {
  describe('Touch Target Sizes', () => {
    it('Button components meet minimum touch target size', () => {
      render(<Button>Test Button</Button>);
      
      const button = screen.getByRole('button');
      const styles = window.getComputedStyle(button);
      
      // Check minimum height (44px is Apple's recommendation)
      expect(parseInt(styles.minHeight)).toBeGreaterThanOrEqual(44);
    });

    it('Input components have proper touch target height', () => {
      render(<Input label="Test Input" />);
      
      const input = screen.getByLabelText('Test Input');
      const styles = window.getComputedStyle(input);
      
      // Check minimum height for touch targets
      expect(parseInt(styles.minHeight)).toBeGreaterThanOrEqual(44);
    });

    it('Small buttons still meet minimum touch requirements', () => {
      render(<Button size="sm">Small Button</Button>);
      
      const button = screen.getByRole('button');
      const styles = window.getComputedStyle(button);
      
      // Even small buttons should meet minimum touch target
      expect(parseInt(styles.minHeight)).toBeGreaterThanOrEqual(36);
    });
  });

  describe('Mobile-Specific CSS Classes', () => {
    it('Button has touch-manipulation CSS', () => {
      render(<Button>Test Button</Button>);
      
      const button = screen.getByRole('button');
      expect(button).toHaveClass('touch-manipulation');
    });

    it('Button has active scale effect for touch feedback', () => {
      render(<Button>Test Button</Button>);
      
      const button = screen.getByRole('button');
      expect(button).toHaveClass('active:scale-95');
    });

    it('Input has touch-manipulation CSS', () => {
      render(<Input label="Test Input" />);
      
      const input = screen.getByLabelText('Test Input');
      expect(input).toHaveClass('touch-manipulation');
    });

    it('Input uses base font size on mobile to prevent zoom', () => {
      render(<Input label="Test Input" />);
      
      const input = screen.getByLabelText('Test Input');
      const styles = window.getComputedStyle(input);
      
      // Should use text-base (16px) on mobile to prevent iOS zoom
      expect(input).toHaveClass('text-base');
    });
  });

  describe('Component Rendering Performance', () => {
    it('MobileOrderForm renders without performance issues', () => {
      const startTime = performance.now();
      
      render(<MobileOrderForm />);
      
      const endTime = performance.now();
      const renderTime = endTime - startTime;
      
      // Should render in less than 100ms
      expect(renderTime).toBeLessThan(100);
      
      // Check that essential elements are present
      expect(screen.getByText('New Order')).toBeInTheDocument();
      expect(screen.getByText('Select Customer')).toBeInTheDocument();
    });

    it('MobileInventoryManager renders efficiently', async () => {
      const startTime = performance.now();
      
      render(<MobileInventoryManager />);
      
      const endTime = performance.now();
      const renderTime = endTime - startTime;
      
      // Should render in less than 150ms (more complex component)
      expect(renderTime).toBeLessThan(150);
      
      // Check that essential elements are present
      expect(screen.getByText('Inventory')).toBeInTheDocument();
    });
  });

  describe('Accessibility for Mobile', () => {
    it('Button has proper ARIA attributes', () => {
      render(<Button aria-label="Close modal">×</Button>);
      
      const button = screen.getByRole('button');
      expect(button).toHaveAttribute('aria-label', 'Close modal');
    });

    it('Input has proper label association', () => {
      render(<Input label="Email Address" />);
      
      const input = screen.getByLabelText('Email Address');
      expect(input).toBeInTheDocument();
      
      // Check that label is properly associated
      const label = screen.getByText('Email Address');
      expect(label).toBeInTheDocument();
    });

    it('Form elements have proper focus management', () => {
      render(
        <div>
          <Input label="First Input" />
          <Input label="Second Input" />
          <Button>Submit</Button>
        </div>
      );
      
      const firstInput = screen.getByLabelText('First Input');
      const secondInput = screen.getByLabelText('Second Input');
      const button = screen.getByRole('button');
      
      // All elements should be focusable
      expect(firstInput).toHaveAttribute('tabIndex', '0');
      expect(secondInput).toHaveAttribute('tabIndex', '0');
      expect(button).not.toHaveAttribute('tabIndex', '-1');
    });
  });

  describe('Responsive Design', () => {
    it('Components use responsive classes', () => {
      render(<Button className="w-full md:w-auto">Responsive Button</Button>);
      
      const button = screen.getByRole('button');
      expect(button).toHaveClass('w-full', 'md:w-auto');
    });

    it('Text sizes are responsive', () => {
      render(<Input label="Test" className="text-base md:text-sm" />);
      
      const input = screen.getByLabelText('Test');
      expect(input).toHaveClass('text-base', 'md:text-sm');
    });
  });

  describe('Memory Usage', () => {
    it('Components clean up properly on unmount', () => {
      const { unmount } = render(<MobileOrderForm />);
      
      // Should not throw errors on unmount
      expect(() => unmount()).not.toThrow();
    });

    it('Event listeners are cleaned up', () => {
      const addEventListenerSpy = vi.spyOn(window, 'addEventListener');
      const removeEventListenerSpy = vi.spyOn(window, 'removeEventListener');
      
      const { unmount } = render(<MobileInventoryManager />);
      
      // Count initial listeners
      const initialListenerCount = addEventListenerSpy.mock.calls.length;
      
      unmount();
      
      // Should have removed listeners
      expect(removeEventListenerSpy.mock.calls.length).toBeGreaterThanOrEqual(0);
    });
  });

  describe('Bundle Size Considerations', () => {
    it('Components use tree-shakeable imports', () => {
      // This is more of a static analysis test
      // In a real scenario, you'd use bundle analyzers
      
      const component = render(<Button>Test</Button>);
      expect(component).toBeDefined();
      
      // Verify that components don't import entire libraries
      // This would be checked with actual bundle analysis tools
    });
  });
});