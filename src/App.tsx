import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Menu, Search, Download, X, AlertTriangle, Loader2, Lock } from 'lucide-react';
import type { User } from '@supabase/supabase-js';
import type {
  AiConversation,
  AppView,
  BackupPayload,
  EncryptedVaultRecord,
  FileMetadata,
  FinanceTransaction,
  FuelLogEntry,
  MarketHolding,
  MarketJournalItem,
  MarketSymbol,
  Note,
  OverviewWidgetSettings,
  RecurringBill,
  TaskPriority,
  ToastMessage,
  VaultItem,
  WorkspaceData,
  WorkspaceSettings,
} from './types/workspace';
import {
  createId,
  getTodayKey,
  loadEncryptedVault,
  loadWorkspaceData,
  saveEncryptedVault,
  saveWorkspaceData,
} from './lib/storage';
import { applyThemeAndAccent } from './lib/theme';
import { decryptVaultItems, encryptVaultItems } from './lib/crypto';
import {
  buildBackupPayload,
  downloadBackupJson,
  mergeWorkspaces,
  shouldShowBackupReminder,
} from './lib/backup';
import { Sidebar } from './components/Sidebar';
import { ToastContainer } from './components/ToastContainer';
import { CommandPalette } from './components/CommandPalette';
import { OverviewView } from './components/OverviewView';
import { NotesHubView } from './components/NotesHubView';
import { TasksHabitsView, type TaskUpdatePatch } from './components/TasksHabitsView';
import { VaultView } from './components/VaultView';
import { SettingsView } from './components/SettingsView';
import { AuthScreen } from './components/AuthScreen';
import { AppLockScreen } from './components/AppLockScreen';
import { MobileBottomNav } from './components/MobileBottomNav';
import { BrandLogo } from './components/BrandLogo';
import { disableAppLock, loadAppLockConfig, type AppLockConfig } from './lib/appLock';
import {
  loadAutoBackupConfig,
  runAutoBackup,
  writeBackupJsonToAndroid,
  type AutoBackupConfig,
} from './lib/autoBackup';
import { FinanceView, type RecurringBillInput, type TransactionInput } from './components/FinanceView';
import { FuelView, type FuelLogInput } from './components/FuelView';
import { MarketsView, type MarketsTab } from './components/MarketsView';
import type { MarketHoldingInput } from './components/MarketPortfolioTab';
import type { MarketJournalInput } from './components/MarketJournalTab';
import { FilesView } from './components/FilesView';
import { AiView } from './components/AiView';
import {
  createAssistantMessage,
  createConversation,
  createUserMessage,
  deriveConversationTitle,
} from './lib/ai';
import { createLocalDeterministicAiProvider } from './lib/localAi';
import {
  getAiProviderLabel,
  loadByokAiConfig,
  queryByokAi,
  saveByokAiConfig,
  type ByokAiConfig,
} from './lib/byokAi';
import {
  formatCurrency,
  getDueRecurringBills,
  getMonthKey,
} from './lib/finance';
import {
  formatTime12h,
  getDueNoteReminders,
  getDueTaskReminders,
  getTaskReminderDate,
  showBrowserNotification,
} from './lib/reminders';
import {
  configureNativeStatusBar,
  fireNativeTestNotification,
  isNativeAndroid,
  isNativePlatform,
  requestNativeNotificationPermission,
  syncNativeScheduledReminders,
} from './lib/nativePlatform';
import { playTimerChime } from './lib/sound';
import {
  DEFAULT_MARKET_WATCHLIST,
  convertWatchlistNseToBse,
  getEffectiveWatchlist,
  normalizeMarketSymbol,
} from './lib/markets';
import { isCloudConfigured } from './lib/supabase';
import {
  decideCloudPullAction,
  fetchCloudWorkspace,
  getActiveSession,
  getStoredCloudSyncedAt,
  getStoredPendingChanges,
  isFreshStarterWorkspace,
  pushCloudWorkspace,
  setStoredCloudSyncedAt,
  setStoredPendingChanges,
  signOutAccount,
  subscribeAuthChanges,
  type CloudSyncStatus,
} from './lib/cloudSync';

const localAiProvider = createLocalDeterministicAiProvider();

const VAULT_INACTIVITY_MS = 5 * 60 * 1000;

export const App: React.FC = () => {
  const [workspace, setWorkspace] = useState<WorkspaceData>(() => loadWorkspaceData());
  const [encryptedVault, setEncryptedVault] = useState<EncryptedVaultRecord | null>(() =>
    loadEncryptedVault()
  );

  // Ephemeral decrypted vault session (never persisted in plaintext)
  const [vaultUnlocked, setVaultUnlocked] = useState(false);
  const [vaultItems, setVaultItems] = useState<VaultItem[]>([]);
  const masterPasswordRef = useRef<string | null>(null);

  // UI Navigation & Modals
  const [activeView, setActiveView] = useState<AppView>('overview');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  // Email Login & Cloud Sync (Supabase — gracefully stays local-only when unconfigured)
  const cloudConfigured = isCloudConfigured();
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [authChecking, setAuthChecking] = useState<boolean>(cloudConfigured);
  const [passwordRecovery, setPasswordRecovery] = useState<boolean>(() =>
    typeof window !== 'undefined' && window.location.hash.includes('type=recovery')
  );
  const [appLockConfig, setAppLockConfig] = useState<AppLockConfig | null>(() =>
    loadAppLockConfig()
  );
  const [appLocked, setAppLocked] = useState<boolean>(() =>
    Boolean(loadAppLockConfig()?.enabled)
  );
  const [autoBackupConfig, setAutoBackupConfig] = useState<AutoBackupConfig>(() =>
    loadAutoBackupConfig()
  );
  const [localOnlyBypass, setLocalOnlyBypass] = useState(false);
  const [syncStatus, setSyncStatus] = useState<CloudSyncStatus>(
    cloudConfigured ? 'signed_out' : 'unconfigured'
  );
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);
  const cloudHydratedRef = useRef(false);
  const applyingRemoteRef = useRef(false);
  const hasPendingLocalChangesRef = useRef(false);
  const syncInFlightRef = useRef(false);
  const lastPullCheckRef = useRef(0);
  const lastSyncedSignatureRef = useRef<string | null>(null);
  const workspaceRef = useRef(workspace);
  const encryptedVaultRef = useRef(encryptedVault);
  workspaceRef.current = workspace;
  encryptedVaultRef.current = encryptedVault;

  // Cross-view deep links
  const [selectedFolderId, setSelectedFolderId] = useState<string | 'all' | 'pinned'>('all');
  const [highlightedNoteId, setHighlightedNoteId] = useState<string | null>(null);
  const [autoOpenNewNote, setAutoOpenNewNote] = useState(false);
  const [autoFocusNewTask, setAutoFocusNewTask] = useState(false);
  const [autoOpenNewTransaction, setAutoOpenNewTransaction] = useState(false);
  const [marketsInitialTab, setMarketsInitialTab] = useState<MarketsTab | undefined>(undefined);
  const [autoCreateAiConversation, setAutoCreateAiConversation] = useState(false);
  const [byokAiConfig, setByokAiConfig] = useState<ByokAiConfig>(() => loadByokAiConfig());

  const pushToast = useCallback(
    (type: ToastMessage['type'], title: string, description?: string) => {
      const id = createId('toast');
      setToasts((prev) => [...prev.slice(-3), { id, type, title, description }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 3600);
    },
    []
  );

  // Persist workspace safely and surface storage write errors
  const storageErrorNotifiedRef = useRef(false);
  useEffect(() => {
    const ok = saveWorkspaceData(workspace);
    if (!ok) {
      if (!storageErrorNotifiedRef.current) {
        storageErrorNotifiedRef.current = true;
        pushToast(
          'error',
          'Local Storage Save Failed',
          'Your browser storage may be full or restricted. Export a JSON backup.'
        );
      }
    } else {
      storageErrorNotifiedRef.current = false;
    }
  }, [workspace, pushToast]);

  // Apply Light/Dark theme + Accent CSS variables (+ Android Status Bar)
  useEffect(() => {
    applyThemeAndAccent(workspace.settings.theme, workspace.settings.accentColor);
    void configureNativeStatusBar(workspace.settings.theme);
  }, [workspace.settings.theme, workspace.settings.accentColor]);

  // Update document title
  useEffect(() => {
    document.title = `${workspace.settings.workspaceName || 'MySpace OS'} — Local-First Workspace`;
  }, [workspace.settings.workspaceName]);

  // Global Ctrl+K / Cmd+K Command Palette shortcut
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandPaletteOpen((open) => !open);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  // Initialize Supabase Email Auth session if configured
  useEffect(() => {
    if (!cloudConfigured) return;
    let active = true;

    getActiveSession().then((session) => {
      if (!active) return;
      setAuthUser(session?.user ?? null);
      setAuthChecking(false);
      if (!session?.user) {
        setSyncStatus('signed_out');
      }
    });

    const unsubscribe = subscribeAuthChanges((_session, user, event) => {
      if (!active) return;
      if (event === 'PASSWORD_RECOVERY') {
        setPasswordRecovery(true);
      }
      setAuthUser(user);
      if (!user) {
        cloudHydratedRef.current = false;
        setSyncStatus('signed_out');
      }
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, [cloudConfigured]);

  const lockVault = useCallback(
    (silent: boolean = false) => {
      masterPasswordRef.current = null;
      setVaultUnlocked(false);
      setVaultItems([]);
      if (!silent) {
        pushToast('info', 'Private Vault Locked', 'Decrypted session cleared from memory.');
      }
    },
    [pushToast]
  );

  // Safe two-way sync helper: pulls cloud updates first so PC <-> Phone stay identical
  // (including edits, opening balances, and deletions) while preserving device-local Files.
  const authUserId = authUser?.id ?? null;

  const computeSyncSignature = (ws: WorkspaceData, vault: EncryptedVaultRecord | null) =>
    JSON.stringify({ ...ws, files: [], vault });

  const applyRemoteSnapshot = useCallback(
    (userId: string, nextWs: WorkspaceData, nextVault: EncryptedVaultRecord | null, updatedAt: string) => {
      applyingRemoteRef.current = true;
      const localFiles = workspaceRef.current.files;
      const hydratedNext = { ...nextWs, files: localFiles };
      lastSyncedSignatureRef.current = computeSyncSignature(hydratedNext, nextVault);
      setWorkspace(hydratedNext);
      if (nextVault) {
        saveEncryptedVault(nextVault);
        setEncryptedVault(nextVault);
      } else if (nextVault === null && encryptedVaultRef.current !== null && !hasPendingLocalChangesRef.current) {
        saveEncryptedVault(null);
        setEncryptedVault(null);
        lockVault(true);
      }
      setStoredCloudSyncedAt(userId, updatedAt);
      setStoredPendingChanges(userId, false);
      hasPendingLocalChangesRef.current = false;
      setLastSyncedAt(updatedAt);
      window.setTimeout(() => {
        applyingRemoteRef.current = false;
      }, 0);
    },
    [lockVault]
  );

  const pullAndReconcileCloud = useCallback(
    async (userId: string, options?: { force?: boolean; silent?: boolean }): Promise<boolean> => {
      if (syncInFlightRef.current) return false;
      const now = Date.now();
      if (!options?.force && now - lastPullCheckRef.current < 4000) return false;
      lastPullCheckRef.current = now;
      syncInFlightRef.current = true;

      if (!options?.silent) {
        setSyncStatus('syncing');
        setSyncError(null);
      }

      try {
        const snapshot = await fetchCloudWorkspace(userId);
        const localWs = workspaceRef.current;
        const localVault = encryptedVaultRef.current;

        if (!snapshot) {
          const uploadedAt = await pushCloudWorkspace(userId, localWs, localVault);
          lastSyncedSignatureRef.current = computeSyncSignature(localWs, localVault);
          setStoredCloudSyncedAt(userId, uploadedAt);
          setStoredPendingChanges(userId, false);
          hasPendingLocalChangesRef.current = false;
          setLastSyncedAt(uploadedAt);
          setSyncStatus('synced');
          return true;
        }

        const action = decideCloudPullAction({
          cloudUpdatedAt: snapshot.updatedAt,
          localLastSyncedAt: getStoredCloudSyncedAt(userId),
          hasPendingLocalChanges: hasPendingLocalChangesRef.current,
          localIsFreshStarter: isFreshStarterWorkspace(localWs),
        });

        if (action === 'replace_from_cloud') {
          applyRemoteSnapshot(userId, snapshot.workspace, snapshot.encryptedVault, snapshot.updatedAt);
          setSyncStatus('synced');
        } else if (action === 'merge_and_push') {
          const merged = mergeWorkspaces(snapshot.workspace, localWs);
          const mergedSafe = { ...merged, files: localWs.files };
          const vaultToKeep = localVault ?? snapshot.encryptedVault;
          const uploadedAt = await pushCloudWorkspace(userId, mergedSafe, vaultToKeep);
          applyRemoteSnapshot(userId, mergedSafe, vaultToKeep, uploadedAt);
          setSyncStatus('synced');
        } else if (action === 'push_local') {
          const uploadedAt = await pushCloudWorkspace(userId, localWs, localVault);
          lastSyncedSignatureRef.current = computeSyncSignature(localWs, localVault);
          setStoredCloudSyncedAt(userId, uploadedAt);
          setStoredPendingChanges(userId, false);
          hasPendingLocalChangesRef.current = false;
          setLastSyncedAt(uploadedAt);
          setSyncStatus('synced');
        } else {
          lastSyncedSignatureRef.current = computeSyncSignature(localWs, localVault);
          setLastSyncedAt(snapshot.updatedAt);
          setSyncStatus('synced');
        }
        return true;
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Unable to sync with cloud.';
        setSyncError(msg);
        setSyncStatus('error');
        return false;
      } finally {
        syncInFlightRef.current = false;
        cloudHydratedRef.current = true;
      }
    },
    [applyRemoteSnapshot]
  );

  // Initial pull/reconcile when user signs in with Email (keyed by authUser.id)
  useEffect(() => {
    if (!cloudConfigured || !authUserId) return;
    cloudHydratedRef.current = false;
    hasPendingLocalChangesRef.current = getStoredPendingChanges(authUserId);
    setLastSyncedAt(getStoredCloudSyncedAt(authUserId));
    void pullAndReconcileCloud(authUserId, { force: true });
  }, [cloudConfigured, authUserId, pullAndReconcileCloud]);

  // Auto-pull latest changes from other devices when tab regains focus, wakes up, comes online, or every 20s while visible
  useEffect(() => {
    if (!cloudConfigured || !authUserId) return;

    const triggerPull = () => {
      if (document.visibilityState === 'visible') {
        void pullAndReconcileCloud(authUserId, { silent: true });
      }
    };

    window.addEventListener('focus', triggerPull);
    window.addEventListener('online', triggerPull);
    document.addEventListener('visibilitychange', triggerPull);
    const intervalId = window.setInterval(triggerPull, 20_000);

    return () => {
      window.removeEventListener('focus', triggerPull);
      window.removeEventListener('online', triggerPull);
      document.removeEventListener('visibilitychange', triggerPull);
      window.clearInterval(intervalId);
    };
  }, [cloudConfigured, authUserId, pullAndReconcileCloud]);

  // Debounced auto-sync whenever local workspace or encrypted vault actually changes while signed in
  useEffect(() => {
    if (!cloudConfigured || !authUserId || !cloudHydratedRef.current) return;
    if (applyingRemoteRef.current) return;

    const sig = computeSyncSignature(workspace, encryptedVault);
    if (sig === lastSyncedSignatureRef.current) return;

    hasPendingLocalChangesRef.current = true;
    setStoredPendingChanges(authUserId, true);

    const timeoutId = window.setTimeout(async () => {
      if (syncInFlightRef.current) return;
      syncInFlightRef.current = true;
      setSyncStatus('syncing');
      setSyncError(null);
      try {
        const updatedAt = await pushCloudWorkspace(authUserId, workspace, encryptedVault);
        lastSyncedSignatureRef.current = sig;
        setStoredCloudSyncedAt(authUserId, updatedAt);
        setStoredPendingChanges(authUserId, false);
        hasPendingLocalChangesRef.current = false;
        setLastSyncedAt(updatedAt);
        setSyncStatus('synced');
      } catch (err) {
        setSyncError(err instanceof Error ? err.message : 'Auto-sync failed.');
        setSyncStatus('error');
      } finally {
        syncInFlightRef.current = false;
      }
    }, 1200);

    return () => window.clearTimeout(timeoutId);
  }, [cloudConfigured, authUserId, workspace, encryptedVault]);

  const handleManualSync = async () => {
    if (!authUser) return;
    const ok = await pullAndReconcileCloud(authUser.id, { force: true });
    if (ok) {
      pushToast('success', 'Cloud Synced', 'Your workspace is up to date across devices.');
    } else {
      pushToast('error', 'Sync Failed', 'Check your internet connection and try again.');
    }
  };

  const handleSignOut = async () => {
    try {
      await signOutAccount();
      lockVault(true);
      cloudHydratedRef.current = false;
      lastSyncedSignatureRef.current = null;
      lastPullCheckRef.current = 0;
      hasPendingLocalChangesRef.current = false;
      setAuthUser(null);
      setLocalOnlyBypass(false);
      setSyncStatus('signed_out');
      pushToast('info', 'Signed Out', 'Your cloud session has been closed.');
    } catch (err) {
      pushToast('error', 'Sign Out Failed', err instanceof Error ? err.message : undefined);
    }
  };

  // App Lock inactivity auto-lock timer
  useEffect(() => {
    if (!appLockConfig?.enabled || appLocked || !appLockConfig.autoLockMinutes) return;
    const timeoutMs = appLockConfig.autoLockMinutes * 60 * 1000;
    let timerId: number;

    const resetTimer = () => {
      window.clearTimeout(timerId);
      timerId = window.setTimeout(() => {
        setAppLocked(true);
      }, timeoutMs);
    };

    const events: (keyof WindowEventMap)[] = ['pointerdown', 'keydown', 'mousemove', 'scroll'];
    events.forEach((ev) => window.addEventListener(ev, resetTimer, { passive: true }));
    resetTimer();

    return () => {
      window.clearTimeout(timerId);
      events.forEach((ev) => window.removeEventListener(ev, resetTimer));
    };
  }, [appLockConfig, appLocked]);

  // 5-minute inactivity auto-lock for Private Vault
  useEffect(() => {
    if (!vaultUnlocked) return;
    let timeoutId: number;

    const resetInactivityTimer = () => {
      window.clearTimeout(timeoutId);
      timeoutId = window.setTimeout(() => {
        masterPasswordRef.current = null;
        setVaultUnlocked(false);
        setVaultItems([]);
        pushToast('info', 'Vault Auto-Locked', 'Locked after 5 minutes of inactivity.');
      }, VAULT_INACTIVITY_MS);
    };

    const events: (keyof WindowEventMap)[] = ['pointerdown', 'keydown', 'mousemove', 'scroll'];
    events.forEach((ev) => window.addEventListener(ev, resetInactivityTimer, { passive: true }));
    resetInactivityTimer();

    return () => {
      window.clearTimeout(timeoutId);
      events.forEach((ev) => window.removeEventListener(ev, resetInactivityTimer));
    };
  }, [vaultUnlocked, pushToast]);

  // Clipboard helper
  const handleCopyText = useCallback(
    async (text: string, label: string) => {
      try {
        await navigator.clipboard.writeText(text);
        pushToast('success', `${label} copied`, 'Copied to your clipboard.');
      } catch {
        pushToast('error', 'Clipboard unavailable', 'Please copy the text manually.');
      }
    },
    [pushToast]
  );

  // Overview Quick Brain Dump
  const handleQuickDump = (text: string, folderId: string) => {
    const now = new Date().toISOString();
    const firstLine = text.split('\n')[0].trim();
    const title = firstLine.length > 48 ? `${firstLine.slice(0, 48)}...` : firstLine;
    const newNote: Note = {
      id: createId('note'),
      title: title || 'Quick Note',
      folderId,
      tags: ['quick-dump'],
      body: text,
      checklist: [],
      pinned: false,
      dueDate: null,
      createdAt: now,
      updatedAt: now,
    };
    setWorkspace((prev) => ({
      ...prev,
      notes: [newNote, ...prev.notes],
    }));
    const folder = workspace.folders.find((f) => f.id === folderId);
    pushToast('success', 'Saved to Memory Hub', folder ? `Added to ${folder.emoji} ${folder.name}` : undefined);
  };

  // Folder & Note handlers
  const handleCreateFolder = (name: string, emoji: string) => {
    const newFolder = { id: createId('folder'), name, emoji, createdAt: new Date().toISOString() };
    setWorkspace((prev) => ({ ...prev, folders: [...prev.folders, newFolder] }));
    setSelectedFolderId(newFolder.id);
    pushToast('success', 'Folder Created', `${emoji} ${name}`);
  };

  const handleRenameFolder = (folderId: string, name: string, emoji: string) => {
    setWorkspace((prev) => ({
      ...prev,
      folders: prev.folders.map((f) => (f.id === folderId ? { ...f, name, emoji } : f)),
    }));
    pushToast('success', 'Folder Updated', `${emoji} ${name}`);
  };

  const handleDeleteFolder = (folderId: string) => {
    setWorkspace((prev) => {
      if (prev.folders.length <= 1) return prev;
      const remaining = prev.folders.filter((f) => f.id !== folderId);
      const fallbackId = remaining[0].id;
      return {
        ...prev,
        folders: remaining,
        notes: prev.notes.map((n) => (n.folderId === folderId ? { ...n, folderId: fallbackId } : n)),
        files: prev.files.map((f) => (f.folderId === folderId ? { ...f, folderId: null } : f)),
      };
    });
    if (selectedFolderId === folderId) {
      setSelectedFolderId('all');
    }
    pushToast('info', 'Folder Deleted', 'Notes moved and files unfiled safely.');
  };

  const handleSaveNote = (noteData: Omit<Note, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }) => {
    const now = new Date().toISOString();
    const cleanDueDate = noteData.dueDate || null;
    const cleanDueTime = cleanDueDate ? (noteData.dueTime ?? null) : null;
    const cleanReminderEnabled = Boolean(cleanDueDate && noteData.reminderEnabled);

    if (noteData.id) {
      setWorkspace((prev) => ({
        ...prev,
        notes: prev.notes.map((n) => {
          if (n.id !== noteData.id) return n;
          const scheduleChanged =
            n.dueDate !== cleanDueDate ||
            (n.dueTime ?? null) !== cleanDueTime ||
            Boolean(n.reminderEnabled) !== cleanReminderEnabled;
          return {
            ...n,
            ...noteData,
            id: n.id,
            dueDate: cleanDueDate,
            dueTime: cleanDueTime,
            reminderEnabled: cleanReminderEnabled,
            reminderNotifiedAt: scheduleChanged ? null : (n.reminderNotifiedAt ?? null),
            updatedAt: now,
          };
        }),
      }));
      pushToast('success', 'Memory Updated');
    } else {
      const created: Note = {
        ...noteData,
        dueDate: cleanDueDate,
        dueTime: cleanDueTime,
        reminderEnabled: cleanReminderEnabled,
        reminderNotifiedAt: null,
        id: createId('note'),
        createdAt: now,
        updatedAt: now,
      };
      setWorkspace((prev) => ({ ...prev, notes: [created, ...prev.notes] }));
      pushToast(
        'success',
        cleanReminderEnabled ? 'Memory Reminder Set' : 'Memory Saved',
        cleanReminderEnabled && cleanDueDate
          ? `${created.title} — ${cleanDueDate} at ${formatTime12h(cleanDueTime) || '9:00 AM'}`
          : undefined
      );
    }
  };

  const handleDeleteNote = (noteId: string) => {
    setWorkspace((prev) => ({ ...prev, notes: prev.notes.filter((n) => n.id !== noteId) }));
    pushToast('info', 'Memory Deleted');
  };

  const handleTogglePinNote = (noteId: string) => {
    setWorkspace((prev) => ({
      ...prev,
      notes: prev.notes.map((n) =>
        n.id === noteId ? { ...n, pinned: !n.pinned, updatedAt: new Date().toISOString() } : n
      ),
    }));
  };

  const handleToggleChecklistItem = (noteId: string, itemId: string) => {
    setWorkspace((prev) => ({
      ...prev,
      notes: prev.notes.map((n) =>
        n.id === noteId
          ? {
              ...n,
              checklist: n.checklist.map((c) => (c.id === itemId ? { ...c, done: !c.done } : c)),
              updatedAt: new Date().toISOString(),
            }
          : n
      ),
    }));
  };

  // Sync true OS-level background alarms on Android APK whenever reminders change
  useEffect(() => {
    if (!isNativePlatform()) return;
    void syncNativeScheduledReminders({
      tasks: workspace.tasks,
      notes: workspace.notes,
      recurringBills: workspace.recurringBills ?? [],
      currency: workspace.settings.currency ?? '₹',
    });
  }, [workspace.tasks, workspace.notes, workspace.recurringBills, workspace.settings.currency]);

  // Global reminder checker for Tasks, Notes & Recurring Bills/EMIs
  useEffect(() => {
    const checkReminders = () => {
      const now = new Date();
      const ws = workspaceRef.current;
      const dueTasks = getDueTaskReminders(ws.tasks, now);
      const dueNotes = getDueNoteReminders(ws.notes, now);
      const dueBills = getDueRecurringBills(ws.recurringBills ?? [], now);
      if (dueTasks.length === 0 && dueNotes.length === 0 && dueBills.length === 0) return;

      const notifiedAt = now.toISOString();
      const monthKey = getMonthKey(now);
      const dueTaskIds = new Set(dueTasks.map((t) => t.id));
      const dueNoteIds = new Set(dueNotes.map((n) => n.id));
      const dueBillIds = new Set(dueBills.map((b) => b.id));
      const currency = ws.settings.currency ?? '₹';

      setWorkspace((prev) => ({
        ...prev,
        tasks:
          dueTaskIds.size > 0
            ? prev.tasks.map((t) =>
                dueTaskIds.has(t.id) ? { ...t, reminderNotifiedAt: notifiedAt } : t
              )
            : prev.tasks,
        notes:
          dueNoteIds.size > 0
            ? prev.notes.map((n) =>
                dueNoteIds.has(n.id) ? { ...n, reminderNotifiedAt: notifiedAt } : n
              )
            : prev.notes,
        recurringBills:
          dueBillIds.size > 0
            ? (prev.recurringBills ?? []).map((b) =>
                dueBillIds.has(b.id) ? { ...b, lastRemindedMonth: monthKey } : b
              )
            : prev.recurringBills,
      }));

      if (!ws.settings.timerMuted) {
        playTimerChime();
      }

      dueTasks.forEach((task) => {
        const timeLabel = formatTime12h(task.dueTime) || '9:00 AM';
        const body = `${task.title} (${task.priority} priority • ${timeLabel})`;
        showBrowserNotification('Task Reminder', body, `task-reminder-${task.id}`);
        pushToast('info', 'Task Reminder', body);
      });

      dueNotes.forEach((note) => {
        const timeLabel = formatTime12h(note.dueTime) || '9:00 AM';
        const body = `${note.title} (${timeLabel})`;
        showBrowserNotification('Memory Reminder', body, `note-reminder-${note.id}`);
        pushToast('info', 'Memory Reminder', body);
      });

      dueBills.forEach((bill) => {
        const body = `${bill.title} — ${formatCurrency(bill.amount, currency)} due today`;
        showBrowserNotification('Bill / EMI Reminder', body, `bill-reminder-${bill.id}-${monthKey}`);
        pushToast('info', 'Bill / EMI Due', body);
      });
    };

    checkReminders();
    const intervalId = window.setInterval(checkReminders, 15_000);
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        checkReminders();
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);

    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [pushToast]);

  // Tasks handlers
  const handleAddTask = (
    title: string,
    priority: TaskPriority,
    dueDate: string | null,
    dueTime: string | null = null,
    reminderEnabled: boolean = false
  ) => {
    const now = new Date().toISOString();
    const cleanDueTime = dueDate ? dueTime : null;
    const cleanReminderEnabled = Boolean(dueDate && reminderEnabled);
    setWorkspace((prev) => ({
      ...prev,
      tasks: [
        {
          id: createId('task'),
          title,
          priority,
          dueDate,
          dueTime: cleanDueTime,
          reminderEnabled: cleanReminderEnabled,
          reminderNotifiedAt: null,
          done: false,
          createdAt: now,
          completedAt: null,
        },
        ...prev.tasks,
      ],
    }));
    if (cleanReminderEnabled && dueDate) {
      const timeLabel = formatTime12h(cleanDueTime) || '9:00 AM';
      pushToast('success', 'Task Reminder Set', `${title} — ${dueDate} at ${timeLabel}`);
    }
  };

  const handleUpdateTask = (taskId: string, patch: TaskUpdatePatch) => {
    setWorkspace((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) => {
        if (t.id !== taskId) return t;
        const nextDueDate = patch.dueDate;
        const nextDueTime = nextDueDate ? patch.dueTime : null;
        const nextReminderEnabled = Boolean(nextDueDate && patch.reminderEnabled);
        const scheduleChanged =
          t.dueDate !== nextDueDate ||
          (t.dueTime ?? null) !== nextDueTime ||
          Boolean(t.reminderEnabled) !== nextReminderEnabled;
        return {
          ...t,
          title: patch.title,
          priority: patch.priority,
          dueDate: nextDueDate,
          dueTime: nextDueTime,
          reminderEnabled: nextReminderEnabled,
          reminderNotifiedAt: scheduleChanged ? null : (t.reminderNotifiedAt ?? null),
        };
      }),
    }));
    pushToast('success', 'Task Updated');
  };

  const handleToggleTask = (taskId: string) => {
    const nowMs = Date.now();
    setWorkspace((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) => {
        if (t.id !== taskId) return t;
        const nextDone = !t.done;
        let nextNotifiedAt = t.reminderNotifiedAt ?? null;
        if (!nextDone && t.reminderEnabled && t.dueDate) {
          const reminderAt = getTaskReminderDate(t);
          if (reminderAt && reminderAt.getTime() > nowMs) {
            nextNotifiedAt = null;
          }
        }
        return {
          ...t,
          done: nextDone,
          completedAt: nextDone ? new Date().toISOString() : null,
          reminderNotifiedAt: nextNotifiedAt,
        };
      }),
    }));
  };

  const handleTestNotification = () => {
    if (!workspaceRef.current.settings.timerMuted) {
      playTimerChime();
    }
    if (isNativePlatform()) {
      void (async () => {
        const perm = await requestNativeNotificationPermission();
        if (perm !== 'granted') {
          pushToast('error', 'Permission Needed', 'Allow notifications for MySpace OS in Android Settings.');
          return;
        }
        const ok = await fireNativeTestNotification();
        pushToast(
          ok ? 'success' : 'info',
          'Test Reminder Scheduled',
          ok ? 'Check your phone notification shade in ~2 seconds.' : 'Could not schedule native test alert.'
        );
      })();
      return;
    }
    const shown = showBrowserNotification(
      'MySpace OS — Reminder Test',
      'Task reminders are active with date, time, and sound alerts.',
      'myspace-reminder-test'
    );
    pushToast(
      shown ? 'success' : 'info',
      'Test Reminder Sent',
      shown
        ? 'Check your browser or system notification panel.'
        : 'In-app toast & chime are active. Allow browser notifications for system popups.'
    );
  };

  const handleDeleteTask = (taskId: string) => {
    setWorkspace((prev) => ({ ...prev, tasks: prev.tasks.filter((t) => t.id !== taskId) }));
  };

  const handleClearCompletedTasks = () => {
    setWorkspace((prev) => ({ ...prev, tasks: prev.tasks.filter((t) => !t.done) }));
    pushToast('info', 'Completed Tasks Cleared');
  };

  // Finance handlers
  const handleSaveTransaction = (txData: TransactionInput) => {
    const now = new Date().toISOString();
    const toPaymentMode =
      txData.type === 'transfer'
        ? (txData.toPaymentMode ?? (txData.paymentMode === 'online' ? 'cash' : 'online'))
        : undefined;

    if (txData.id) {
      setWorkspace((prev) => ({
        ...prev,
        transactions: prev.transactions.map((tx) =>
          tx.id === txData.id
            ? {
                ...tx,
                title: txData.title,
                description: txData.title,
                amount: txData.amount,
                type: txData.type,
                paymentMode: txData.paymentMode,
                toPaymentMode,
                category: txData.type === 'transfer' ? 'Transfer' : txData.category,
                date: txData.date,
                notes: txData.notes,
              }
            : tx
        ),
      }));
      pushToast('success', 'Transaction Updated');
    } else {
      const created: FinanceTransaction = {
        id: createId('tx'),
        type: txData.type,
        paymentMode: txData.paymentMode,
        toPaymentMode,
        amount: txData.amount,
        category: txData.type === 'transfer' ? 'Transfer' : txData.category,
        title: txData.title,
        description: txData.title,
        notes: txData.notes,
        date: txData.date,
        recurring: false,
        createdAt: now,
      };
      setWorkspace((prev) => ({
        ...prev,
        transactions: [created, ...prev.transactions],
      }));
      pushToast(
        'success',
        txData.type === 'transfer' ? 'Transfer Saved' : 'Transaction Added',
        txData.title
      );
    }
  };

  const handleSaveRecurringBill = (billData: RecurringBillInput) => {
    const now = new Date().toISOString();
    if (billData.id) {
      setWorkspace((prev) => ({
        ...prev,
        recurringBills: (prev.recurringBills ?? []).map((b) =>
          b.id === billData.id
            ? {
                ...b,
                ...billData,
                id: b.id,
                lastRemindedMonth:
                  b.dueDay !== billData.dueDay ||
                  b.reminderTime !== billData.reminderTime ||
                  b.reminderEnabled !== billData.reminderEnabled
                    ? null
                    : b.lastRemindedMonth,
              }
            : b
        ),
      }));
      pushToast('success', 'Bill / EMI Updated');
    } else {
      const created: RecurringBill = {
        id: createId('bill'),
        title: billData.title,
        amount: billData.amount,
        category: billData.category,
        paymentMode: billData.paymentMode,
        dueDay: billData.dueDay,
        reminderTime: billData.reminderTime,
        reminderEnabled: billData.reminderEnabled,
        notes: billData.notes,
        lastPaidMonth: null,
        lastRemindedMonth: null,
        createdAt: now,
      };
      setWorkspace((prev) => ({
        ...prev,
        recurringBills: [created, ...(prev.recurringBills ?? [])],
      }));
      pushToast('success', 'Bill / EMI Added', `${billData.title} (day ${billData.dueDay})`);
    }
  };

  const handleDeleteRecurringBill = (billId: string) => {
    setWorkspace((prev) => ({
      ...prev,
      recurringBills: (prev.recurringBills ?? []).filter((b) => b.id !== billId),
    }));
    pushToast('info', 'Bill / EMI Deleted');
  };

  const handleMarkBillPaid = (bill: RecurringBill) => {
    const today = getTodayKey();
    const monthKey = getMonthKey();
    const now = new Date().toISOString();
    const tx: FinanceTransaction = {
      id: createId('tx'),
      type: 'expense',
      paymentMode: bill.paymentMode,
      amount: bill.amount,
      category: bill.category,
      title: bill.title,
      description: bill.title,
      notes: bill.notes ? `${bill.notes} (Recurring bill)` : 'Paid from Recurring Bills / EMIs',
      date: today,
      recurring: true,
      createdAt: now,
    };
    setWorkspace((prev) => ({
      ...prev,
      transactions: [tx, ...prev.transactions],
      recurringBills: (prev.recurringBills ?? []).map((b) =>
        b.id === bill.id ? { ...b, lastPaidMonth: monthKey } : b
      ),
    }));
    pushToast('success', 'Bill Marked Paid', `${bill.title} logged as expense.`);
  };

  // Fuel / Petrol Mileage handlers
  const handleSaveFuelLog = (input: FuelLogInput) => {
    const now = new Date().toISOString();
    const pricePerLiter =
      input.liters > 0 && input.amount > 0 ? Math.round((input.amount / input.liters) * 100) / 100 : null;

    if (input.id) {
      setWorkspace((prev) => ({
        ...prev,
        fuelLogs: (prev.fuelLogs ?? []).map((log) =>
          log.id === input.id
            ? {
                ...log,
                vehicle: input.vehicle,
                date: input.date,
                odometerKm: input.odometerKm,
                amount: input.amount,
                liters: input.liters,
                pricePerLiter,
                isResetBaseline: Boolean(input.isResetBaseline),
                notes: input.notes,
              }
            : log
        ),
      }));
      pushToast('success', 'Fuel Log Updated');
      return;
    }

    const created: FuelLogEntry = {
      id: createId('fuel'),
      vehicle: input.vehicle,
      date: input.date,
      odometerKm: input.odometerKm,
      amount: input.amount,
      liters: input.liters,
      pricePerLiter,
      isResetBaseline: Boolean(input.isResetBaseline),
      notes: input.notes,
      createdAt: now,
    };

    const financeTx: FinanceTransaction | null = input.logToFinance
      ? {
          id: createId('tx'),
          type: 'expense',
          paymentMode: input.paymentMode ?? 'online',
          amount: input.amount,
          category: 'Transport',
          title: `Petrol — ${input.vehicle}`,
          description: `Petrol — ${input.vehicle}`,
          notes: `${input.liters} L @ ${input.odometerKm} km${input.notes ? ` • ${input.notes}` : ''}`,
          date: input.date,
          recurring: false,
          createdAt: now,
        }
      : null;

    setWorkspace((prev) => ({
      ...prev,
      fuelLogs: [created, ...(prev.fuelLogs ?? [])],
      transactions: financeTx ? [financeTx, ...prev.transactions] : prev.transactions,
    }));

    pushToast(
      'success',
      'Petrol Fill-Up Saved',
      financeTx
        ? `${input.odometerKm.toLocaleString()} km (${input.liters} L) + added to Finance.`
        : `${input.odometerKm.toLocaleString()} km (${input.liters} L)`
    );
  };

  const handleDeleteFuelLog = (logId: string) => {
    setWorkspace((prev) => ({
      ...prev,
      fuelLogs: (prev.fuelLogs ?? []).filter((l) => l.id !== logId),
    }));
    pushToast('info', 'Fuel Log Deleted');
  };

  const handleDeleteTransaction = (txId: string) => {
    setWorkspace((prev) => ({
      ...prev,
      transactions: prev.transactions.filter((tx) => tx.id !== txId),
    }));
    pushToast('info', 'Transaction Deleted');
  };

  // Markets watchlist handlers (view-only TradingView symbols; zero trading)
  const handleAddMarketSymbol = (item: MarketSymbol) => {
    const normalized = normalizeMarketSymbol(item.symbol);
    setWorkspace((prev) => {
      const current = getEffectiveWatchlist(prev.marketWatchlist);
      if (current.some((s) => normalizeMarketSymbol(s.symbol) === normalized)) {
        return prev;
      }
      return {
        ...prev,
        marketWatchlist: [{ ...item, symbol: normalized }, ...current],
      };
    });
    pushToast('success', 'Symbol Added', `${item.label} (${normalized})`);
  };

  const handleRemoveMarketSymbol = (symbol: string) => {
    const normalized = normalizeMarketSymbol(symbol);
    setWorkspace((prev) => ({
      ...prev,
      marketWatchlist: getEffectiveWatchlist(prev.marketWatchlist).filter(
        (s) => normalizeMarketSymbol(s.symbol) !== normalized
      ),
    }));
    pushToast('info', 'Symbol Removed', normalized);
  };

  const handleResetMarketWatchlist = () => {
    setWorkspace((prev) => ({
      ...prev,
      marketWatchlist: [...DEFAULT_MARKET_WATCHLIST],
    }));
    pushToast('info', 'Watchlist Reset', 'Restored default Global & Indian (BSE) symbols.');
  };

  const handleConvertNseToBse = () => {
    setWorkspace((prev) => ({
      ...prev,
      marketWatchlist: convertWatchlistNseToBse(getEffectiveWatchlist(prev.marketWatchlist)),
    }));
    pushToast('success', 'Switched to BSE', 'Updated Indian NSE symbols to BSE for TradingView embeds.');
  };

  // Market Portfolio Holdings & Journal handlers (View-only tracking; synced across devices)
  const handleSaveHolding = (input: MarketHoldingInput) => {
    const now = new Date().toISOString();
    if (input.id) {
      setWorkspace((prev) => ({
        ...prev,
        marketHoldings: (prev.marketHoldings ?? []).map((h) =>
          h.id === input.id ? { ...h, ...input, id: h.id, updatedAt: now } : h
        ),
      }));
      pushToast('success', 'Holding Updated', input.symbol);
    } else {
      const created: MarketHolding = {
        id: createId('hold'),
        ...input,
        createdAt: now,
        updatedAt: now,
      };
      setWorkspace((prev) => ({
        ...prev,
        marketHoldings: [created, ...(prev.marketHoldings ?? [])],
      }));
      pushToast('success', 'Holding Added', input.symbol);
    }
  };

  const handleDeleteHolding = (holdingId: string) => {
    setWorkspace((prev) => ({
      ...prev,
      marketHoldings: (prev.marketHoldings ?? []).filter((h) => h.id !== holdingId),
    }));
    pushToast('info', 'Holding Removed');
  };

  const handleAddJournalItem = (input: MarketJournalInput) => {
    const created: MarketJournalItem = {
      id: createId('mjournal'),
      ...input,
      done: false,
      createdAt: new Date().toISOString(),
    };
    setWorkspace((prev) => ({
      ...prev,
      marketJournal: [created, ...(prev.marketJournal ?? [])],
    }));
    pushToast('success', 'Market Note Saved', input.symbol);
  };

  const handleToggleJournalItem = (id: string) => {
    setWorkspace((prev) => ({
      ...prev,
      marketJournal: (prev.marketJournal ?? []).map((item) =>
        item.id === id ? { ...item, done: !item.done } : item
      ),
    }));
  };

  const handleDeleteJournalItem = (id: string) => {
    setWorkspace((prev) => ({
      ...prev,
      marketJournal: (prev.marketJournal ?? []).filter((item) => item.id !== id),
    }));
    pushToast('info', 'Market Note Deleted');
  };

  // Files Manager handlers (metadata only; binaries live in IndexedDB)
  const handleAddFiles = (newFiles: FileMetadata[]) => {
    setWorkspace((prev) => ({
      ...prev,
      files: [...newFiles, ...prev.files],
    }));
  };

  const handleRenameFile = (fileId: string, newName: string) => {
    const now = new Date().toISOString();
    setWorkspace((prev) => ({
      ...prev,
      files: prev.files.map((f) =>
        f.id === fileId ? { ...f, name: newName, updatedAt: now } : f
      ),
    }));
    pushToast('success', 'File Renamed', newName);
  };

  const handleMoveFile = (fileId: string, folderId: string | null) => {
    const now = new Date().toISOString();
    setWorkspace((prev) => ({
      ...prev,
      files: prev.files.map((f) =>
        f.id === fileId ? { ...f, folderId, updatedAt: now } : f
      ),
    }));
    pushToast('success', 'File Moved');
  };

  const handleDeleteFile = (fileId: string) => {
    setWorkspace((prev) => ({
      ...prev,
      files: prev.files.filter((f) => f.id !== fileId),
    }));
    pushToast('info', 'File Deleted');
  };

  // AI Assistant conversation handlers (100% local deterministic retrieval; Private Vault excluded)
  const handleCreateAiConversation = (title?: string): AiConversation => {
    const created = createConversation(title);
    setWorkspace((prev) => ({
      ...prev,
      aiConversations: [created, ...prev.aiConversations],
    }));
    return created;
  };

  const handleRenameAiConversation = (conversationId: string, newTitle: string) => {
    const now = new Date().toISOString();
    setWorkspace((prev) => ({
      ...prev,
      aiConversations: prev.aiConversations.map((c) =>
        c.id === conversationId ? { ...c, title: newTitle, updatedAt: now } : c
      ),
    }));
    pushToast('success', 'Conversation Renamed');
  };

  const handleDeleteAiConversation = (conversationId: string) => {
    setWorkspace((prev) => ({
      ...prev,
      aiConversations: prev.aiConversations.filter((c) => c.id !== conversationId),
    }));
    pushToast('info', 'Conversation Deleted');
  };

  const handleSendAiMessage = async (
    conversationId: string | null,
    content: string
  ): Promise<string> => {
    const userMsg = createUserMessage(content);
    const existing = conversationId
      ? workspace.aiConversations.find((c) => c.id === conversationId)
      : undefined;

    const targetId = existing ? existing.id : createId('ai');
    const createdAt = existing ? existing.createdAt : userMsg.createdAt;
    const derivedTitle = deriveConversationTitle(content);

    // Immediately record user prompt
    if (existing) {
      setWorkspace((prev) => ({
        ...prev,
        aiConversations: prev.aiConversations.map((c) =>
          c.id === existing.id
            ? {
                ...c,
                title:
                  c.messages.length === 0 && c.title === 'New Conversation'
                    ? derivedTitle
                    : c.title,
                messages: [...c.messages, userMsg],
                updatedAt: userMsg.createdAt,
              }
            : c
        ),
      }));
    } else {
      const created: AiConversation = {
        id: targetId,
        title: derivedTitle,
        mode: 'local',
        messages: [userMsg],
        createdAt,
        updatedAt: userMsg.createdAt,
      };
      setWorkspace((prev) => ({
        ...prev,
        aiConversations: [created, ...prev.aiConversations],
      }));
    }

    // Retrieve answer via optional BYOK Gemini/Groq or deterministic local search (Vault strictly excluded)
    const aiContext = {
      folders: workspace.folders,
      notes: workspace.notes,
      tasks: workspace.tasks,
      projects: [],
      events: [],
      transactions: workspace.transactions,
      budgets: workspace.budgets,
      recurringBills: workspace.recurringBills ?? [],
      currency: workspace.settings.currency ?? '$',
    };

    const reply =
      byokAiConfig.provider !== 'local' && byokAiConfig.apiKey.trim()
        ? await queryByokAi(content, byokAiConfig, aiContext)
        : await localAiProvider.answer(content, aiContext);

    const assistantMsg = createAssistantMessage(reply.content, reply.sources);

    setWorkspace((prev) => ({
      ...prev,
      aiConversations: prev.aiConversations.map((c) =>
        c.id === targetId
          ? {
              ...c,
              messages: [...c.messages, assistantMsg],
              updatedAt: assistantMsg.createdAt,
            }
          : c
      ),
    }));

    return targetId;
  };

  // Vault cryptographic handlers
  const handleSetupVault = async (masterPassword: string) => {
    const record = await encryptVaultItems([], masterPassword);
    if (!saveEncryptedVault(record)) {
      throw new Error('Unable to save encrypted vault to local storage.');
    }
    setEncryptedVault(record);
    masterPasswordRef.current = masterPassword;
    setVaultItems([]);
    setVaultUnlocked(true);
    pushToast('success', 'Private Vault Created', 'Encrypted with AES-256-GCM.');
  };

  const handleUnlockVault = async (masterPassword: string) => {
    if (!encryptedVault) throw new Error('Vault is not initialized.');
    const items = await decryptVaultItems(encryptedVault, masterPassword);
    masterPasswordRef.current = masterPassword;
    setVaultItems(items);
    setVaultUnlocked(true);
    pushToast('success', 'Private Vault Unlocked');
  };

  const handleSaveVaultItems = async (items: VaultItem[]) => {
    if (!masterPasswordRef.current) {
      pushToast('error', 'Vault Locked', 'Please unlock your vault again.');
      return;
    }
    const record = await encryptVaultItems(items, masterPasswordRef.current);
    if (!saveEncryptedVault(record)) {
      pushToast('error', 'Vault Save Failed', 'Could not write encrypted vault to local storage.');
      return;
    }
    setEncryptedVault(record);
    setVaultItems(items);
    pushToast('success', 'Vault Updated', 'Saved and re-encrypted locally.');
  };

  const handleChangeMasterPassword = async (currentPassword: string, newPassword: string) => {
    if (!encryptedVault) throw new Error('Vault is not initialized.');
    const items = await decryptVaultItems(encryptedVault, currentPassword);
    const updatedRecord = await encryptVaultItems(items, newPassword);
    if (!saveEncryptedVault(updatedRecord)) {
      throw new Error('Unable to save re-encrypted vault to local storage.');
    }
    setEncryptedVault(updatedRecord);
    masterPasswordRef.current = newPassword;
    setVaultItems(items);
    pushToast('success', 'Master Password Changed', 'Vault re-encrypted with new key.');
  };

  const handleWipeVault = () => {
    saveEncryptedVault(null);
    setEncryptedVault(null);
    masterPasswordRef.current = null;
    setVaultItems([]);
    setVaultUnlocked(false);
    pushToast('info', 'Private Vault Wiped', 'You can create a new vault anytime.');
  };

  // Settings & Backup handlers
  const handleUpdateSettings = (patch: Partial<WorkspaceSettings>) => {
    setWorkspace((prev) => ({
      ...prev,
      settings: { ...prev.settings, ...patch },
    }));
  };

  const handleToggleOverviewWidget = (key: keyof OverviewWidgetSettings) => {
    setWorkspace((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        overviewWidgets: {
          ...prev.settings.overviewWidgets,
          [key]: !prev.settings.overviewWidgets[key],
        },
      },
    }));
  };

  const handleExportBackup = () => {
    const exportedAt = new Date().toISOString();
    const updatedWorkspace: WorkspaceData = {
      ...workspace,
      settings: {
        ...workspace.settings,
        lastBackupAt: exportedAt,
        backupBannerDismissedAt: null,
      },
    };
    setWorkspace(updatedWorkspace);
    const payload = buildBackupPayload(updatedWorkspace, encryptedVault);

    if (isNativeAndroid()) {
      void writeBackupJsonToAndroid(
        payload,
        autoBackupConfigRef.current.keepLatestCopy,
        getTodayKey(),
        autoBackupConfigRef.current.androidSubdir
      )
        .then(({ fileName, folderPath }) => {
          pushToast('success', 'Backup Saved', `Saved ${fileName} to ${folderPath}`);
        })
        .catch((err) => {
          pushToast(
            'error',
            'Backup Failed',
            err instanceof Error ? err.message : 'Could not save backup to phone Documents folder.'
          );
        });
      return;
    }

    downloadBackupJson(payload);
    pushToast('success', 'Backup Exported', 'Saved locally with encrypted vault.');
  };

  // Daily Auto-Backup runner (writes 1 encrypted JSON backup/day to connected Google Drive/PC folder or Android Documents/MySpaceOS/Backups)
  const autoBackupConfigRef = useRef(autoBackupConfig);
  const autoBackupRunningRef = useRef(false);
  const autoBackupNotifiedRef = useRef(false);
  autoBackupConfigRef.current = autoBackupConfig;

  const executeAutoBackup = useCallback(
    async (force: boolean = false) => {
      if (autoBackupRunningRef.current) return;
      autoBackupRunningRef.current = true;
      try {
        const payload = buildBackupPayload(workspaceRef.current, encryptedVaultRef.current);
        const result = await runAutoBackup({
          payload,
          config: autoBackupConfigRef.current,
          force,
        });

        if (result.status === 'saved' && result.config) {
          setAutoBackupConfig(result.config);
          setWorkspace((prev) => ({
            ...prev,
            settings: {
              ...prev.settings,
              lastBackupAt: result.config!.lastAutoBackupAt,
              backupBannerDismissedAt: null,
            },
          }));
          pushToast(
            'success',
            force ? 'Backup Saved' : 'Daily Auto-Backup Saved',
            result.folderName
              ? `Saved ${result.fileName} to ${result.folderName}`
              : result.fileName
          );
          autoBackupNotifiedRef.current = false;
        } else if (result.status === 'needs_permission' && (force || !autoBackupNotifiedRef.current)) {
          if (autoBackupConfigRef.current.enabled) {
            autoBackupNotifiedRef.current = true;
            pushToast(
              'info',
              'Daily Backup Needs Folder Access',
              'Open Customize & Backup and click Reconnect to resume daily backups.'
            );
          }
        } else if (result.status === 'error' && force) {
          pushToast('error', 'Auto-Backup Failed', result.error);
        }
      } finally {
        autoBackupRunningRef.current = false;
      }
    },
    [pushToast]
  );

  useEffect(() => {
    if (!autoBackupConfig.enabled) return;
    const startupTimer = window.setTimeout(() => {
      void executeAutoBackup(false);
    }, 3000);
    const intervalId = window.setInterval(() => {
      void executeAutoBackup(false);
    }, 30 * 60 * 1000);
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        void executeAutoBackup(false);
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.clearTimeout(startupTimer);
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [autoBackupConfig.enabled, executeAutoBackup]);

  const handleImportBackup = (payload: BackupPayload, mode: 'merge' | 'replace') => {
    if (mode === 'merge') {
      setWorkspace((prev) => mergeWorkspaces(prev, payload.workspace));
      if (!encryptedVault && payload.encryptedVault) {
        if (!saveEncryptedVault(payload.encryptedVault)) {
          pushToast('error', 'Vault Restore Failed', 'Could not save encrypted vault to local storage.');
          return;
        }
        setEncryptedVault(payload.encryptedVault);
      }
      pushToast('success', 'Backup Merged', 'Added missing items without overwriting recent work.');
    } else {
      if (!saveEncryptedVault(payload.encryptedVault)) {
        pushToast('error', 'Vault Restore Failed', 'Could not save encrypted vault to local storage.');
        return;
      }
      setWorkspace(payload.workspace);
      setEncryptedVault(payload.encryptedVault);
      lockVault(true);
      pushToast('success', 'Workspace Restored', 'Replaced local workspace with backup.');
    }
  };

  const showBackupBanner = shouldShowBackupReminder(workspace);
  const activeTasksCount = workspace.tasks.filter((t) => !t.done).length;
  const marketWatchlist = getEffectiveWatchlist(workspace.marketWatchlist);

  if (cloudConfigured && authChecking) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-3 bg-slate-50 dark:bg-slate-950 text-slate-500 dark:text-slate-400">
        <BrandLogo size={52} className="shadow-lg rounded-2xl" />
        <div className="flex items-center gap-2 text-xs sm:text-sm">
          <Loader2 className="w-4 h-4 animate-spin accent-text" />
          <span>Checking account session...</span>
        </div>
      </div>
    );
  }

  if (cloudConfigured && passwordRecovery) {
    return (
      <>
        <AuthScreen
          workspaceName={workspace.settings.workspaceName || 'MySpace OS'}
          recoveryMode
          onAuthenticated={() => {
            setPasswordRecovery(false);
            setLocalOnlyBypass(false);
          }}
          onPasswordUpdated={() => {
            setPasswordRecovery(false);
            setLocalOnlyBypass(false);
            if (typeof window !== 'undefined' && window.location.hash) {
              window.history.replaceState(null, '', window.location.pathname + window.location.search);
            }
            pushToast('success', 'Password Updated', 'Your account password has been changed.');
          }}
        />
        <ToastContainer
          toasts={toasts}
          onDismiss={(id) => setToasts((prev) => prev.filter((t) => t.id !== id))}
        />
      </>
    );
  }

  if (cloudConfigured && !authUser && !localOnlyBypass) {
    return (
      <>
        <AuthScreen
          workspaceName={workspace.settings.workspaceName || 'MySpace OS'}
          onAuthenticated={() => {
            setLocalOnlyBypass(false);
          }}
          onContinueLocal={() => setLocalOnlyBypass(true)}
        />
        <ToastContainer
          toasts={toasts}
          onDismiss={(id) => setToasts((prev) => prev.filter((t) => t.id !== id))}
        />
      </>
    );
  }

  if (appLockConfig?.enabled && appLocked) {
    return (
      <>
        <AppLockScreen
          workspaceName={workspace.settings.workspaceName || 'MySpace OS'}
          config={appLockConfig}
          cloudEmail={authUser?.email ?? null}
          onUnlock={() => setAppLocked(false)}
          onForgotPinSignOut={() => {
            disableAppLock();
            setAppLockConfig(null);
            setAppLocked(false);
            if (cloudConfigured && authUser) {
              void handleSignOut();
            } else {
              pushToast('info', 'App Lock Reset', 'PIN lock has been cleared on this device.');
            }
          }}
        />
        <ToastContainer
          toasts={toasts}
          onDismiss={(id) => setToasts((prev) => prev.filter((t) => t.id !== id))}
        />
      </>
    );
  }

  return (
    <div className="min-h-screen flex bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 transition-colors">
      <Sidebar
        activeView={activeView}
        onSelectView={setActiveView}
        workspaceName={workspace.settings.workspaceName || 'MySpace OS'}
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed((c) => !c)}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        vaultConfigured={encryptedVault !== null}
        vaultUnlocked={vaultUnlocked}
        theme={workspace.settings.theme}
        onToggleTheme={() =>
          handleUpdateSettings({
            theme: workspace.settings.theme === 'dark' ? 'light' : 'dark',
          })
        }
        onOpenCommandPalette={() => setCommandPaletteOpen(true)}
        notesCount={workspace.notes.length}
        activeTasksCount={activeTasksCount}
        transactionsCount={workspace.transactions.length}
        fuelLogsCount={(workspace.fuelLogs ?? []).length}
        marketsCount={marketWatchlist.length}
        filesCount={workspace.files.length}
        aiConversationsCount={workspace.aiConversations.length}
        cloudEmail={authUser?.email ?? null}
        cloudSyncStatus={syncStatus}
      />

      <div className="flex-1 flex flex-col min-w-0">
        {/* Mobile Top Bar */}
        <header className="md:hidden sticky top-0 z-30 flex items-center justify-between px-4 h-14 border-b border-slate-200 dark:border-slate-800 bg-white/90 dark:bg-slate-900/90 backdrop-blur-md">
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            className="p-2 -ml-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            aria-label="Open menu"
          >
            <Menu className="w-5 h-5" />
          </button>
          <span className="text-sm font-semibold truncate">
            {workspace.settings.workspaceName || 'MySpace OS'}
          </span>
          <div className="flex items-center gap-1 -mr-2">
            {appLockConfig?.enabled && (
              <button
                type="button"
                onClick={() => setAppLocked(true)}
                className="p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                aria-label="Lock app"
                title="Lock app"
              >
                <Lock className="w-4 h-4" />
              </button>
            )}
            <button
              type="button"
              onClick={() => setCommandPaletteOpen(true)}
              className="p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              aria-label="Search workspace"
            >
              <Search className="w-5 h-5" />
            </button>
          </div>
        </header>

        {/* Main Content */}
        <main className="flex-1 px-4 sm:px-6 lg:px-10 py-6 pb-24 sm:py-8 md:pb-8 max-w-6xl w-full mx-auto space-y-6">
          {/* 7-Day Backup Reminder Banner */}
          {showBackupBanner && (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-amber-200 dark:border-amber-500/30 bg-amber-50/90 dark:bg-amber-500/10 px-4 py-3 text-xs sm:text-sm text-amber-900 dark:text-amber-200">
              <div className="flex items-center gap-2.5">
                <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                <span>
                  It&apos;s been over 7 days since your last local backup. Export a JSON snapshot to keep your data safe.
                </span>
              </div>
              <div className="flex items-center gap-2 shrink-0 self-end sm:self-auto">
                <button
                  type="button"
                  onClick={handleExportBackup}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-medium"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Export Backup</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    handleUpdateSettings({ backupBannerDismissedAt: new Date().toISOString() })
                  }
                  className="p-1.5 rounded-lg text-amber-700 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-500/20"
                  aria-label="Dismiss backup reminder"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {activeView === 'overview' && (
            <OverviewView
              settings={workspace.settings}
              folders={workspace.folders}
              notes={workspace.notes}
              tasks={workspace.tasks}
              transactions={workspace.transactions}
              files={workspace.files}
              vaultConfigured={encryptedVault !== null}
              vaultUnlocked={vaultUnlocked}
              onQuickDump={handleQuickDump}
              onToggleTask={handleToggleTask}
              onNavigate={setActiveView}
              onOpenNote={(noteId) => {
                setSelectedFolderId('all');
                setHighlightedNoteId(noteId);
                setActiveView('notes');
              }}
              onQuickCreateTask={() => {
                setActiveView('tasks');
                setAutoFocusNewTask(true);
              }}
              onQuickCreateTransaction={() => {
                setActiveView('finance');
                setAutoOpenNewTransaction(true);
              }}
            />
          )}

          {activeView === 'finance' && (
            <FinanceView
              transactions={workspace.transactions}
              currency={workspace.settings.currency ?? '$'}
              openingBalances={workspace.settings.financeOpeningBalances}
              recurringBills={workspace.recurringBills ?? []}
              autoOpenNewTransaction={autoOpenNewTransaction}
              onConsumeAutoOpenNewTransaction={() => setAutoOpenNewTransaction(false)}
              onSaveTransaction={handleSaveTransaction}
              onDeleteTransaction={handleDeleteTransaction}
              onChangeCurrency={(currency) => handleUpdateSettings({ currency })}
              onSaveOpeningBalances={(financeOpeningBalances) => {
                handleUpdateSettings({ financeOpeningBalances });
                pushToast('success', 'Balances Updated', 'Bank / Online & Cash balances saved.');
              }}
              onSaveRecurringBill={handleSaveRecurringBill}
              onDeleteRecurringBill={handleDeleteRecurringBill}
              onMarkBillPaid={handleMarkBillPaid}
            />
          )}

          {activeView === 'fuel' && (
            <FuelView
              fuelLogs={workspace.fuelLogs ?? []}
              currency={workspace.settings.currency ?? '₹'}
              onSaveFuelLog={handleSaveFuelLog}
              onDeleteFuelLog={handleDeleteFuelLog}
            />
          )}

          {activeView === 'markets' && (
            <MarketsView
              watchlist={marketWatchlist}
              theme={workspace.settings.theme}
              currency={workspace.settings.currency ?? '₹'}
              holdings={workspace.marketHoldings ?? []}
              journal={workspace.marketJournal ?? []}
              initialTab={marketsInitialTab}
              onConsumeInitialTab={() => setMarketsInitialTab(undefined)}
              onAddSymbol={handleAddMarketSymbol}
              onRemoveSymbol={handleRemoveMarketSymbol}
              onResetWatchlist={handleResetMarketWatchlist}
              onConvertNseToBse={handleConvertNseToBse}
              onSaveHolding={handleSaveHolding}
              onDeleteHolding={handleDeleteHolding}
              onAddJournalItem={handleAddJournalItem}
              onToggleJournalItem={handleToggleJournalItem}
              onDeleteJournalItem={handleDeleteJournalItem}
            />
          )}

          {activeView === 'files' && (
            <FilesView
              files={workspace.files}
              folders={workspace.folders}
              onAddFiles={handleAddFiles}
              onRenameFile={handleRenameFile}
              onMoveFile={handleMoveFile}
              onDeleteFile={handleDeleteFile}
              onNotify={pushToast}
            />
          )}

          {activeView === 'ai' && (
            <AiView
              conversations={workspace.aiConversations}
              autoCreateConversation={autoCreateAiConversation}
              onConsumeAutoCreateConversation={() => setAutoCreateAiConversation(false)}
              onCreateConversation={handleCreateAiConversation}
              onRenameConversation={handleRenameAiConversation}
              onDeleteConversation={handleDeleteAiConversation}
              onSendMessage={handleSendAiMessage}
              onNavigateSource={setActiveView}
              providerLabel={getAiProviderLabel(byokAiConfig)}
              byokConfig={byokAiConfig}
              onSaveByokConfig={(cfg) => {
                saveByokAiConfig(cfg);
                setByokAiConfig(cfg);
                pushToast(
                  'success',
                  'AI Provider Updated',
                  `Active mode: ${getAiProviderLabel(cfg)}`
                );
              }}
            />
          )}

          {activeView === 'notes' && (
            <NotesHubView
              folders={workspace.folders}
              notes={workspace.notes}
              selectedFolderId={selectedFolderId}
              onSelectFolderId={setSelectedFolderId}
              highlightedNoteId={highlightedNoteId}
              onClearHighlightedNote={() => setHighlightedNoteId(null)}
              autoOpenNewNote={autoOpenNewNote}
              onConsumeAutoOpenNewNote={() => setAutoOpenNewNote(false)}
              onCreateFolder={handleCreateFolder}
              onRenameFolder={handleRenameFolder}
              onDeleteFolder={handleDeleteFolder}
              onSaveNote={handleSaveNote}
              onDeleteNote={handleDeleteNote}
              onTogglePinNote={handleTogglePinNote}
              onToggleChecklistItem={handleToggleChecklistItem}
              onCopyText={handleCopyText}
            />
          )}

          {activeView === 'tasks' && (
            <TasksHabitsView
              tasks={workspace.tasks}
              autoFocusNewTask={autoFocusNewTask}
              onConsumeAutoFocusNewTask={() => setAutoFocusNewTask(false)}
              onAddTask={handleAddTask}
              onUpdateTask={handleUpdateTask}
              onToggleTask={handleToggleTask}
              onDeleteTask={handleDeleteTask}
              onClearCompletedTasks={handleClearCompletedTasks}
              soundMuted={workspace.settings.timerMuted}
              onToggleSound={() =>
                handleUpdateSettings({ timerMuted: !workspace.settings.timerMuted })
              }
              onTestNotification={handleTestNotification}
            />
          )}

          {activeView === 'vault' && (
            <VaultView
              vaultConfigured={encryptedVault !== null}
              vaultUnlocked={vaultUnlocked}
              vaultItems={vaultItems}
              onSetupVault={handleSetupVault}
              onUnlockVault={handleUnlockVault}
              onLockVault={() => lockVault(false)}
              onSaveVaultItems={handleSaveVaultItems}
              onChangeMasterPassword={handleChangeMasterPassword}
              onWipeVault={handleWipeVault}
              onCopyText={handleCopyText}
            />
          )}

          {activeView === 'settings' && (
            <SettingsView
              settings={workspace.settings}
              onUpdateSettings={handleUpdateSettings}
              onToggleOverviewWidget={handleToggleOverviewWidget}
              onExportBackup={handleExportBackup}
              onImportBackup={handleImportBackup}
              onShowError={(title, desc) => pushToast('error', title, desc)}
              cloudConfigured={cloudConfigured}
              cloudEmail={authUser?.email ?? null}
              cloudSyncStatus={syncStatus}
              lastSyncedAt={lastSyncedAt}
              cloudSyncError={syncError}
              onSyncNow={() => void handleManualSync()}
              onOpenSignIn={() => setLocalOnlyBypass(false)}
              onSignOut={() => void handleSignOut()}
              appLockConfig={appLockConfig}
              onAppLockChange={(cfg) => {
                setAppLockConfig(cfg);
                if (!cfg) {
                  setAppLocked(false);
                  pushToast('info', 'App Lock Turned Off');
                } else {
                  pushToast('success', 'App Lock Updated', '4-digit PIN is active on this device.');
                }
              }}
              onLockAppNow={() => setAppLocked(true)}
              autoBackupConfig={autoBackupConfig}
              onAutoBackupConfigChange={setAutoBackupConfig}
              onRunAutoBackupNow={() => executeAutoBackup(true)}
            />
          )}
        </main>
      </div>

      <CommandPalette
        open={commandPaletteOpen}
        onClose={() => setCommandPaletteOpen(false)}
        notes={workspace.notes}
        folders={workspace.folders}
        tasks={workspace.tasks}
        files={workspace.files}
        aiConversations={workspace.aiConversations}
        theme={workspace.settings.theme}
        vaultUnlocked={vaultUnlocked}
        vaultConfigured={encryptedVault !== null}
        onNavigate={setActiveView}
        onOpenFolder={(folderId) => {
          setSelectedFolderId(folderId);
          setActiveView('notes');
        }}
        onOpenNote={(noteId) => {
          setSelectedFolderId('all');
          setHighlightedNoteId(noteId);
          setActiveView('notes');
        }}
        onNewNote={() => {
          setActiveView('notes');
          setAutoOpenNewNote(true);
        }}
        onNewTask={() => {
          setActiveView('tasks');
          setAutoFocusNewTask(true);
        }}
        onNewTransaction={() => {
          setActiveView('finance');
          setAutoOpenNewTransaction(true);
        }}
        onOpenMarketNews={() => {
          setMarketsInitialTab('news');
          setActiveView('markets');
        }}
        onNewAiConversation={() => {
          setActiveView('ai');
          setAutoCreateAiConversation(true);
        }}
        onToggleTheme={() =>
          handleUpdateSettings({
            theme: workspace.settings.theme === 'dark' ? 'light' : 'dark',
          })
        }
        onExportBackup={handleExportBackup}
        onLockVault={() => lockVault(false)}
      />

      <MobileBottomNav
        activeView={activeView}
        onSelectView={setActiveView}
        onQuickTransaction={() => {
          setActiveView('finance');
          setAutoOpenNewTransaction(true);
        }}
        onQuickFuel={() => setActiveView('fuel')}
        onQuickTask={() => {
          setActiveView('tasks');
          setAutoFocusNewTask(true);
        }}
        onQuickNote={() => {
          setActiveView('notes');
          setAutoOpenNewNote(true);
        }}
      />

      <ToastContainer
        toasts={toasts}
        onDismiss={(id) => setToasts((prev) => prev.filter((t) => t.id !== id))}
      />
    </div>
  );
};

export default App;
