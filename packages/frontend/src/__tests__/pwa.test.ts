import { vi, describe, it, expect, beforeEach } from 'vitest';
import { registerSW, updateSW, isOnline, addOnlineListener, addOfflineListener } from '../utils/pwa';

// Mock Workbox
const mockWorkbox = {
  addEventListener: vi.fn(),
  register: vi.fn(),
  messageSkipWaiting: vi.fn(),
};

vi.mock('workbox-window', () => ({
  Workbox: vi.fn(() => mockWorkbox),
}));

// Mock navigator
Object.defineProperty(window, 'navigator', {
  value: {
    serviceWorker: {
      register: vi.fn(),
    },
    onLine: true,
  },
  writable: true,
});

describe('PWA Utils', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // Reset navigator.onLine
    Object.defineProperty(window.navigator, 'onLine', {
      value: true,
      writable: true,
    });
  });

  describe('registerSW', () => {
    it('registers service worker when supported', () => {
      registerSW();
      
      expect(mockWorkbox.register).toHaveBeenCalled();
      expect(mockWorkbox.addEventListener).toHaveBeenCalledWith('controlling', expect.any(Function));
      expect(mockWorkbox.addEventListener).toHaveBeenCalledWith('waiting', expect.any(Function));
    });

    it('does not register when service worker is not supported', () => {
      // Mock unsupported environment
      const originalServiceWorker = window.navigator.serviceWorker;
      // @ts-ignore
      delete window.navigator.serviceWorker;

      registerSW();

      expect(mockWorkbox.register).not.toHaveBeenCalled();

      // Restore
      window.navigator.serviceWorker = originalServiceWorker;
    });

    it('dispatches update event when waiting', () => {
      const dispatchEventSpy = vi.spyOn(window, 'dispatchEvent');
      
      registerSW();
      
      // Simulate waiting event
      const waitingCallback = mockWorkbox.addEventListener.mock.calls.find(
        call => call[0] === 'waiting'
      )?.[1];
      
      if (waitingCallback) {
        waitingCallback();
        expect(dispatchEventSpy).toHaveBeenCalledWith(
          expect.objectContaining({
            type: 'sw-update-available',
          })
        );
      }
    });
  });

  describe('updateSW', () => {
    it('sends skip waiting message', () => {
      registerSW(); // Initialize workbox
      updateSW();
      
      expect(mockWorkbox.messageSkipWaiting).toHaveBeenCalled();
    });

    it('handles case when workbox is not initialized', () => {
      // Don't call registerSW first
      expect(() => updateSW()).not.toThrow();
    });
  });

  describe('isOnline', () => {
    it('returns true when online', () => {
      Object.defineProperty(window.navigator, 'onLine', {
        value: true,
        writable: true,
      });
      
      expect(isOnline()).toBe(true);
    });

    it('returns false when offline', () => {
      Object.defineProperty(window.navigator, 'onLine', {
        value: false,
        writable: true,
      });
      
      expect(isOnline()).toBe(false);
    });
  });

  describe('addOnlineListener', () => {
    it('adds online event listener', () => {
      const addEventListenerSpy = vi.spyOn(window, 'addEventListener');
      const callback = vi.fn();
      
      const removeListener = addOnlineListener(callback);
      
      expect(addEventListenerSpy).toHaveBeenCalledWith('online', callback);
      expect(typeof removeListener).toBe('function');
    });

    it('removes online event listener', () => {
      const removeEventListenerSpy = vi.spyOn(window, 'removeEventListener');
      const callback = vi.fn();
      
      const removeListener = addOnlineListener(callback);
      removeListener();
      
      expect(removeEventListenerSpy).toHaveBeenCalledWith('online', callback);
    });
  });

  describe('addOfflineListener', () => {
    it('adds offline event listener', () => {
      const addEventListenerSpy = vi.spyOn(window, 'addEventListener');
      const callback = vi.fn();
      
      const removeListener = addOfflineListener(callback);
      
      expect(addEventListenerSpy).toHaveBeenCalledWith('offline', callback);
      expect(typeof removeListener).toBe('function');
    });

    it('removes offline event listener', () => {
      const removeEventListenerSpy = vi.spyOn(window, 'removeEventListener');
      const callback = vi.fn();
      
      const removeListener = addOfflineListener(callback);
      removeListener();
      
      expect(removeEventListenerSpy).toHaveBeenCalledWith('offline', callback);
    });
  });
});