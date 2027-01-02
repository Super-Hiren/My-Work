import { Directory, Filesystem } from '@capacitor/filesystem';
import type { BackupPayload } from '../types/workspace';
import { downloadBackupJson } from './backup';
import {
  isDirectoryPickerSupported,
  queryDirectoryPermission,
  requestDirectoryPermission,
  type DirectoryPermissionState,
  type ExtendedDirectoryHandle,
} from './localFolderDb';
import { isNativeAndroid } from './nativePlatform';
import { getTodayKey } from './storage';

export const AUTO_BACKUP_CONFIG_KEY = 'myspace_os_auto_backup_v1';
const BACKUP_DIR_DB_NAME = 'myspace_os_backup_handle_v1';
const BACKUP_DIR_STORE = 'handles';
const BACKUP_DIR_KEY = 'daily_backup_folder';
export const ANDROID_BACKUP_SUBDIR = 'MySpaceOS/Backups';

/**
 * Normalizes a user-chosen subfolder path inside Android's Documents directory.
 * Rejects path traversal segments (`..`) and unsafe filename characters.
 */
export function sanitizeAndroidBackupSubdir(raw?: string | null): string {
  const cleaned = (raw ?? '')
    .replace(/\\/g, '/')
    .split('/')
    .map((seg) => seg.trim().replace(/[<>:"|?*\x00-\x1f]/g, ''))
    .filter((seg) => seg.length > 0 && seg !== '.' && seg !== '..')
    .join('/');
  return cleaned || ANDROID_BACKUP_SUBDIR;
}

export type AutoBackupTarget = 'pc-folder' | 'android-folder' | 'download';

export interface AutoBackupConfig {
  enabled: boolean;
  keepLatestCopy: boolean;
  fallbackDownload: boolean; // If no folder handle (e.g. mobile web), auto-download JSON once/day
  androidSubdir?: string; // Custom subfolder inside Documents/ on Android APK
  lastAutoBackupDate: string | null; // YYYY-MM-DD
  lastAutoBackupAt: string | null; // ISO timestamp
  lastFolderName: string | null;
  lastTarget: AutoBackupTarget | null;
}

export interface AutoBackupResult {
  status: 'saved' | 'needs_permission' | 'skipped' | 'error';
  fileName?: string;
  folderName?: string;
  target?: AutoBackupTarget;
  config?: AutoBackupConfig;
  error?: string;
}

interface BackupPickerWindow extends Window {
  showDirectoryPicker?: (options?: {
    id?: string;
    mode?: 'read' | 'readwrite';
  }) => Promise<ExtendedDirectoryHandle>;
}

export {
  isDirectoryPickerSupported,
  queryDirectoryPermission,
  requestDirectoryPermission,
  type DirectoryPermissionState,
  type ExtendedDirectoryHandle,
};

export function createDefaultAutoBackupConfig(): AutoBackupConfig {
  return {
    enabled: false,
    keepLatestCopy: true,
    fallbackDownload: false,
    androidSubdir: ANDROID_BACKUP_SUBDIR,
    lastAutoBackupDate: null,
    lastAutoBackupAt: null,
    lastFolderName: null,
    lastTarget: null,
  };
}

export function loadAutoBackupConfig(): AutoBackupConfig {
  const fallback = createDefaultAutoBackupConfig();
  try {
    const raw = localStorage.getItem(AUTO_BACKUP_CONFIG_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<AutoBackupConfig>;
    return {
      enabled: Boolean(parsed.enabled),
      keepLatestCopy: parsed.keepLatestCopy !== false,
      fallbackDownload: Boolean(parsed.fallbackDownload),
      androidSubdir: sanitizeAndroidBackupSubdir(parsed.androidSubdir),
      lastAutoBackupDate:
        typeof parsed.lastAutoBackupDate === 'string' ? parsed.lastAutoBackupDate : null,
      lastAutoBackupAt:
        typeof parsed.lastAutoBackupAt === 'string' ? parsed.lastAutoBackupAt : null,
      lastFolderName:
        typeof parsed.lastFolderName === 'string' ? parsed.lastFolderName : null,
      lastTarget:
        parsed.lastTarget === 'pc-folder' ||
        parsed.lastTarget === 'android-folder' ||
        parsed.lastTarget === 'download'
          ? parsed.lastTarget
          : null,
    };
  } catch {
    return fallback;
  }
}

export function saveAutoBackupConfig(config: AutoBackupConfig): void {
  try {
    localStorage.setItem(AUTO_BACKUP_CONFIG_KEY, JSON.stringify(config));
  } catch {
    // Ignore storage quota errors
  }
}

export function shouldRunDailyAutoBackup(
  config: AutoBackupConfig,
  todayKey: string = getTodayKey()
): boolean {
  if (!config.enabled) return false;
  return config.lastAutoBackupDate !== todayKey;
}

function openBackupDirDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(BACKUP_DIR_DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(BACKUP_DIR_STORE)) {
        db.createObjectStore(BACKUP_DIR_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Failed to open backup handle store'));
  });
}

export async function saveBackupDirectoryHandle(
  handle: ExtendedDirectoryHandle
): Promise<boolean> {
  try {
    const db = await openBackupDirDb();
    try {
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(BACKUP_DIR_STORE, 'readwrite');
        tx.objectStore(BACKUP_DIR_STORE).put(handle, BACKUP_DIR_KEY);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error ?? new Error('Failed to save backup folder handle'));
      });
      return true;
    } finally {
      db.close();
    }
  } catch {
    return false;
  }
}

export async function loadSavedBackupDirectoryHandle(): Promise<ExtendedDirectoryHandle | null> {
  try {
    const db = await openBackupDirDb();
    try {
      return await new Promise<ExtendedDirectoryHandle | null>((resolve, reject) => {
        const tx = db.transaction(BACKUP_DIR_STORE, 'readonly');
        const req = tx.objectStore(BACKUP_DIR_STORE).get(BACKUP_DIR_KEY);
        req.onsuccess = () => resolve((req.result as ExtendedDirectoryHandle) ?? null);
        req.onerror = () => reject(req.error ?? new Error('Failed to read backup folder handle'));
      });
    } finally {
      db.close();
    }
  } catch {
    return null;
  }
}

export async function clearSavedBackupDirectoryHandle(): Promise<void> {
  try {
    const db = await openBackupDirDb();
    try {
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(BACKUP_DIR_STORE, 'readwrite');
        tx.objectStore(BACKUP_DIR_STORE).delete(BACKUP_DIR_KEY);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error ?? new Error('Failed to clear backup folder handle'));
      });
    } finally {
      db.close();
    }
  } catch {
    // Ignore cleanup errors
  }
}

export async function pickBackupDirectory(): Promise<ExtendedDirectoryHandle | null> {
  if (!isDirectoryPickerSupported()) return null;
  const picker = (window as BackupPickerWindow).showDirectoryPicker!;
  const handle = await picker({ id: 'myspace-os-backups', mode: 'readwrite' });
  await saveBackupDirectoryHandle(handle);
  return handle;
}

async function writeTextFileOverwrite(
  dirHandle: ExtendedDirectoryHandle,
  fileName: string,
  content: string
): Promise<void> {
  const fileHandle = await dirHandle.getFileHandle(fileName, { create: true });
  const writable = await fileHandle.createWritable();
  await writable.write(content);
  await writable.close();
}

export async function writeBackupJsonToDirectory(
  dirHandle: ExtendedDirectoryHandle,
  payload: BackupPayload,
  keepLatestCopy: boolean = true,
  todayKey: string = getTodayKey()
): Promise<string> {
  const json = JSON.stringify(payload, null, 2);
  const datedFileName = `myspace-os-backup-${todayKey}.json`;
  await writeTextFileOverwrite(dirHandle, datedFileName, json);
  if (keepLatestCopy) {
    await writeTextFileOverwrite(dirHandle, 'myspace-os-backup-latest.json', json);
  }
  return datedFileName;
}

export async function writeBackupJsonToAndroid(
  payload: BackupPayload,
  keepLatestCopy: boolean = true,
  todayKey: string = getTodayKey(),
  subdir?: string | null
): Promise<{ fileName: string; folderPath: string }> {
  const safeSubdir = sanitizeAndroidBackupSubdir(subdir);
  const json = JSON.stringify(payload, null, 2);
  const datedFileName = `myspace-os-backup-${todayKey}.json`;
  await Filesystem.writeFile({
    path: `${safeSubdir}/${datedFileName}`,
    data: json,
    directory: Directory.Documents,
    encoding: 'utf8' as never,
    recursive: true,
  });
  if (keepLatestCopy) {
    await Filesystem.writeFile({
      path: `${safeSubdir}/myspace-os-backup-latest.json`,
      data: json,
      directory: Directory.Documents,
      encoding: 'utf8' as never,
      recursive: true,
    });
  }
  return { fileName: datedFileName, folderPath: `Documents/${safeSubdir}` };
}

export async function runAutoBackup(params: {
  payload: BackupPayload;
  config: AutoBackupConfig;
  force?: boolean;
  todayKey?: string;
}): Promise<AutoBackupResult> {
  const todayKey = params.todayKey ?? getTodayKey();
  if (!params.force && !shouldRunDailyAutoBackup(params.config, todayKey)) {
    return { status: 'skipped' };
  }

  const nowIso = new Date().toISOString();

  // 1. Native Android APK: save straight into Documents/<androidSubdir>
  if (isNativeAndroid()) {
    try {
      const { fileName, folderPath } = await writeBackupJsonToAndroid(
        params.payload,
        params.config.keepLatestCopy,
        todayKey,
        params.config.androidSubdir
      );
      const next: AutoBackupConfig = {
        ...params.config,
        lastAutoBackupDate: todayKey,
        lastAutoBackupAt: nowIso,
        lastFolderName: folderPath,
        lastTarget: 'android-folder',
      };
      saveAutoBackupConfig(next);
      return {
        status: 'saved',
        fileName,
        folderName: folderPath,
        target: 'android-folder',
        config: next,
      };
    } catch (err) {
      return {
        status: 'error',
        error: err instanceof Error ? err.message : 'Failed to save backup on Android.',
      };
    }
  }

  // 2. Desktop Chrome/Edge with connected Google Drive / Local PC folder
  const savedHandle = await loadSavedBackupDirectoryHandle();
  if (savedHandle) {
    const perm = await queryDirectoryPermission(savedHandle);
    if (perm !== 'granted') {
      return {
        status: 'needs_permission',
        folderName: savedHandle.name,
        target: 'pc-folder',
      };
    }
    try {
      const fileName = await writeBackupJsonToDirectory(
        savedHandle,
        params.payload,
        params.config.keepLatestCopy,
        todayKey
      );
      const next: AutoBackupConfig = {
        ...params.config,
        lastAutoBackupDate: todayKey,
        lastAutoBackupAt: nowIso,
        lastFolderName: savedHandle.name,
        lastTarget: 'pc-folder',
      };
      saveAutoBackupConfig(next);
      return {
        status: 'saved',
        fileName,
        folderName: savedHandle.name,
        target: 'pc-folder',
        config: next,
      };
    } catch (err) {
      return {
        status: 'error',
        error: err instanceof Error ? err.message : 'Could not write backup file to folder.',
      };
    }
  }

  // 3. Optional daily auto-download fallback (when no folder connected)
  if (params.config.fallbackDownload || params.force) {
    try {
      downloadBackupJson(params.payload);
      const next: AutoBackupConfig = {
        ...params.config,
        lastAutoBackupDate: todayKey,
        lastAutoBackupAt: nowIso,
        lastFolderName: 'Downloads',
        lastTarget: 'download',
      };
      saveAutoBackupConfig(next);
      return {
        status: 'saved',
        fileName: `myspace-os-backup-${todayKey}.json`,
        folderName: 'Downloads',
        target: 'download',
        config: next,
      };
    } catch (err) {
      return {
        status: 'error',
        error: err instanceof Error ? err.message : 'Download backup failed.',
      };
    }
  }

  return { status: 'needs_permission' };
}
