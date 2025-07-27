import { useState, useEffect, useCallback } from 'react';
import { useOnlineStatus } from 'react-use';
import {
  getSyncQueue,
  removeSyncQueueItem,
  addToSyncQueue,
  saveOfflineData,
  getOfflineData,
  markAsSynced,
} from '../utils/offline-storage';
import { api } from '../services/api';

export const useOfflineSync = () => {
  const isOnline = useOnlineStatus();
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [pendingItems, setPendingItems] = useState(0);

  const updatePendingCount = useCallback(async () => {
    try {
      const queue = await getSyncQueue();
      setPendingItems(queue.length);
    } catch (error) {
      console.error('Error updating pending count:', error);
    }
  }, []);

  const syncData = useCallback(async () => {
    if (!isOnline || isSyncing) return;

    setIsSyncing(true);
    setSyncError(null);

    try {
      const queue = await getSyncQueue();
      
      for (const item of queue) {
        try {
          let response;
          const endpoint = `/api/${item.entity}`;
          
          switch (item.action) {
            case 'create':
              response = await api.post(endpoint, item.data);
              break;
            case 'update':
              response = await api.put(`${endpoint}/${item.data.id}`, item.data);
              break;
            case 'delete':
              response = await api.delete(`${endpoint}/${item.data.id}`);
              break;
          }

          // Mark as synced in offline storage
          if (item.action !== 'delete' && response?.data) {
            await markAsSynced(item.entity, item.data.id);
          }

          // Remove from sync queue
          await removeSyncQueueItem(item.id);
        } catch (error) {
          console.error(`Failed to sync ${item.entity} ${item.action}:`, error);
          // Continue with other items
        }
      }

      await updatePendingCount();
    } catch (error) {
      setSyncError('Failed to sync data');
      console.error('Sync error:', error);
    } finally {
      setIsSyncing(false);
    }
  }, [isOnline, isSyncing, updatePendingCount]);

  const saveForOfflineSync = useCallback(async (
    entity: 'orders' | 'inventory' | 'customers',
    action: 'create' | 'update' | 'delete',
    data: any
  ) => {
    try {
      // Save to offline storage
      if (action !== 'delete') {
        await saveOfflineData(entity, data.id, data, false);
      }

      // Add to sync queue
      await addToSyncQueue(action, entity, data);
      await updatePendingCount();

      // Try to sync immediately if online
      if (isOnline) {
        syncData();
      }
    } catch (error) {
      console.error('Error saving for offline sync:', error);
      throw error;
    }
  }, [isOnline, syncData, updatePendingCount]);

  const getOfflineFirst = useCallback(async (
    entity: 'orders' | 'inventory' | 'customers',
    id: string
  ) => {
    try {
      // Try offline first
      const offlineData = await getOfflineData(entity, id);
      if (offlineData && offlineData.data) {
        return offlineData.data;
      }

      // Fallback to API if online
      if (isOnline) {
        const response = await api.get(`/api/${entity}/${id}`);
        // Cache the result
        await saveOfflineData(entity, id, response.data, true);
        return response.data;
      }

      return null;
    } catch (error) {
      console.error(`Error getting ${entity} data:`, error);
      return null;
    }
  }, [isOnline]);

  // Auto-sync when coming back online
  useEffect(() => {
    if (isOnline && !isSyncing) {
      syncData();
    }
  }, [isOnline, isSyncing, syncData]);

  // Update pending count on mount
  useEffect(() => {
    updatePendingCount();
  }, [updatePendingCount]);

  return {
    isOnline,
    isSyncing,
    syncError,
    pendingItems,
    syncData,
    saveForOfflineSync,
    getOfflineFirst,
  };
};