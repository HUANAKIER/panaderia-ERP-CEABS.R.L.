import { Workbox } from 'workbox-window';

let wb: Workbox | null = null;

export const registerSW = () => {
  if ('serviceWorker' in navigator) {
    wb = new Workbox('/sw.js');

    wb.addEventListener('controlling', () => {
      window.location.reload();
    });

    wb.addEventListener('waiting', () => {
      // Show update available notification
      const updateAvailable = new CustomEvent('sw-update-available');
      window.dispatchEvent(updateAvailable);
    });

    wb.register();
  }
};

export const updateSW = () => {
  if (wb) {
    wb.addEventListener('controlling', () => {
      window.location.reload();
    });

    wb.messageSkipWaiting();
  }
};

export const isOnline = () => navigator.onLine;

export const addOnlineListener = (callback: () => void) => {
  window.addEventListener('online', callback);
  return () => window.removeEventListener('online', callback);
};

export const addOfflineListener = (callback: () => void) => {
  window.addEventListener('offline', callback);
  return () => window.removeEventListener('offline', callback);
};