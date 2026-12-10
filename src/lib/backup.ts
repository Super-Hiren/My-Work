import type { BackupPayload, EncryptedVaultRecord, WorkspaceData } from '../types/workspace';
import { createDefaultSettings, getTodayKey } from './storage';

export function buildBackupPayload(
  workspace: WorkspaceData,
  encryptedVault: EncryptedVaultRecord | null
): BackupPayload {
  return {
    app: 'MySpace OS',
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    workspace,
    encryptedVault,
  };
}

export function downloadBackupJson(payload: BackupPayload): void {
  const json = JSON.stringify(payload, null, 2);
  const blob = new Blob([json], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const datePart = getTodayKey();
  link.href = url;
  link.download = `myspace-os-backup-${datePart}.json`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function parseBackupFile(rawText: string): BackupPayload {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new Error('Selected file is not valid JSON.');
  }

  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Invalid backup format.');
  }

  const candidate = parsed as Partial<BackupPayload>;
  if (candidate.app !== 'MySpace OS' || candidate.schemaVersion !== 1 || !candidate.workspace) {
    throw new Error('This file is not a recognized MySpace OS v1 backup.');
  }

  const ws = candidate.workspace as Partial<WorkspaceData>;
  if (!Array.isArray(ws.folders) || !Array.isArray(ws.notes) || !Array.isArray(ws.tasks) || !Array.isArray(ws.habits)) {
    throw new Error('Backup workspace sections are incomplete or corrupted.');
  }

  if (candidate.encryptedVault !== null && candidate.encryptedVault !== undefined) {
    const v = candidate.encryptedVault;
    if (v.algorithm !== 'AES-GCM' || typeof v.ciphertext !== 'string' || typeof v.salt !== 'string' || typeof v.iv !== 'string') {
      throw new Error('Encrypted vault section inside backup is invalid.');
    }
  }

  const defaults = createDefaultSettings();
  const normalizedWorkspace: WorkspaceData = {
    folders: ws.folders,
    notes: ws.notes,
    tasks: ws.tasks,
    habits: ws.habits,
    focusStats: ws.focusStats ?? { date: getTodayKey(), completedCount: 0 },
    settings: {
      ...defaults,
      ...(ws.settings ?? {}),
      overviewWidgets: {
        ...defaults.overviewWidgets,
        ...(ws.settings?.overviewWidgets ?? {}),
      },
    },
  };

  return {
    app: 'MySpace OS',
    schemaVersion: 1,
    exportedAt: candidate.exportedAt ?? new Date().toISOString(),
    workspace: normalizedWorkspace,
    encryptedVault: candidate.encryptedVault ?? null,
  };
}

function mergeById<T extends { id: string }>(existing: T[], incoming: T[]): T[] {
  const existingIds = new Set(existing.map((item) => item.id));
  const additions = incoming.filter((item) => item && typeof item.id === 'string' && !existingIds.has(item.id));
  return [...existing, ...additions];
}

export function mergeWorkspaces(current: WorkspaceData, incoming: WorkspaceData): WorkspaceData {
  // Merge habits by id and union completedDates for habits sharing an id
  const incomingHabitMap = new Map(incoming.habits.map((h) => [h.id, h]));
  const mergedExistingHabits = current.habits.map((h) => {
    const match = incomingHabitMap.get(h.id);
    if (!match) return h;
    const dateSet = new Set([...h.completedDates, ...match.completedDates]);
    return { ...h, completedDates: Array.from(dateSet).sort() };
  });
  const currentHabitIds = new Set(current.habits.map((h) => h.id));
  const newHabits = incoming.habits.filter((h) => !currentHabitIds.has(h.id));

  return {
    folders: mergeById(current.folders, incoming.folders),
    notes: mergeById(current.notes, incoming.notes),
    tasks: mergeById(current.tasks, incoming.tasks),
    habits: [...mergedExistingHabits, ...newHabits],
    focusStats: current.focusStats,
    settings: current.settings,
  };
}

export function shouldShowBackupReminder(workspace: WorkspaceData): boolean {
  const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;
  const now = Date.now();

  if (workspace.settings.backupBannerDismissedAt) {
    const dismissedAt = new Date(workspace.settings.backupBannerDismissedAt).getTime();
    if (!Number.isNaN(dismissedAt) && now - dismissedAt < 24 * 60 * 60 * 1000) {
      return false;
    }
  }

  const referenceStr = workspace.settings.lastBackupAt ?? workspace.settings.workspaceCreatedAt;
  const refTime = new Date(referenceStr).getTime();
  if (Number.isNaN(refTime)) return false;
  return now - refTime > SEVEN_DAYS_MS;
}
