export type AppView =
  | 'overview'
  | 'notes'
  | 'tasks'
  | 'vault'
  | 'settings'
  | 'finance'
  | 'fuel'
  | 'files'
  | 'ai'
  | 'markets';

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
  todaySchedule?: boolean;
  activeProjects?: boolean;
  financeSnapshot?: boolean;
  recentFiles?: boolean;
}

export interface FinanceOpeningBalances {
  online: number;
  cash: number;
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
  currency?: string;
  financeOpeningBalances?: FinanceOpeningBalances;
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
  dueTime?: string | null; // HH:mm (24-hour local time)
  reminderEnabled?: boolean;
  reminderNotifiedAt?: string | null; // ISO timestamp once notification fired
  projectId?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface Task {
  id: string;
  title: string;
  priority: TaskPriority;
  dueDate: string | null; // YYYY-MM-DD
  dueTime?: string | null; // HH:mm (24-hour local time)
  reminderEnabled?: boolean;
  reminderNotifiedAt?: string | null; // ISO timestamp once notification fired
  done: boolean;
  projectId?: string | null;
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

// --- Phase 1 Module Types ---

export type CalendarEventCategory = 'work' | 'personal' | 'meeting' | 'deadline' | 'reminder';

export interface CalendarEvent {
  id: string;
  title: string;
  date: string; // YYYY-MM-DD
  startTime: string | null; // HH:mm
  endTime: string | null; // HH:mm
  allDay: boolean;
  category: CalendarEventCategory;
  notes: string;
  projectId?: string | null;
  createdAt: string;
  updatedAt: string;
}

export type ProjectStatus = 'active' | 'paused' | 'completed' | 'archived';

export interface ProjectMilestone {
  id: string;
  title: string;
  dueDate: string | null; // YYYY-MM-DD
  done: boolean;
}

export interface Project {
  id: string;
  name: string;
  description: string;
  emoji: string;
  color: AccentColor;
  status: ProjectStatus;
  startDate?: string | null; // YYYY-MM-DD
  targetDate: string | null; // YYYY-MM-DD
  milestones: ProjectMilestone[];
  createdAt: string;
  updatedAt: string;
}

export type TransactionType = 'income' | 'expense' | 'transfer';

export type PaymentMode = 'online' | 'cash';

export interface FinanceTransaction {
  id: string;
  type: TransactionType;
  paymentMode?: PaymentMode; // source account; defaults to 'online' for backward compatibility
  toPaymentMode?: PaymentMode; // destination account when type === 'transfer'
  amount: number;
  category: string;
  title?: string;
  description: string;
  notes?: string;
  date: string; // YYYY-MM-DD
  recurring: boolean;
  createdAt: string;
}

export interface RecurringBill {
  id: string;
  title: string;
  amount: number;
  category: string;
  paymentMode: PaymentMode;
  dueDay: number; // 1..31
  reminderTime?: string | null; // HH:mm (defaults to 09:00)
  reminderEnabled: boolean;
  lastPaidMonth?: string | null; // YYYY-MM
  lastRemindedMonth?: string | null; // YYYY-MM
  notes?: string;
  createdAt: string;
}

export interface FuelLogEntry {
  id: string;
  vehicle: string;
  date: string; // YYYY-MM-DD
  odometerKm: number;
  amount: number;
  liters: number;
  pricePerLiter?: number | null;
  isResetBaseline?: boolean; // True when previous fill-up was missed (resets distance/avg calculation)
  notes?: string;
  createdAt: string;
}

export interface FinanceBudget {
  id: string;
  category: string;
  monthlyLimit: number;
  month: string; // YYYY-MM or 'default'
  createdAt: string;
}

export interface FileMetadata {
  id: string;
  name: string;
  mimeType: string;
  size: number;
  folderId?: string | null;
  projectId?: string | null;
  tags: string[];
  storageBackend?: 'indexeddb' | 'local-folder' | 'native-folder';
  localFileName?: string; // Actual filename stored inside the user's chosen PC folder or Android Documents/MySpaceOS folder
  createdAt: string;
  updatedAt: string;
}

export interface DailyActivityLog {
  date: string; // YYYY-MM-DD
  focusSessions: number;
  focusMinutes: number;
  tasksCompleted: number;
  habitsCompleted: number;
}

export type MarketRegion = 'india' | 'global' | 'crypto' | 'commodities';

export interface MarketSymbol {
  symbol: string; // TradingView format, e.g. NSE:RELIANCE, NASDAQ:AAPL
  label: string;
  region: MarketRegion;
}

export type MarketHoldingType = 'stock' | 'etf' | 'mf';

export interface MarketHolding {
  id: string;
  symbol: string; // e.g., BSE:RELIANCE or HDFC Flexi Cap
  name: string;
  type: MarketHoldingType;
  quantity: number;
  avgBuyPrice: number;
  currentPrice: number;
  buyDate?: string | null;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export type MarketJournalKind = 'target' | 'support' | 'study' | 'event';

export interface MarketJournalItem {
  id: string;
  symbol: string;
  kind: MarketJournalKind;
  targetPrice?: number | null;
  eventDate?: string | null;
  note: string;
  done: boolean;
  createdAt: string;
}

export type AiMode = 'local' | 'ollama' | 'byok';

export type AiMessageRole = 'user' | 'assistant' | 'system';

export type AiSourceKind = 'note' | 'task' | 'project' | 'event' | 'transaction';

export interface AiSourceReference {
  id: string;
  kind: AiSourceKind;
  title: string;
  subtitle?: string;
}

export interface AiMessage {
  id: string;
  role: AiMessageRole;
  content: string;
  createdAt: string;
  referencedIds?: string[];
  sources?: AiSourceReference[];
}

export interface AiConversation {
  id: string;
  title: string;
  mode: AiMode;
  messages: AiMessage[];
  createdAt: string;
  updatedAt: string;
}

// --- Private Vault & Workspace Data ---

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
  events: CalendarEvent[];
  projects: Project[];
  transactions: FinanceTransaction[];
  budgets: FinanceBudget[];
  recurringBills?: RecurringBill[];
  fuelLogs?: FuelLogEntry[];
  files: FileMetadata[];
  activityHistory: Record<string, DailyActivityLog>;
  aiConversations: AiConversation[];
  marketWatchlist?: MarketSymbol[];
  marketHoldings?: MarketHolding[];
  marketJournal?: MarketJournalItem[];
}

export type BackupSchemaVersion = 1 | 2;

export interface BackupPayload {
  app: 'MySpace OS';
  schemaVersion: BackupSchemaVersion;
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
