import type {
  BackupPayload,
  DailyActivityLog,
  EncryptedVaultRecord,
  WorkspaceData,
} from '../types/workspace';
import { getTodayKey, hydrateWorkspaceData } from './storage';
import { mergeMarketWatchlists } from './markets';

export function buildBackupPayload(
  workspace: WorkspaceData,
  encryptedVault: EncryptedVaultRecord | null
): BackupPayload {
  return {
    app: 'MySpace OS',
    schemaVersion: 2,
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

const OPTIONAL_ARRAY_FIELDS = [
  'events',
  'projects',
  'transactions',
  'budgets',
  'recurringBills',
  'fuelLogs',
  'files',
  'aiConversations',
  'marketWatchlist',
  'marketHoldings',
  'marketJournal',
] as const;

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
  if (
    candidate.app !== 'MySpace OS' ||
    (candidate.schemaVersion !== 1 && candidate.schemaVersion !== 2) ||
    !candidate.workspace
  ) {
    throw new Error('This file is not a recognized MySpace OS v1 or v2 backup.');
  }

  const ws = candidate.workspace as Partial<WorkspaceData>;
  if (
    !Array.isArray(ws.folders) ||
    !Array.isArray(ws.notes) ||
    !Array.isArray(ws.tasks) ||
    !Array.isArray(ws.habits)
  ) {
    throw new Error('Backup workspace sections are incomplete or corrupted.');
  }

  for (const field of OPTIONAL_ARRAY_FIELDS) {
    const val = ws[field];
    if (val !== undefined && !Array.isArray(val)) {
      throw new Error(`Backup field "${field}" is corrupted.`);
    }
  }

  if (
    ws.activityHistory !== undefined &&
    (typeof ws.activityHistory !== 'object' ||
      ws.activityHistory === null ||
      Array.isArray(ws.activityHistory))
  ) {
    throw new Error('Backup field "activityHistory" is corrupted.');
  }

  if (candidate.encryptedVault !== null && candidate.encryptedVault !== undefined) {
    const v = candidate.encryptedVault;
    if (
      v.algorithm !== 'AES-GCM' ||
      typeof v.ciphertext !== 'string' ||
      typeof v.salt !== 'string' ||
      typeof v.iv !== 'string'
    ) {
      throw new Error('Encrypted vault section inside backup is invalid.');
    }
  }

  const normalizedWorkspace = hydrateWorkspaceData(ws, { useStarterFallbacks: false });

  return {
    app: 'MySpace OS',
    schemaVersion: candidate.schemaVersion,
    exportedAt: candidate.exportedAt ?? new Date().toISOString(),
    workspace: normalizedWorkspace,
    encryptedVault: candidate.encryptedVault ?? null,
  };
}

function mergeById<T extends { id: string }>(existing: T[], incoming: T[]): T[] {
  const existingIds = new Set(existing.map((item) => item.id));
  const additions = incoming.filter(
    (item) => item && typeof item.id === 'string' && !existingIds.has(item.id)
  );
  return [...existing, ...additions];
}

function mergeActivityHistory(
  current: Record<string, DailyActivityLog>,
  incoming: Record<string, DailyActivityLog>
): Record<string, DailyActivityLog> {
  const merged: Record<string, DailyActivityLog> = { ...current };
  for (const [dateKey, inc] of Object.entries(incoming)) {
    if (!inc || typeof inc !== 'object') continue;
    const existing = merged[dateKey];
    if (!existing) {
      merged[dateKey] = inc;
    } else {
      merged[dateKey] = {
        date: dateKey,
        focusSessions: Math.max(existing.focusSessions, inc.focusSessions ?? 0),
        focusMinutes: Math.max(existing.focusMinutes, inc.focusMinutes ?? 0),
        tasksCompleted: Math.max(existing.tasksCompleted, inc.tasksCompleted ?? 0),
        habitsCompleted: Math.max(existing.habitsCompleted, inc.habitsCompleted ?? 0),
      };
    }
  }
  return merged;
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
    events: mergeById(current.events, incoming.events),
    projects: mergeById(current.projects, incoming.projects),
    transactions: mergeById(current.transactions, incoming.transactions),
    budgets: mergeById(current.budgets, incoming.budgets),
    recurringBills: mergeById(current.recurringBills ?? [], incoming.recurringBills ?? []),
    fuelLogs: mergeById(current.fuelLogs ?? [], incoming.fuelLogs ?? []),
    files: mergeById(current.files, incoming.files),
    activityHistory: mergeActivityHistory(current.activityHistory, incoming.activityHistory),
    aiConversations: mergeById(current.aiConversations, incoming.aiConversations),
    marketWatchlist: mergeMarketWatchlists(current.marketWatchlist, incoming.marketWatchlist),
    marketHoldings: mergeById(current.marketHoldings ?? [], incoming.marketHoldings ?? []),
    marketJournal: mergeById(current.marketJournal ?? [], incoming.marketJournal ?? []),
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
