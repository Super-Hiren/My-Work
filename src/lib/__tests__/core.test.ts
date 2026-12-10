import { describe, expect, it } from 'vitest';
import { decryptVaultItems, encryptVaultItems, generateStrongPassword } from '../crypto';
import {
  buildBackupPayload,
  mergeWorkspaces,
  parseBackupFile,
  shouldShowBackupReminder,
} from '../backup';
import {
  addDaysKey,
  calculateHabitStreak,
  createStarterWorkspaceData,
  getTodayKey,
  isDateWithinNextDays,
} from '../storage';
import type { VaultItem } from '../../types/workspace';

describe('AES-256-GCM Vault Crypto', () => {
  it('encrypts and decrypts vault items with PBKDF2 + AES-GCM and rejects wrong password', async () => {
    const items: VaultItem[] = [
      {
        id: 'v_1',
        title: 'GitHub Token',
        category: 'login',
        username: 'hiren',
        secret: 'super-secret-value-123!',
        notes: 'Backup token',
        createdAt: '2026-12-10T00:00:00.000Z',
        updatedAt: '2026-12-10T00:00:00.000Z',
      },
    ];

    const encrypted = await encryptVaultItems(items, 'MyMasterPass#2026');
    expect(encrypted.algorithm).toBe('AES-GCM');
    expect(encrypted.iterations).toBe(100000);
    expect(encrypted.ciphertext).not.toContain('super-secret-value-123!');

    const decrypted = await decryptVaultItems(encrypted, 'MyMasterPass#2026');
    expect(decrypted).toEqual(items);

    await expect(decryptVaultItems(encrypted, 'WrongPassword')).rejects.toThrow();
  });

  it('generates strong passwords respecting length and selected character classes', () => {
    const pw = generateStrongPassword({
      length: 20,
      uppercase: true,
      lowercase: true,
      numbers: true,
      symbols: true,
    });
    expect(pw).toHaveLength(20);
    expect(/[A-Z]/.test(pw)).toBe(true);
    expect(/[a-z]/.test(pw)).toBe(true);
    expect(/[0-9]/.test(pw)).toBe(true);
    expect(/[!@#$%^&*()\-_=+[\]{}]/.test(pw)).toBe(true);
  });
});

describe('Backup & Restore', () => {
  it('builds valid JSON backup keeping encrypted vault intact and merges cleanly', async () => {
    const ws1 = createStarterWorkspaceData();
    const ws2 = createStarterWorkspaceData();
    ws2.notes.push({
      id: 'note_extra',
      title: 'Extra Imported Note',
      folderId: 'folder_ideas',
      tags: ['imported'],
      body: 'Added from backup',
      checklist: [],
      pinned: false,
      dueDate: null,
      createdAt: '2026-12-10T00:00:00.000Z',
      updatedAt: '2026-12-10T00:00:00.000Z',
    });

    const encrypted = await encryptVaultItems([], 'Pass1234');
    const payload = buildBackupPayload(ws2, encrypted);
    const parsed = parseBackupFile(JSON.stringify(payload));

    expect(parsed.encryptedVault?.ciphertext).toBe(encrypted.ciphertext);

    const merged = mergeWorkspaces(ws1, parsed.workspace);
    expect(merged.notes.some((n) => n.id === 'note_extra')).toBe(true);
    expect(merged.notes.some((n) => n.id === 'note_welcome')).toBe(true);
  });

  it('triggers backup reminder only when > 7 days have passed without backup', () => {
    const ws = createStarterWorkspaceData();
    expect(shouldShowBackupReminder(ws)).toBe(false);

    const tenDaysAgo = new Date(Date.now() - 10 * 24 * 60 * 60 * 1000).toISOString();
    ws.settings.lastBackupAt = tenDaysAgo;
    expect(shouldShowBackupReminder(ws)).toBe(true);
  });
});

describe('Date & Habit Streak Helpers', () => {
  it('calculates consecutive habit streaks accurately', () => {
    const ref = new Date(2026, 11, 10);
    const dates = [
      getTodayKey(new Date(2026, 11, 8)),
      getTodayKey(new Date(2026, 11, 9)),
      getTodayKey(new Date(2026, 11, 10)),
    ];
    expect(calculateHabitStreak(dates, ref)).toBe(3);
  });

  it('checks 7-day reminder window', () => {
    expect(isDateWithinNextDays(addDaysKey(0), 7)).toBe(true);
    expect(isDateWithinNextDays(addDaysKey(7), 7)).toBe(true);
    expect(isDateWithinNextDays(addDaysKey(8), 7)).toBe(false);
    expect(isDateWithinNextDays(addDaysKey(-1), 7)).toBe(false);
  });
});
