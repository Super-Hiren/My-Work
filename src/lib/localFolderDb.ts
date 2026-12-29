// Local PC folder persistence using the browser File System Access API (Chrome / Edge).
// Files are stored directly inside a user-selected folder on the device hard drive —
// zero cloud uploads, full local disk storage, and never synced to Supabase.

const DIR_DB_NAME = 'myspace_os_dir_handle_v1';
const DIR_STORE_NAME = 'handles';
const DIR_KEY = 'files_folder';

export type DirectoryPermissionState = 'granted' | 'prompt' | 'denied';

interface FileSystemPermissionDescriptor {
  mode?: 'read' | 'readwrite';
}

export interface ExtendedDirectoryHandle extends FileSystemDirectoryHandle {
  queryPermission?: (desc?: FileSystemPermissionDescriptor) => Promise<DirectoryPermissionState>;
  requestPermission?: (desc?: FileSystemPermissionDescriptor) => Promise<DirectoryPermissionState>;
}

interface DirectoryPickerWindow extends Window {
  showDirectoryPicker?: (options?: {
    id?: string;
    mode?: 'read' | 'readwrite';
  }) => Promise<ExtendedDirectoryHandle>;
}

export function isDirectoryPickerSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof (window as DirectoryPickerWindow).showDirectoryPicker === 'function'
  );
}

function openDirDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DIR_DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(DIR_STORE_NAME)) {
        db.createObjectStore(DIR_STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Failed to open handle store'));
  });
}

export async function saveDirectoryHandle(handle: ExtendedDirectoryHandle): Promise<boolean> {
  try {
    const db = await openDirDb();
    try {
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(DIR_STORE_NAME, 'readwrite');
        tx.objectStore(DIR_STORE_NAME).put(handle, DIR_KEY);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error ?? new Error('Failed to save folder handle'));
      });
      return true;
    } finally {
      db.close();
    }
  } catch {
    return false;
  }
}

export async function loadSavedDirectoryHandle(): Promise<ExtendedDirectoryHandle | null> {
  try {
    const db = await openDirDb();
    try {
      return await new Promise<ExtendedDirectoryHandle | null>((resolve, reject) => {
        const tx = db.transaction(DIR_STORE_NAME, 'readonly');
        const req = tx.objectStore(DIR_STORE_NAME).get(DIR_KEY);
        req.onsuccess = () => resolve((req.result as ExtendedDirectoryHandle) ?? null);
        req.onerror = () => reject(req.error ?? new Error('Failed to read folder handle'));
      });
    } finally {
      db.close();
    }
  } catch {
    return null;
  }
}

export async function clearSavedDirectoryHandle(): Promise<void> {
  try {
    const db = await openDirDb();
    try {
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(DIR_STORE_NAME, 'readwrite');
        tx.objectStore(DIR_STORE_NAME).delete(DIR_KEY);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error ?? new Error('Failed to clear folder handle'));
      });
    } finally {
      db.close();
    }
  } catch {
    // Ignore cleanup errors
  }
}

export async function queryDirectoryPermission(
  handle: ExtendedDirectoryHandle
): Promise<DirectoryPermissionState> {
  try {
    if (typeof handle.queryPermission !== 'function') return 'granted';
    return await handle.queryPermission({ mode: 'readwrite' });
  } catch {
    return 'prompt';
  }
}

export async function requestDirectoryPermission(
  handle: ExtendedDirectoryHandle
): Promise<DirectoryPermissionState> {
  try {
    if (typeof handle.requestPermission !== 'function') return 'granted';
    return await handle.requestPermission({ mode: 'readwrite' });
  } catch {
    return 'denied';
  }
}

export async function pickLocalDirectory(): Promise<ExtendedDirectoryHandle | null> {
  if (!isDirectoryPickerSupported()) return null;
  const picker = (window as DirectoryPickerWindow).showDirectoryPicker!;
  const handle = await picker({ id: 'myspace-os-files', mode: 'readwrite' });
  await saveDirectoryHandle(handle);
  return handle;
}

export function sanitizeLocalFileName(rawName: string): string {
  const cleaned = rawName
    .replace(/[<>:"/\\|?*\x00-\x1f]/g, '_')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned || cleaned === '.' || cleaned === '..') return 'file';
  return cleaned.slice(0, 180);
}

async function resolveUniqueFileName(
  dirHandle: ExtendedDirectoryHandle,
  desiredName: string
): Promise<string> {
  const safe = sanitizeLocalFileName(desiredName);
  const dotIdx = safe.lastIndexOf('.');
  const base = dotIdx > 0 ? safe.slice(0, dotIdx) : safe;
  const ext = dotIdx > 0 ? safe.slice(dotIdx) : '';

  let candidate = safe;
  for (let i = 2; i < 200; i++) {
    try {
      await dirHandle.getFileHandle(candidate, { create: false });
      candidate = `${base} (${i})${ext}`;
    } catch {
      return candidate;
    }
  }
  return `${base}_${Date.now()}${ext}`;
}

export async function writeBlobToLocalDirectory(
  dirHandle: ExtendedDirectoryHandle,
  fileName: string,
  blob: Blob
): Promise<string> {
  const finalName = await resolveUniqueFileName(dirHandle, fileName);
  const fileHandle = await dirHandle.getFileHandle(finalName, { create: true });
  const writable = await fileHandle.createWritable();
  await writable.write(blob);
  await writable.close();
  return finalName;
}

export async function readBlobFromLocalDirectory(
  dirHandle: ExtendedDirectoryHandle,
  localFileName: string
): Promise<Blob | null> {
  try {
    const fileHandle = await dirHandle.getFileHandle(localFileName, { create: false });
    return await fileHandle.getFile();
  } catch {
    return null;
  }
}

export async function deleteFileFromLocalDirectory(
  dirHandle: ExtendedDirectoryHandle,
  localFileName: string
): Promise<boolean> {
  try {
    await dirHandle.removeEntry(localFileName);
    return true;
  } catch {
    return false;
  }
}
