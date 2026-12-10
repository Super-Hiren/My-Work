export type AppView = 'overview' | 'notes' | 'tasks' | 'vault' | 'settings';

export type ThemeMode = 'light' | 'dark';

export type AccentColor = 'indigo' | 'emerald' | 'rose' | 'amber' | 'cyan' | 'violet';

export type TaskPriority = 'high' | 'medium' | 'low';

export type VaultCategory = 'login' | 'wifi' | 'id' | 'note';

export interface OverviewWidgetSettings {
  greetingAndDump: boolean;
  upcomingReminders: boolean;
  summaryStats: boolean;
  pinnedNotes: boolean;
  priorityTasks: boolean;
  todayHabits: boolean;
}

export interface WorkspaceSettings {
  workspaceName: string;
  userName: string;
  theme: ThemeMode;
  accentColor: AccentColor;
  overviewWidgets: OverviewWidgetSettings;
  lastBackupAt: string | null;
  backupBannerDismissedAt: string | null;
  workspaceCreatedAt: string;
  timerMuted: boolean;
}

export interface Folder {
  id: string;
  name: string;
  emoji: string;
  createdAt: string;
}

export interface ChecklistItem {
  id: string;
  text: string;
  done: boolean;
}

export interface Note {
  id: string;
  title: string;
  folderId: string;
  tags: string[];
  body: string;
  checklist: ChecklistItem[];
  pinned: boolean;
  dueDate: string | null; // YYYY-MM-DD optional reminder date
  createdAt: string;
  updatedAt: string;
}

export interface Task {
  id: string;
  title: string;
  priority: TaskPriority;
  dueDate: string | null; // YYYY-MM-DD
  done: boolean;
  createdAt: string;
  completedAt: string | null;
}

export interface Habit {
  id: string;
  name: string;
  emoji: string;
  completedDates: string[]; // array of YYYY-MM-DD
  createdAt: string;
}

export interface FocusSessionStats {
  date: string; // YYYY-MM-DD
  completedCount: number;
}

export interface VaultItem {
  id: string;
  title: string;
  category: VaultCategory;
  username: string;
  secret: string;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface EncryptedVaultRecord {
  version: 1;
  algorithm: 'AES-GCM';
  kdf: 'PBKDF2';
  hash: 'SHA-256';
  iterations: 100000;
  salt: string; // base64
  iv: string; // base64
  ciphertext: string; // base64
  updatedAt: string;
}

export interface WorkspaceData {
  folders: Folder[];
  notes: Note[];
  tasks: Task[];
  habits: Habit[];
  focusStats: FocusSessionStats;
  settings: WorkspaceSettings;
}

export interface BackupPayload {
  app: 'MySpace OS';
  schemaVersion: 1;
  exportedAt: string;
  workspace: WorkspaceData;
  encryptedVault: EncryptedVaultRecord | null;
}

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info';
  title: string;
  description?: string;
}
