const FILES_DB_NAME = 'myspace_os_files_v1';
const FILES_DB_VERSION = 1;
const FILES_STORE_NAME = 'file_blobs';

export interface StoredFileBlobRecord {
  id: string;
  blob: Blob;
  updatedAt: string;
}

export interface StorageEstimateInfo {
  supported: boolean;
  usageBytes: number | null;
  quotaBytes: number | null;
}

function resolveIndexedDb(customFactory?: IDBFactory): IDBFactory | null {
  try {
    const factory = customFactory ?? (typeof globalThis !== 'undefined' ? globalThis.indexedDB : undefined);
    return factory ?? null;
  } catch {
    return null;
  }
}

export function isIndexedDbAvailable(customFactory?: IDBFactory): boolean {
  return resolveIndexedDb(customFactory) !== null;
}

function openFilesDatabase(customFactory?: IDBFactory): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const factory = resolveIndexedDb(customFactory);
    if (!factory) {
      reject(new Error('IndexedDB is not available in this environment.'));
      return;
    }

    try {
      const request = factory.open(FILES_DB_NAME, FILES_DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(FILES_STORE_NAME)) {
          db.createObjectStore(FILES_STORE_NAME, { keyPath: 'id' });
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error ?? new Error('Failed to open IndexedDB.'));
    } catch (err) {
      reject(err instanceof Error ? err : new Error('Failed to initialize IndexedDB.'));
    }
  });
}

async function withStore<T>(
  mode: IDBTransactionMode,
  operation: (store: IDBObjectStore) => IDBRequest<T>,
  customFactory?: IDBFactory
): Promise<T> {
  const db = await openFilesDatabase(customFactory);
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(FILES_STORE_NAME, mode);
      const store = tx.objectStore(FILES_STORE_NAME);
      const request = operation(store);

      let resultValue: T;
      let hasResult = false;

      request.onsuccess = () => {
        resultValue = request.result;
        hasResult = true;
      };
      request.onerror = () => {
        reject(request.error ?? new Error('IndexedDB request failed.'));
      };
      tx.oncomplete = () => {
        resolve(hasResult ? resultValue : (request.result as T));
      };
      tx.onerror = () => {
        reject(tx.error ?? new Error('IndexedDB transaction failed.'));
      };
      tx.onabort = () => {
        reject(tx.error ?? new Error('IndexedDB transaction aborted.'));
      };
    });
  } finally {
    db.close();
  }
}

export async function putFileBlob(
  id: string,
  blob: Blob,
  customFactory?: IDBFactory
): Promise<boolean> {
  try {
    const record: StoredFileBlobRecord = {
      id,
      blob,
      updatedAt: new Date().toISOString(),
    };
    await withStore('readwrite', (store) => store.put(record), customFactory);
    return true;
  } catch {
    return false;
  }
}

export async function getFileBlob(
  id: string,
  customFactory?: IDBFactory
): Promise<Blob | null> {
  try {
    const record = await withStore<StoredFileBlobRecord | undefined>(
      'readonly',
      (store) => store.get(id),
      customFactory
    );
    return record?.blob ?? null;
  } catch {
    return null;
  }
}

export async function deleteFileBlob(id: string, customFactory?: IDBFactory): Promise<boolean> {
  try {
    await withStore('readwrite', (store) => store.delete(id), customFactory);
    return true;
  } catch {
    return false;
  }
}

export async function listStoredFileIds(customFactory?: IDBFactory): Promise<string[]> {
  try {
    const keys = await withStore<IDBValidKey[]>(
      'readonly',
      (store) => store.getAllKeys(),
      customFactory
    );
    return keys.map((key) => String(key));
  } catch {
    return [];
  }
}

export async function clearAllFileBlobs(customFactory?: IDBFactory): Promise<boolean> {
  try {
    await withStore('readwrite', (store) => store.clear(), customFactory);
    return true;
  } catch {
    return false;
  }
}

export async function getStorageEstimate(): Promise<StorageEstimateInfo> {
  try {
    if (
      typeof navigator !== 'undefined' &&
      navigator.storage &&
      typeof navigator.storage.estimate === 'function'
    ) {
      const estimate = await navigator.storage.estimate();
      return {
        supported: true,
        usageBytes: typeof estimate.usage === 'number' ? estimate.usage : null,
        quotaBytes: typeof estimate.quota === 'number' ? estimate.quota : null,
      };
    }
  } catch {
    // Ignore storage estimate permission/environment failures
  }
  return {
    supported: false,
    usageBytes: null,
    quotaBytes: null,
  };
}
