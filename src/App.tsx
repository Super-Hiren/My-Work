import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Menu, Search, Download, X, AlertTriangle } from 'lucide-react';
import type {
  AiConversation,
  AppView,
  BackupPayload,
  CalendarEvent,
  EncryptedVaultRecord,
  FileMetadata,
  FinanceBudget,
  FinanceTransaction,
  Note,
  OverviewWidgetSettings,
  Project,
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
import { TasksHabitsView } from './components/TasksHabitsView';
import { VaultView } from './components/VaultView';
import { SettingsView } from './components/SettingsView';
import { CalendarView, type CalendarEventInput } from './components/CalendarView';
import { ProjectsView, type ProjectInput } from './components/ProjectsView';
import { FinanceView, type BudgetInput, type TransactionInput } from './components/FinanceView';
import { FilesView } from './components/FilesView';
import { AnalyticsView } from './components/AnalyticsView';
import { AiView } from './components/AiView';
import {
  createAssistantMessage,
  createConversation,
  createUserMessage,
  deriveConversationTitle,
} from './lib/ai';
import { createLocalDeterministicAiProvider } from './lib/localAi';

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

  // Cross-view deep links
  const [selectedFolderId, setSelectedFolderId] = useState<string | 'all' | 'pinned'>('all');
  const [highlightedNoteId, setHighlightedNoteId] = useState<string | null>(null);
  const [autoOpenNewNote, setAutoOpenNewNote] = useState(false);
  const [autoFocusNewTask, setAutoFocusNewTask] = useState(false);
  const [autoOpenNewEvent, setAutoOpenNewEvent] = useState(false);
  const [autoOpenNewProject, setAutoOpenNewProject] = useState(false);
  const [autoOpenNewTransaction, setAutoOpenNewTransaction] = useState(false);
  const [autoCreateAiConversation, setAutoCreateAiConversation] = useState(false);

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

  // Apply Light/Dark theme + Accent CSS variables
  useEffect(() => {
    applyThemeAndAccent(workspace.settings.theme, workspace.settings.accentColor);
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
    if (noteData.id) {
      setWorkspace((prev) => ({
        ...prev,
        notes: prev.notes.map((n) =>
          n.id === noteData.id
            ? {
                ...n,
                ...noteData,
                id: n.id,
                updatedAt: now,
              }
            : n
        ),
      }));
      pushToast('success', 'Memory Updated');
    } else {
      const created: Note = {
        ...noteData,
        id: createId('note'),
        createdAt: now,
        updatedAt: now,
      };
      setWorkspace((prev) => ({ ...prev, notes: [created, ...prev.notes] }));
      pushToast('success', 'Memory Saved');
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

  // Tasks & Habits handlers
  const handleAddTask = (title: string, priority: TaskPriority, dueDate: string | null) => {
    const now = new Date().toISOString();
    setWorkspace((prev) => ({
      ...prev,
      tasks: [
        {
          id: createId('task'),
          title,
          priority,
          dueDate,
          done: false,
          createdAt: now,
          completedAt: null,
        },
        ...prev.tasks,
      ],
    }));
  };

  const handleToggleTask = (taskId: string) => {
    setWorkspace((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) =>
        t.id === taskId
          ? { ...t, done: !t.done, completedAt: !t.done ? new Date().toISOString() : null }
          : t
      ),
    }));
  };

  const handleDeleteTask = (taskId: string) => {
    setWorkspace((prev) => ({ ...prev, tasks: prev.tasks.filter((t) => t.id !== taskId) }));
  };

  const handleClearCompletedTasks = () => {
    setWorkspace((prev) => ({ ...prev, tasks: prev.tasks.filter((t) => !t.done) }));
    pushToast('info', 'Completed Tasks Cleared');
  };

  // Calendar event handlers
  const handleSaveEvent = (eventData: CalendarEventInput) => {
    const now = new Date().toISOString();
    if (eventData.id) {
      setWorkspace((prev) => ({
        ...prev,
        events: prev.events.map((ev) =>
          ev.id === eventData.id
            ? {
                ...ev,
                ...eventData,
                id: ev.id,
                updatedAt: now,
              }
            : ev
        ),
      }));
      pushToast('success', 'Event Updated');
    } else {
      const created: CalendarEvent = {
        ...eventData,
        id: createId('ev'),
        createdAt: now,
        updatedAt: now,
      };
      setWorkspace((prev) => ({ ...prev, events: [...prev.events, created] }));
      pushToast('success', 'Event Created', `${created.title} (${created.date})`);
    }
  };

  const handleDeleteEvent = (eventId: string) => {
    setWorkspace((prev) => ({
      ...prev,
      events: prev.events.filter((ev) => ev.id !== eventId),
    }));
    pushToast('info', 'Event Deleted');
  };

  // Projects handlers
  const handleSaveProject = (projectData: ProjectInput) => {
    const now = new Date().toISOString();
    if (projectData.id) {
      setWorkspace((prev) => ({
        ...prev,
        projects: prev.projects.map((p) =>
          p.id === projectData.id
            ? {
                ...p,
                ...projectData,
                id: p.id,
                updatedAt: now,
              }
            : p
        ),
      }));
      pushToast('success', 'Project Updated');
    } else {
      const created: Project = {
        ...projectData,
        id: createId('proj'),
        createdAt: now,
        updatedAt: now,
      };
      setWorkspace((prev) => ({ ...prev, projects: [created, ...prev.projects] }));
      pushToast('success', 'Project Created', `${created.emoji} ${created.name}`);
    }
  };

  const handleDeleteProject = (projectId: string) => {
    setWorkspace((prev) => ({
      ...prev,
      projects: prev.projects.filter((p) => p.id !== projectId),
      notes: prev.notes.map((n) => (n.projectId === projectId ? { ...n, projectId: null } : n)),
      tasks: prev.tasks.map((t) => (t.projectId === projectId ? { ...t, projectId: null } : t)),
      events: prev.events.map((e) => (e.projectId === projectId ? { ...e, projectId: null } : e)),
      files: prev.files.map((f) => (f.projectId === projectId ? { ...f, projectId: null } : f)),
    }));
    pushToast('info', 'Project Deleted', 'Linked items remain intact.');
  };

  const handleToggleProjectMilestone = (projectId: string, milestoneId: string) => {
    const now = new Date().toISOString();
    setWorkspace((prev) => ({
      ...prev,
      projects: prev.projects.map((p) =>
        p.id === projectId
          ? {
              ...p,
              milestones: p.milestones.map((m) =>
                m.id === milestoneId ? { ...m, done: !m.done } : m
              ),
              updatedAt: now,
            }
          : p
      ),
    }));
  };

  const handleUpdateProjectLinks = (
    projectId: string,
    linkedNoteIds: string[],
    linkedTaskIds: string[]
  ) => {
    const noteSet = new Set(linkedNoteIds);
    const taskSet = new Set(linkedTaskIds);
    setWorkspace((prev) => ({
      ...prev,
      notes: prev.notes.map((n) => {
        if (noteSet.has(n.id)) return { ...n, projectId };
        if (n.projectId === projectId) return { ...n, projectId: null };
        return n;
      }),
      tasks: prev.tasks.map((t) => {
        if (taskSet.has(t.id)) return { ...t, projectId };
        if (t.projectId === projectId) return { ...t, projectId: null };
        return t;
      }),
    }));
    pushToast('success', 'Project Links Updated');
  };

  // Finance handlers
  const handleSaveTransaction = (txData: TransactionInput) => {
    const now = new Date().toISOString();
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
                category: txData.category,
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
        amount: txData.amount,
        category: txData.category,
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
      pushToast('success', 'Transaction Added', txData.title);
    }
  };

  const handleDeleteTransaction = (txId: string) => {
    setWorkspace((prev) => ({
      ...prev,
      transactions: prev.transactions.filter((tx) => tx.id !== txId),
    }));
    pushToast('info', 'Transaction Deleted');
  };

  const handleSaveBudget = (budgetData: BudgetInput) => {
    const now = new Date().toISOString();
    if (budgetData.id) {
      setWorkspace((prev) => ({
        ...prev,
        budgets: prev.budgets.map((b) =>
          b.id === budgetData.id
            ? {
                ...b,
                category: budgetData.category,
                monthlyLimit: budgetData.monthlyLimit,
                month: budgetData.month,
              }
            : b
        ),
      }));
      pushToast('success', 'Budget Updated');
    } else {
      // Replace existing budget for same category & month if present, else add
      setWorkspace((prev) => {
        const existing = prev.budgets.find(
          (b) => b.category === budgetData.category && b.month === budgetData.month
        );
        if (existing) {
          return {
            ...prev,
            budgets: prev.budgets.map((b) =>
              b.id === existing.id ? { ...b, monthlyLimit: budgetData.monthlyLimit } : b
            ),
          };
        }
        const created: FinanceBudget = {
          id: createId('bd'),
          category: budgetData.category,
          monthlyLimit: budgetData.monthlyLimit,
          month: budgetData.month,
          createdAt: now,
        };
        return { ...prev, budgets: [...prev.budgets, created] };
      });
      pushToast('success', 'Budget Saved', budgetData.category);
    }
  };

  const handleDeleteBudget = (budgetId: string) => {
    setWorkspace((prev) => ({
      ...prev,
      budgets: prev.budgets.filter((b) => b.id !== budgetId),
    }));
    pushToast('info', 'Budget Deleted');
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

    // Retrieve deterministic local answer strictly from non-vault workspace data
    const reply = await localAiProvider.answer(content, {
      folders: workspace.folders,
      notes: workspace.notes,
      tasks: workspace.tasks,
      projects: workspace.projects,
      events: workspace.events,
      transactions: workspace.transactions,
      budgets: workspace.budgets,
      currency: workspace.settings.currency ?? '$',
    });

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

  const handleAddHabit = (name: string, emoji: string) => {
    setWorkspace((prev) => ({
      ...prev,
      habits: [
        ...prev.habits,
        {
          id: createId('habit'),
          name,
          emoji,
          completedDates: [],
          createdAt: new Date().toISOString(),
        },
      ],
    }));
    pushToast('success', 'Habit Created', `${emoji} ${name}`);
  };

  const handleToggleHabitDate = (habitId: string, dateKey: string) => {
    setWorkspace((prev) => ({
      ...prev,
      habits: prev.habits.map((h) => {
        if (h.id !== habitId) return h;
        const exists = h.completedDates.includes(dateKey);
        return {
          ...h,
          completedDates: exists
            ? h.completedDates.filter((d) => d !== dateKey)
            : [...h.completedDates, dateKey].sort(),
        };
      }),
    }));
  };

  const handleDeleteHabit = (habitId: string) => {
    setWorkspace((prev) => ({ ...prev, habits: prev.habits.filter((h) => h.id !== habitId) }));
    pushToast('info', 'Habit Removed');
  };

  const handleFocusSessionCompleted = useCallback(() => {
    const today = getTodayKey();
    setWorkspace((prev) => {
      const nextCount =
        prev.focusStats.date === today ? prev.focusStats.completedCount + 1 : 1;
      const existingLog = prev.activityHistory[today];
      return {
        ...prev,
        focusStats: { date: today, completedCount: nextCount },
        activityHistory: {
          ...prev.activityHistory,
          [today]: {
            date: today,
            focusSessions: Math.max(existingLog?.focusSessions ?? 0, nextCount),
            focusMinutes: Math.max(existingLog?.focusMinutes ?? 0, nextCount * 25),
            tasksCompleted: existingLog?.tasksCompleted ?? 0,
            habitsCompleted: existingLog?.habitsCompleted ?? 0,
          },
        },
      };
    });
    pushToast('success', 'Focus Session Complete!', 'Great work — take a short break.');
  }, [pushToast]);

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
    downloadBackupJson(payload);
    pushToast('success', 'Backup Exported', 'Saved locally with encrypted vault.');
  };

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
  const activeProjectsCount = workspace.projects.filter((p) => p.status === 'active').length;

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
        eventsCount={workspace.events.length}
        projectsCount={activeProjectsCount}
        transactionsCount={workspace.transactions.length}
        filesCount={workspace.files.length}
        aiConversationsCount={workspace.aiConversations.length}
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
          <button
            type="button"
            onClick={() => setCommandPaletteOpen(true)}
            className="p-2 -mr-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            aria-label="Search workspace"
          >
            <Search className="w-5 h-5" />
          </button>
        </header>

        {/* Main Content */}
        <main className="flex-1 px-4 sm:px-6 lg:px-10 py-6 sm:py-8 max-w-6xl w-full mx-auto space-y-6">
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
              habits={workspace.habits}
              events={workspace.events}
              projects={workspace.projects}
              transactions={workspace.transactions}
              files={workspace.files}
              focusStats={workspace.focusStats}
              vaultConfigured={encryptedVault !== null}
              vaultUnlocked={vaultUnlocked}
              onQuickDump={handleQuickDump}
              onToggleTask={handleToggleTask}
              onToggleHabitToday={(habitId) => handleToggleHabitDate(habitId, getTodayKey())}
              onNavigate={setActiveView}
              onOpenNote={(noteId) => {
                setSelectedFolderId('all');
                setHighlightedNoteId(noteId);
                setActiveView('notes');
              }}
              onQuickCreateEvent={() => {
                setActiveView('calendar');
                setAutoOpenNewEvent(true);
              }}
              onQuickCreateTask={() => {
                setActiveView('tasks');
                setAutoFocusNewTask(true);
              }}
              onQuickCreateProject={() => {
                setActiveView('projects');
                setAutoOpenNewProject(true);
              }}
              onQuickCreateTransaction={() => {
                setActiveView('finance');
                setAutoOpenNewTransaction(true);
              }}
            />
          )}

          {activeView === 'calendar' && (
            <CalendarView
              events={workspace.events}
              autoOpenNewEvent={autoOpenNewEvent}
              onConsumeAutoOpenNewEvent={() => setAutoOpenNewEvent(false)}
              onSaveEvent={handleSaveEvent}
              onDeleteEvent={handleDeleteEvent}
            />
          )}

          {activeView === 'projects' && (
            <ProjectsView
              projects={workspace.projects}
              notes={workspace.notes}
              tasks={workspace.tasks}
              autoOpenNewProject={autoOpenNewProject}
              onConsumeAutoOpenNewProject={() => setAutoOpenNewProject(false)}
              onSaveProject={handleSaveProject}
              onDeleteProject={handleDeleteProject}
              onToggleMilestone={handleToggleProjectMilestone}
              onUpdateProjectLinks={handleUpdateProjectLinks}
              onOpenNote={(noteId) => {
                setSelectedFolderId('all');
                setHighlightedNoteId(noteId);
                setActiveView('notes');
              }}
              onToggleTask={handleToggleTask}
            />
          )}

          {activeView === 'finance' && (
            <FinanceView
              transactions={workspace.transactions}
              budgets={workspace.budgets}
              currency={workspace.settings.currency ?? '$'}
              autoOpenNewTransaction={autoOpenNewTransaction}
              onConsumeAutoOpenNewTransaction={() => setAutoOpenNewTransaction(false)}
              onSaveTransaction={handleSaveTransaction}
              onDeleteTransaction={handleDeleteTransaction}
              onSaveBudget={handleSaveBudget}
              onDeleteBudget={handleDeleteBudget}
              onChangeCurrency={(currency) => handleUpdateSettings({ currency })}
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

          {activeView === 'analytics' && (
            <AnalyticsView
              tasks={workspace.tasks}
              habits={workspace.habits}
              notes={workspace.notes}
              folders={workspace.folders}
              projects={workspace.projects}
              transactions={workspace.transactions}
              focusStats={workspace.focusStats}
              activityHistory={workspace.activityHistory}
              currency={workspace.settings.currency ?? '$'}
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
              providerLabel={localAiProvider.label}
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
              habits={workspace.habits}
              focusStats={workspace.focusStats}
              timerMuted={workspace.settings.timerMuted}
              autoFocusNewTask={autoFocusNewTask}
              onConsumeAutoFocusNewTask={() => setAutoFocusNewTask(false)}
              onAddTask={handleAddTask}
              onToggleTask={handleToggleTask}
              onDeleteTask={handleDeleteTask}
              onClearCompletedTasks={handleClearCompletedTasks}
              onAddHabit={handleAddHabit}
              onToggleHabitDate={handleToggleHabitDate}
              onDeleteHabit={handleDeleteHabit}
              onToggleTimerMute={() =>
                handleUpdateSettings({ timerMuted: !workspace.settings.timerMuted })
              }
              onFocusSessionCompleted={handleFocusSessionCompleted}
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
        events={workspace.events}
        projects={workspace.projects}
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
        onNewEvent={() => {
          setActiveView('calendar');
          setAutoOpenNewEvent(true);
        }}
        onNewProject={() => {
          setActiveView('projects');
          setAutoOpenNewProject(true);
        }}
        onNewTransaction={() => {
          setActiveView('finance');
          setAutoOpenNewTransaction(true);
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

      <ToastContainer
        toasts={toasts}
        onDismiss={(id) => setToasts((prev) => prev.filter((t) => t.id !== id))}
      />
    </div>
  );
};

export default App;
