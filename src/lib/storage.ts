import type {
  DailyActivityLog,
  EncryptedVaultRecord,
  Folder,
  Habit,
  Note,
  Task,
  WorkspaceData,
  WorkspaceSettings,
} from '../types/workspace';
import { DEFAULT_MARKET_WATCHLIST, sanitizeWatchlist } from './markets';

export const WORKSPACE_STORAGE_KEY = 'myspace_os_workspace_v1';
export const VAULT_STORAGE_KEY = 'myspace_os_vault_v1';

export function createId(prefix: string = 'id'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 9)}`;
}

export function getTodayKey(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getLast7DayKeys(referenceDate: Date = new Date()): { key: string; label: string; shortDay: string }[] {
  const days: { key: string; label: string; shortDay: string }[] = [];
  for (let offset = 6; offset >= 0; offset--) {
    const d = new Date(referenceDate);
    d.setHours(0, 0, 0, 0);
    d.setDate(d.getDate() - offset);
    days.push({
      key: getTodayKey(d),
      label: d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }),
      shortDay: d.toLocaleDateString(undefined, { weekday: 'short' }),
    });
  }
  return days;
}

export function addDaysKey(daysFromToday: number, referenceDate: Date = new Date()): string {
  const d = new Date(referenceDate);
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() + daysFromToday);
  return getTodayKey(d);
}

export function isDateWithinNextDays(dateStr: string | null | undefined, maxDays: number = 7): boolean {
  if (!dateStr) return false;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const [y, m, d] = dateStr.split('-').map(Number);
  if (!y || !m || !d) return false;
  const target = new Date(y, m - 1, d);
  target.setHours(0, 0, 0, 0);
  const diffDays = Math.round((target.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
  return diffDays >= 0 && diffDays <= maxDays;
}

export function formatDueBadge(dateStr: string): { text: string; isUrgent: boolean } {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const [y, m, d] = dateStr.split('-').map(Number);
  const target = new Date(y, m - 1, d);
  target.setHours(0, 0, 0, 0);
  const diff = Math.round((target.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
  if (diff < 0) return { text: `${Math.abs(diff)}d overdue`, isUrgent: true };
  if (diff === 0) return { text: 'Due today', isUrgent: true };
  if (diff === 1) return { text: 'Tomorrow', isUrgent: true };
  if (diff <= 7) return { text: `In ${diff}d`, isUrgent: false };
  return {
    text: target.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }),
    isUrgent: false,
  };
}

export function calculateHabitStreak(completedDates: string[], referenceDate: Date = new Date()): number {
  const dateSet = new Set(completedDates);
  const todayKey = getTodayKey(referenceDate);
  const checkDate = new Date(referenceDate);
  checkDate.setHours(0, 0, 0, 0);

  // If today isn't checked yet, start counting streak from yesterday so existing streaks stay alive
  if (!dateSet.has(todayKey)) {
    checkDate.setDate(checkDate.getDate() - 1);
  }

  let streak = 0;
  while (dateSet.has(getTodayKey(checkDate))) {
    streak += 1;
    checkDate.setDate(checkDate.getDate() - 1);
  }
  return streak;
}

export function createDefaultSettings(): WorkspaceSettings {
  return {
    workspaceName: 'MySpace OS',
    userName: 'Friend',
    theme: 'light',
    accentColor: 'indigo',
    overviewWidgets: {
      greetingAndDump: true,
      upcomingReminders: true,
      summaryStats: true,
      pinnedNotes: true,
      priorityTasks: true,
      todayHabits: true,
      todaySchedule: true,
      activeProjects: true,
      financeSnapshot: true,
      recentFiles: true,
    },
    lastBackupAt: null,
    backupBannerDismissedAt: null,
    workspaceCreatedAt: new Date().toISOString(),
    timerMuted: false,
  };
}

export function createStarterWorkspaceData(): WorkspaceData {
  const now = new Date().toISOString();
  const today = getTodayKey();
  const inTwoDays = addDaysKey(2);

  const folders: Folder[] = [
    { id: 'folder_work', name: 'Work', emoji: '💼', createdAt: now },
    { id: 'folder_dont_forget', name: "Don't Forget", emoji: '🧠', createdAt: now },
    { id: 'folder_ideas', name: 'Ideas', emoji: '💡', createdAt: now },
    { id: 'folder_important', name: 'Important Info', emoji: '📌', createdAt: now },
  ];

  const notes: Note[] = [
    {
      id: 'note_welcome',
      title: 'Welcome to MySpace OS',
      folderId: 'folder_dont_forget',
      tags: ['guide', 'local-first'],
      body:
        'Everything here stays 100% on your device — zero servers, zero tracking.\n\nPress Ctrl+K (or Cmd+K on Mac) anytime to jump anywhere in your workspace. You can also export an encrypted JSON backup from Settings.',
      checklist: [
        { id: 'chk_1', text: 'Set your name and accent color in Customize & Backup', done: false },
        { id: 'chk_2', text: 'Create your Master Password in Private Vault', done: false },
        { id: 'chk_3', text: 'Try Quick Brain Dump from the Overview dashboard', done: false },
      ],
      pinned: true,
      dueDate: null,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'note_quick_links',
      title: 'Weekly Focus & Reference Links',
      folderId: 'folder_work',
      tags: ['work', 'planning'],
      body:
        'Keep important project docs, recurring reminders, and checklists in one calm place.\n\nExample reference: https://developer.mozilla.org/en-US/docs/Web/API/Web_Crypto_API',
      checklist: [
        { id: 'chk_4', text: 'Review weekly priorities', done: true },
        { id: 'chk_5', text: 'Export a local workspace backup every Sunday', done: false },
      ],
      pinned: true,
      dueDate: inTwoDays,
      createdAt: now,
      updatedAt: now,
    },
  ];

  const tasks: Task[] = [
    {
      id: 'task_1',
      title: 'Customize workspace theme & name in Settings',
      priority: 'medium',
      dueDate: today,
      done: false,
      createdAt: now,
      completedAt: null,
    },
    {
      id: 'task_2',
      title: 'Set up AES-256 Private Vault Master Password',
      priority: 'high',
      dueDate: inTwoDays,
      done: false,
      createdAt: now,
      completedAt: null,
    },
  ];

  const habits: Habit[] = [
    {
      id: 'habit_1',
      name: 'Deep Focus Session',
      emoji: '🎯',
      completedDates: [],
      createdAt: now,
    },
    {
      id: 'habit_2',
      name: 'Hydrate & Stretch',
      emoji: '💧',
      completedDates: [],
      createdAt: now,
    },
  ];

  return {
    folders,
    notes,
    tasks,
    habits,
    focusStats: {
      date: today,
      completedCount: 0,
    },
    settings: createDefaultSettings(),
    events: [],
    projects: [],
    transactions: [],
    budgets: [],
    recurringBills: [],
    fuelLogs: [],
    files: [],
    activityHistory: {},
    aiConversations: [],
    marketWatchlist: DEFAULT_MARKET_WATCHLIST,
    marketHoldings: [],
    marketJournal: [],
  };
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Hydrates a partial/v1 or v2 workspace payload into a complete WorkspaceData object
 * without removing or overwriting existing user data.
 */
export function hydrateWorkspaceData(
  parsed: Partial<WorkspaceData> | null | undefined,
  options?: { useStarterFallbacks?: boolean }
): WorkspaceData {
  const starter = createStarterWorkspaceData();
  const useStarter = options?.useStarterFallbacks ?? true;
  const defaultSettings = createDefaultSettings();
  const today = getTodayKey();

  const rawFocus = parsed?.focusStats;
  const focusStats =
    rawFocus && typeof rawFocus.date === 'string' && rawFocus.date === today
      ? {
          date: today,
          completedCount: typeof rawFocus.completedCount === 'number' ? rawFocus.completedCount : 0,
        }
      : { date: today, completedCount: 0 };

  const activityHistory: Record<string, DailyActivityLog> = isPlainRecord(parsed?.activityHistory)
    ? { ...(parsed.activityHistory as Record<string, DailyActivityLog>) }
    : {};

  // Preserve completed focus count from a previous day if it has not been archived yet
  if (
    rawFocus &&
    typeof rawFocus.date === 'string' &&
    rawFocus.date !== today &&
    typeof rawFocus.completedCount === 'number' &&
    rawFocus.completedCount > 0 &&
    !activityHistory[rawFocus.date]
  ) {
    activityHistory[rawFocus.date] = {
      date: rawFocus.date,
      focusSessions: rawFocus.completedCount,
      focusMinutes: rawFocus.completedCount * 25,
      tasksCompleted: 0,
      habitsCompleted: 0,
    };
  }

  return {
    folders:
      Array.isArray(parsed?.folders) && parsed.folders.length > 0
        ? parsed.folders
        : useStarter
          ? starter.folders
          : [],
    notes: Array.isArray(parsed?.notes) ? parsed.notes : useStarter ? starter.notes : [],
    tasks: Array.isArray(parsed?.tasks) ? parsed.tasks : useStarter ? starter.tasks : [],
    habits: Array.isArray(parsed?.habits) ? parsed.habits : useStarter ? starter.habits : [],
    focusStats,
    settings: {
      ...defaultSettings,
      ...(parsed?.settings ?? {}),
      overviewWidgets: {
        ...defaultSettings.overviewWidgets,
        ...(parsed?.settings?.overviewWidgets ?? {}),
      },
    },
    events: Array.isArray(parsed?.events) ? parsed.events : [],
    projects: Array.isArray(parsed?.projects) ? parsed.projects : [],
    transactions: Array.isArray(parsed?.transactions) ? parsed.transactions : [],
    budgets: Array.isArray(parsed?.budgets) ? parsed.budgets : [],
    recurringBills: Array.isArray(parsed?.recurringBills) ? parsed.recurringBills : [],
    fuelLogs: Array.isArray(parsed?.fuelLogs) ? parsed.fuelLogs : [],
    files: Array.isArray(parsed?.files) ? parsed.files : [],
    activityHistory,
    aiConversations: Array.isArray(parsed?.aiConversations) ? parsed.aiConversations : [],
    marketWatchlist:
      parsed?.marketWatchlist !== undefined
        ? sanitizeWatchlist(parsed.marketWatchlist)
        : useStarter
          ? DEFAULT_MARKET_WATCHLIST
          : [],
    marketHoldings: Array.isArray(parsed?.marketHoldings) ? parsed.marketHoldings : [],
    marketJournal: Array.isArray(parsed?.marketJournal) ? parsed.marketJournal : [],
  };
}

export function loadWorkspaceData(): WorkspaceData {
  const starter = createStarterWorkspaceData();
  try {
    const raw = localStorage.getItem(WORKSPACE_STORAGE_KEY);
    if (!raw) {
      saveWorkspaceData(starter);
      return starter;
    }
    try {
      const parsed = JSON.parse(raw) as Partial<WorkspaceData>;
      return hydrateWorkspaceData(parsed, { useStarterFallbacks: true });
    } catch {
      // Preserve corrupted payload for manual recovery instead of silently destroying it
      try {
        localStorage.setItem(`${WORKSPACE_STORAGE_KEY}_corrupt_backup`, raw);
      } catch {
        // Ignore quota errors
      }
      return starter;
    }
  } catch {
    return starter;
  }
}

export function saveWorkspaceData(data: WorkspaceData): boolean {
  try {
    localStorage.setItem(WORKSPACE_STORAGE_KEY, JSON.stringify(data));
    return true;
  } catch {
    return false;
  }
}

export function loadEncryptedVault(): EncryptedVaultRecord | null {
  try {
    const raw = localStorage.getItem(VAULT_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as EncryptedVaultRecord;
    if (
      parsed &&
      parsed.version === 1 &&
      parsed.algorithm === 'AES-GCM' &&
      typeof parsed.ciphertext === 'string' &&
      typeof parsed.salt === 'string' &&
      typeof parsed.iv === 'string'
    ) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

export function saveEncryptedVault(record: EncryptedVaultRecord | null): boolean {
  try {
    if (record === null) {
      localStorage.removeItem(VAULT_STORAGE_KEY);
    } else {
      localStorage.setItem(VAULT_STORAGE_KEY, JSON.stringify(record));
    }
    return true;
  } catch {
    return false;
  }
}
