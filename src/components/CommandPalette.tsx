import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Search,
  Home,
  BookOpen,
  Calendar as CalendarIcon,
  CheckSquare,
  FolderKanban,
  FolderOpen,
  BarChart3,
  Sparkles,
  Wallet,
  Shield,
  Settings,
  Plus,
  Download,
  Sun,
  Moon,
  Lock,
  Folder as FolderIcon,
  FileText,
  ArrowRight,
} from 'lucide-react';
import type {
  AiConversation,
  AppView,
  CalendarEvent,
  FileMetadata,
  Folder,
  Note,
  Project,
  Task,
  ThemeMode,
} from '../types/workspace';

interface CommandItem {
  id: string;
  group:
    | 'Navigation'
    | 'Quick Actions'
    | 'Folders'
    | 'Notes'
    | 'Tasks'
    | 'Calendar'
    | 'Projects'
    | 'Files'
    | 'AI';
  label: string;
  subtitle?: string;
  icon: React.ReactNode;
  onSelect: () => void;
}

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  notes: Note[];
  folders: Folder[];
  tasks: Task[];
  events?: CalendarEvent[];
  projects?: Project[];
  files?: FileMetadata[];
  aiConversations?: AiConversation[];
  theme: ThemeMode;
  vaultUnlocked: boolean;
  vaultConfigured: boolean;
  onNavigate: (view: AppView) => void;
  onOpenFolder: (folderId: string) => void;
  onOpenNote: (noteId: string) => void;
  onNewNote: () => void;
  onNewTask: () => void;
  onNewEvent?: () => void;
  onNewProject?: () => void;
  onNewTransaction?: () => void;
  onNewAiConversation?: () => void;
  onToggleTheme: () => void;
  onExportBackup: () => void;
  onLockVault: () => void;
}

export const CommandPalette: React.FC<CommandPaletteProps> = ({
  open,
  onClose,
  notes,
  folders,
  tasks,
  events = [],
  projects = [],
  files = [],
  aiConversations = [],
  theme,
  vaultUnlocked,
  vaultConfigured,
  onNavigate,
  onOpenFolder,
  onOpenNote,
  onNewNote,
  onNewTask,
  onNewEvent,
  onNewProject,
  onNewTransaction,
  onNewAiConversation,
  onToggleTheme,
  onExportBackup,
  onLockVault,
}) => {
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setQuery('');
      setActiveIndex(0);
      window.setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [open]);

  const items = useMemo<CommandItem[]>(() => {
    const folderMap = new Map(folders.map((f) => [f.id, f]));
    const list: CommandItem[] = [
      {
        id: 'nav-overview',
        group: 'Navigation',
        label: 'Go to Overview',
        subtitle: 'Home dashboard & daily summary',
        icon: <Home className="w-4 h-4" />,
        onSelect: () => onNavigate('overview'),
      },
      {
        id: 'nav-calendar',
        group: 'Navigation',
        label: 'Go to Calendar',
        subtitle: 'Month, Week, and Agenda schedule',
        icon: <CalendarIcon className="w-4 h-4" />,
        onSelect: () => onNavigate('calendar'),
      },
      {
        id: 'nav-projects',
        group: 'Navigation',
        label: 'Go to Projects',
        subtitle: 'Active, paused, and completed projects',
        icon: <FolderKanban className="w-4 h-4" />,
        onSelect: () => onNavigate('projects'),
      },
      {
        id: 'nav-finance',
        group: 'Navigation',
        label: 'Go to Finance Tracker',
        subtitle: 'Income, expenses, budgets, and CSV export',
        icon: <Wallet className="w-4 h-4" />,
        onSelect: () => onNavigate('finance'),
      },
      {
        id: 'nav-files',
        group: 'Navigation',
        label: 'Go to Files Manager',
        subtitle: 'Local IndexedDB file locker & preview',
        icon: <FolderOpen className="w-4 h-4" />,
        onSelect: () => onNavigate('files'),
      },
      {
        id: 'nav-analytics',
        group: 'Navigation',
        label: 'Go to Analytics Dashboard',
        subtitle: 'Tasks, habits, focus heatmap, and cashflow insights',
        icon: <BarChart3 className="w-4 h-4" />,
        onSelect: () => onNavigate('analytics'),
      },
      {
        id: 'nav-ai',
        group: 'Navigation',
        label: 'Go to AI Assistant',
        subtitle: 'Local conversation threads & prompt workspace',
        icon: <Sparkles className="w-4 h-4" />,
        onSelect: () => onNavigate('ai'),
      },
      {
        id: 'nav-notes',
        group: 'Navigation',
        label: 'Go to Work & Memory Hub',
        subtitle: 'Notes, folders, and checklists',
        icon: <BookOpen className="w-4 h-4" />,
        onSelect: () => onNavigate('notes'),
      },
      {
        id: 'nav-tasks',
        group: 'Navigation',
        label: 'Go to Tasks, Habits & Focus',
        subtitle: 'To-dos, 7-day habits, and Pomodoro',
        icon: <CheckSquare className="w-4 h-4" />,
        onSelect: () => onNavigate('tasks'),
      },
      {
        id: 'nav-vault',
        group: 'Navigation',
        label: 'Go to Private Vault',
        subtitle: vaultConfigured ? (vaultUnlocked ? 'Unlocked' : 'Locked (AES-256)') : 'Setup Master Password',
        icon: <Shield className="w-4 h-4" />,
        onSelect: () => onNavigate('vault'),
      },
      {
        id: 'nav-settings',
        group: 'Navigation',
        label: 'Go to Customize & Backup',
        subtitle: 'Theme, widgets, and JSON export/restore',
        icon: <Settings className="w-4 h-4" />,
        onSelect: () => onNavigate('settings'),
      },
      {
        id: 'act-new-note',
        group: 'Quick Actions',
        label: 'Create New Note',
        subtitle: 'Open note editor in Work & Memory Hub',
        icon: <Plus className="w-4 h-4" />,
        onSelect: onNewNote,
      },
      {
        id: 'act-new-task',
        group: 'Quick Actions',
        label: 'Create New Task',
        subtitle: 'Jump to Tasks & Focus',
        icon: <Plus className="w-4 h-4" />,
        onSelect: onNewTask,
      },
      ...(onNewEvent
        ? [
            {
              id: 'act-new-event',
              group: 'Quick Actions' as const,
              label: 'Create Calendar Event',
              subtitle: 'Schedule a meeting, deadline, or reminder',
              icon: <CalendarIcon className="w-4 h-4" />,
              onSelect: onNewEvent,
            },
          ]
        : []),
      ...(onNewProject
        ? [
            {
              id: 'act-new-project',
              group: 'Quick Actions' as const,
              label: 'Create New Project',
              subtitle: 'Start a project with milestones',
              icon: <FolderKanban className="w-4 h-4" />,
              onSelect: onNewProject,
            },
          ]
        : []),
      ...(onNewTransaction
        ? [
            {
              id: 'act-new-transaction',
              group: 'Quick Actions' as const,
              label: 'Log Income / Expense',
              subtitle: 'Add a transaction in Finance Tracker',
              icon: <Wallet className="w-4 h-4" />,
              onSelect: onNewTransaction,
            },
          ]
        : []),
      ...(onNewAiConversation
        ? [
            {
              id: 'act-new-ai',
              group: 'Quick Actions' as const,
              label: 'New AI Conversation',
              subtitle: 'Open a new prompt thread in AI Assistant',
              icon: <Sparkles className="w-4 h-4" />,
              onSelect: onNewAiConversation,
            },
          ]
        : []),
      {
        id: 'act-theme',
        group: 'Quick Actions',
        label: theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode',
        subtitle: 'Toggle workspace appearance',
        icon: theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />,
        onSelect: onToggleTheme,
      },
      {
        id: 'act-backup',
        group: 'Quick Actions',
        label: 'Export Backup (.json)',
        subtitle: 'Download local workspace + encrypted vault',
        icon: <Download className="w-4 h-4" />,
        onSelect: onExportBackup,
      },
    ];

    if (vaultUnlocked) {
      list.push({
        id: 'act-lock-vault',
        group: 'Quick Actions',
        label: 'Lock Private Vault Now',
        subtitle: 'Clear decrypted keys from memory',
        icon: <Lock className="w-4 h-4" />,
        onSelect: onLockVault,
      });
    }

    folders.forEach((folder) => {
      list.push({
        id: `folder-${folder.id}`,
        group: 'Folders',
        label: `${folder.emoji} ${folder.name}`,
        subtitle: 'Open folder in Work & Memory Hub',
        icon: <FolderIcon className="w-4 h-4" />,
        onSelect: () => onOpenFolder(folder.id),
      });
    });

    notes.forEach((note) => {
      const folder = folderMap.get(note.folderId);
      list.push({
        id: `note-${note.id}`,
        group: 'Notes',
        label: note.title || 'Untitled Note',
        subtitle: `${folder ? `${folder.emoji} ${folder.name}` : 'Memory'}${note.tags.length ? ` • #${note.tags.join(' #')}` : ''}`,
        icon: <FileText className="w-4 h-4" />,
        onSelect: () => onOpenNote(note.id),
      });
    });

    tasks.forEach((task) => {
      list.push({
        id: `task-${task.id}`,
        group: 'Tasks',
        label: task.title,
        subtitle: `${task.done ? 'Completed' : 'Active'} • ${task.priority.toUpperCase()} priority`,
        icon: <CheckSquare className="w-4 h-4" />,
        onSelect: () => onNavigate('tasks'),
      });
    });

    events.forEach((ev) => {
      list.push({
        id: `event-${ev.id}`,
        group: 'Calendar',
        label: ev.title,
        subtitle: `${ev.date}${!ev.allDay && ev.startTime ? ` • ${ev.startTime}` : ' • All day'} • ${ev.category}`,
        icon: <CalendarIcon className="w-4 h-4" />,
        onSelect: () => onNavigate('calendar'),
      });
    });

    projects.forEach((proj) => {
      list.push({
        id: `project-${proj.id}`,
        group: 'Projects',
        label: `${proj.emoji} ${proj.name}`,
        subtitle: `${proj.status} • ${proj.milestones.length} milestones`,
        icon: <FolderKanban className="w-4 h-4" />,
        onSelect: () => onNavigate('projects'),
      });
    });

    files.forEach((file) => {
      list.push({
        id: `file-${file.id}`,
        group: 'Files',
        label: file.name,
        subtitle: `${file.mimeType} • ${Math.max(1, Math.round(file.size / 1024))} KB`,
        icon: <FolderOpen className="w-4 h-4" />,
        onSelect: () => onNavigate('files'),
      });
    });

    aiConversations.forEach((conv) => {
      list.push({
        id: `ai-${conv.id}`,
        group: 'AI',
        label: conv.title,
        subtitle: `${conv.messages.length} messages`,
        icon: <Sparkles className="w-4 h-4" />,
        onSelect: () => onNavigate('ai'),
      });
    });

    return list;
  }, [
    folders,
    notes,
    tasks,
    events,
    projects,
    files,
    aiConversations,
    theme,
    vaultConfigured,
    vaultUnlocked,
    onNavigate,
    onOpenFolder,
    onOpenNote,
    onNewNote,
    onNewTask,
    onNewEvent,
    onNewProject,
    onNewTransaction,
    onNewAiConversation,
    onToggleTheme,
    onExportBackup,
    onLockVault,
  ]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items.slice(0, 14);
    return items
      .filter(
        (item) =>
          item.label.toLowerCase().includes(q) ||
          (item.subtitle && item.subtitle.toLowerCase().includes(q)) ||
          item.group.toLowerCase().includes(q)
      )
      .slice(0, 20);
  }, [items, query]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  if (!open) return null;

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((prev) => (filtered.length ? (prev + 1) % filtered.length : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) => (filtered.length ? (prev - 1 + filtered.length) % filtered.length : 0));
    } else if (e.key === 'Enter' && filtered[activeIndex]) {
      e.preventDefault();
      filtered[activeIndex].onSelect();
      onClose();
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-[12vh] px-4 bg-slate-950/50 backdrop-blur-[2px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-label="Quick Command Palette"
    >
      <div
        className="w-full max-w-xl rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl shadow-slate-900/25 dark:shadow-black/70 overflow-hidden"
        onKeyDown={handleKeyDown}
      >
        <div className="flex items-center gap-3 px-4 py-3.5 border-b border-slate-100 dark:border-slate-800">
          <Search className="w-4 h-4 text-slate-400 shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search notes, tasks, folders, or run an action..."
            className="w-full bg-transparent text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none"
          />
          <kbd className="hidden sm:inline-flex items-center px-1.5 py-0.5 text-[11px] font-medium text-slate-400 border border-slate-200 dark:border-slate-700 rounded">
            ESC
          </kbd>
        </div>

        <div className="max-h-96 overflow-y-auto p-2">
          {filtered.length === 0 ? (
            <div className="py-10 text-center text-sm text-slate-500 dark:text-slate-400">
              No matching notes, tasks, or commands.
            </div>
          ) : (
            filtered.map((item, idx) => {
              const active = idx === activeIndex;
              return (
                <button
                  key={item.id}
                  type="button"
                  onMouseEnter={() => setActiveIndex(idx)}
                  onClick={() => {
                    item.onSelect();
                    onClose();
                  }}
                  className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl text-left transition-colors ${
                    active
                      ? 'accent-soft-bg accent-text'
                      : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/70'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className={active ? 'accent-text' : 'text-slate-400'}>{item.icon}</span>
                    <div className="min-w-0">
                      <div className="text-sm font-medium truncate">{item.label}</div>
                      {item.subtitle && (
                        <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                          {item.subtitle}
                        </div>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-[11px] font-medium px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400">
                      {item.group}
                    </span>
                    {active && <ArrowRight className="w-3.5 h-3.5 opacity-70" />}
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
