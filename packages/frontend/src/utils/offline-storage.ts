import { openDB, DBSchema, IDBPDatabase } from 'idb';

interface OfflineDB extends DBSchema {
  orders: {
    key: string;
    value: {
      id: string;
      data: any;
      timestamp: number;
      synced: boolean;
    };
  };
  inventory: {
    key: string;
    value: {
      id: string;
      data: any;
      timestamp: number;
      synced: boolean;
    };
  };
  customers: {
    key: string;
    value: {
      id: string;
      data: any;
      timestamp: number;
      synced: boolean;
    };
  };
  sync_queue: {
    key: string;
    value: {
      id: string;
      action: 'create' | 'update' | 'delete';
      entity: 'orders' | 'inventory' | 'customers';
      data: any;
      timestamp: number;
    };
  };
}

let db: IDBPDatabase<OfflineDB> | null = null;

export const initOfflineDB = async () => {
  if (db) return db;
  
  db = await openDB<OfflineDB>('bakery-offline-db', 1, {
    upgrade(db) {
      // Create object stores
      if (!db.objectStoreNames.contains('orders')) {
        const ordersStore = db.createObjectStore('orders', { keyPath: 'id' });
        ordersStore.createIndex('timestamp', 'timestamp');
        ordersStore.createIndex('synced', 'synced');
      }
      
      if (!db.objectStoreNames.contains('inventory')) {
        const inventoryStore = db.createObjectStore('inventory', { keyPath: 'id' });
        inventoryStore.createIndex('timestamp', 'timestamp');
        inventoryStore.createIndex('synced', 'synced');
      }
      
      if (!db.objectStoreNames.contains('customers')) {
        const customersStore = db.createObjectStore('customers', { keyPath: 'id' });
        customersStore.createIndex('timestamp', 'timestamp');
        customersStore.createIndex('synced', 'synced');
      }
      
      if (!db.objectStoreNames.contains('sync_queue')) {
        const syncStore = db.createObjectStore('sync_queue', { keyPath: 'id' });
        syncStore.createIndex('timestamp', 'timestamp');
        syncStore.createIndex('entity', 'entity');
      }
    },
  });
  
  return db;
};

export const saveOfflineData = async (
  store: keyof OfflineDB,
  id: string,
  data: any,
  synced = false
) => {
  const database = await initOfflineDB();
  await database.put(store as any, {
    id,
    data,
    timestamp: Date.now(),
    synced,
  });
};

export const getOfflineData = async (store: keyof OfflineDB, id: string) => {
  const database = await initOfflineDB();
  return database.get(store as any, id);
};

export const getAllOfflineData = async (store: keyof OfflineDB) => {
  const database = await initOfflineDB();
  return database.getAll(store as any);
};

export const deleteOfflineData = async (store: keyof OfflineDB, id: string) => {
  const database = await initOfflineDB();
  await database.delete(store as any, id);
};

export const addToSyncQueue = async (
  action: 'create' | 'update' | 'delete',
  entity: 'orders' | 'inventory' | 'customers',
  data: any
) => {
  const database = await initOfflineDB();
  const id = `${entity}-${action}-${Date.now()}-${Math.random()}`;
  
  await database.put('sync_queue', {
    id,
    action,
    entity,
    data,
    timestamp: Date.now(),
  });
  
  return id;
};

export const getSyncQueue = async () => {
  const database = await initOfflineDB();
  return database.getAll('sync_queue');
};

export const removeSyncQueueItem = async (id: string) => {
  const database = await initOfflineDB();
  await database.delete('sync_queue', id);
};

export const clearSyncQueue = async () => {
  const database = await initOfflineDB();
  const tx = database.transaction('sync_queue', 'readwrite');
  await tx.store.clear();
  await tx.done;
};

export const markAsSynced = async (store: keyof OfflineDB, id: string) => {
  const database = await initOfflineDB();
  const item = await database.get(store as any, id);
  if (item) {
    item.synced = true;
    await database.put(store as any, item);
  }
};