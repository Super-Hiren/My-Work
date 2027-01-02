import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  AUTO_BACKUP_CONFIG_KEY,
  createDefaultAutoBackupConfig,
  loadAutoBackupConfig,
  sanitizeAndroidBackupSubdir,
  saveAutoBackupConfig,
  shouldRunDailyAutoBackup,
  writeBackupJsonToDirectory,
  type ExtendedDirectoryHandle,
} from '../autoBackup';
import { buildBackupPayload } from '../backup';
import { createStarterWorkspaceData } from '../storage';

describe('Daily Auto-Backup helpers', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => localStorage.clear());

  it('persists config and determines accurately when daily backup should run', () => {
    const def = loadAutoBackupConfig();
    expect(def.enabled).toBe(false);
    expect(shouldRunDailyAutoBackup(def, '2026-12-31')).toBe(false);

    const enabled = { ...createDefaultAutoBackupConfig(), enabled: true };
    saveAutoBackupConfig(enabled);
    expect(localStorage.getItem(AUTO_BACKUP_CONFIG_KEY)).toBeTruthy();
    expect(shouldRunDailyAutoBackup(enabled, '2026-12-31')).toBe(true);

    const doneToday = { ...enabled, lastAutoBackupDate: '2026-12-31' };
    expect(shouldRunDailyAutoBackup(doneToday, '2026-12-31')).toBe(false);
    expect(shouldRunDailyAutoBackup(doneToday, '2027-01-01')).toBe(true);
  });

  it('writes dated JSON backup and latest copy to the selected directory handle', async () => {
    const writtenFiles = new Map<string, string>();
    const mockDirHandle = {
      name: 'MySpaceOS-Backups',
      getFileHandle: vi.fn(async (fileName: string) => ({
        createWritable: async () => {
          let buf = '';
          return {
            write: async (data: string) => {
              buf += data;
            },
            close: async () => {
              writtenFiles.set(fileName, buf);
            },
          };
        },
      })),
    } as unknown as ExtendedDirectoryHandle;

    const payload = buildBackupPayload(createStarterWorkspaceData(), null);
    const savedName = await writeBackupJsonToDirectory(mockDirHandle, payload, true, '2026-12-31');

    expect(savedName).toBe('myspace-os-backup-2026-12-31.json');
    expect(writtenFiles.has('myspace-os-backup-2026-12-31.json')).toBe(true);
    expect(writtenFiles.has('myspace-os-backup-latest.json')).toBe(true);

    const parsed = JSON.parse(writtenFiles.get('myspace-os-backup-2026-12-31.json')!);
    expect(parsed.app).toBe('MySpace OS');
    expect(parsed.schemaVersion).toBe(2);
  });

  it('sanitizes custom Android backup subfolder paths safely', () => {
    expect(sanitizeAndroidBackupSubdir('MyBackups/2027')).toBe('MyBackups/2027');
    expect(sanitizeAndroidBackupSubdir('../secret\\MyFolder/')).toBe('secret/MyFolder');
    expect(sanitizeAndroidBackupSubdir('   ')).toBe('MySpaceOS/Backups');
    expect(sanitizeAndroidBackupSubdir('')).toBe('MySpaceOS/Backups');
  });
});
