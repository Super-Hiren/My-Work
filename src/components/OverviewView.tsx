import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  CalendarClock,
  CheckSquare,
  FileText,
  FolderOpen,
  Pin,
  Plus,
  Shield,
  SlidersHorizontal,
  Sparkles,
  Wallet,
  Zap,
} from 'lucide-react';
import type {
  AppView,
  FileMetadata,
  FinanceTransaction,
  Folder,
  Note,
  Task,
  WorkspaceSettings,
} from '../types/workspace';
import { isDateWithinNextDays } from '../lib/storage';
import { formatTaskDueWithTime } from '../lib/reminders';
import { calculateWalletBalances, formatCurrency } from '../lib/finance';
import { filterAndSortFiles, formatFileSize, getFileCategory } from '../lib/files';

interface OverviewViewProps {
  settings: WorkspaceSettings;
  folders: Folder[];
  notes: Note[];
  tasks: Task[];
  transactions?: FinanceTransaction[];
  files?: FileMetadata[];
  vaultConfigured: boolean;
  vaultUnlocked: boolean;
  onQuickDump: (text: string, folderId: string) => void;
  onToggleTask: (taskId: string) => void;
  onNavigate: (view: AppView) => void;
  onOpenNote: (noteId: string) => void;
  onQuickCreateTask?: () => void;
  onQuickCreateTransaction?: () => void;
}

function getTimeGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

export const OverviewView: React.FC<OverviewViewProps> = ({
  settings,
  folders,
  notes,
  tasks,
  transactions = [],
  files = [],
  vaultConfigured,
  vaultUnlocked,
  onQuickDump,
  onToggleTask,
  onNavigate,
  onOpenNote,
  onQuickCreateTask,
  onQuickCreateTransaction,
}) => {
  const [dumpText, setDumpText] = useState('');
  const [dumpFolderId, setDumpFolderId] = useState<string>(folders[0]?.id ?? '');

  const currency = settings.currency ?? '$';
  const folderMap = useMemo(() => new Map(folders.map((f) => [f.id, f])), [folders]);

  const activeTasks = useMemo(() => tasks.filter((t) => !t.done), [tasks]);
  const completedTasksCount = tasks.length - activeTasks.length;
  const taskProgressPercent =
    tasks.length > 0 ? Math.round((completedTasksCount / tasks.length) * 100) : 0;

  const pinnedNotes = useMemo(() => notes.filter((n) => n.pinned), [notes]);
  const displayNotes = useMemo(() => {
    if (pinnedNotes.length > 0) return pinnedNotes.slice(0, 4);
    return [...notes].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, 4);
  }, [pinnedNotes, notes]);

  const recentFiles = useMemo(
    () =>
      filterAndSortFiles(files, {
        folderId: 'all',
        typeFilter: 'all',
        search: '',
        sortBy: 'newest',
      }).slice(0, 4),
    [files]
  );

  const walletSummary = useMemo(
    () => calculateWalletBalances(transactions, settings.financeOpeningBalances),
    [transactions, settings.financeOpeningBalances]
  );
  const hasAnyFinanceData =
    transactions.length > 0 ||
    walletSummary.openingOnline !== 0 ||
    walletSummary.openingCash !== 0;

  const upcomingItems = useMemo(() => {
    const items: {
      id: string;
      kind: 'task' | 'note';
      title: string;
      dueDate: string;
      badge: { text: string; isUrgent: boolean };
    }[] = [];

    tasks.forEach((t) => {
      if (!t.done && t.dueDate && isDateWithinNextDays(t.dueDate, 7)) {
        items.push({
          id: t.id,
          kind: 'task',
          title: t.title,
          dueDate: `${t.dueDate}T${t.dueTime ?? '09:00'}`,
          badge: formatTaskDueWithTime(t.dueDate, t.dueTime),
        });
      }
    });

    notes.forEach((n) => {
      if (n.dueDate && isDateWithinNextDays(n.dueDate, 7)) {
        items.push({
          id: n.id,
          kind: 'note',
          title: n.title,
          dueDate: `${n.dueDate}T${n.dueTime ?? '09:00'}`,
          badge: formatTaskDueWithTime(n.dueDate, n.dueTime),
        });
      }
    });

    return items.sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  }, [tasks, notes]);

  const priorityTasks = useMemo(() => {
    const order = { high: 0, medium: 1, low: 2 };
    return [...activeTasks]
      .sort((a, b) => {
        if (order[a.priority] !== order[b.priority]) return order[a.priority] - order[b.priority];
        if (a.dueDate && b.dueDate) return a.dueDate.localeCompare(b.dueDate);
        if (a.dueDate) return -1;
        if (b.dueDate) return 1;
        return 0;
      })
      .slice(0, 6);
  }, [activeTasks]);

  const widgets = settings.overviewWidgets;
  const showFinanceSnapshot = widgets.financeSnapshot ?? true;
  const showRecentFiles = widgets.recentFiles ?? true;

  const anyWidgetEnabled =
    widgets.greetingAndDump ||
    widgets.upcomingReminders ||
    widgets.summaryStats ||
    widgets.pinnedNotes ||
    widgets.priorityTasks ||
    showFinanceSnapshot ||
    showRecentFiles;

  const effectiveDumpFolderId = useMemo(
    () =>
      folders.some((f) => f.id === dumpFolderId) ? dumpFolderId : folders[0]?.id ?? '',
    [folders, dumpFolderId]
  );

  const handleDumpSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = dumpText.trim();
    if (!trimmed || !effectiveDumpFolderId) return;
    onQuickDump(trimmed, effectiveDumpFolderId);
    setDumpText('');
  };

  const todayDisplay = new Date().toLocaleDateString(undefined, {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
  });

  return (
    <div className="space-y-6">
      {!anyWidgetEnabled && (
        <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-10 text-center">
          <SlidersHorizontal className="w-8 h-8 mx-auto text-slate-400 mb-3" />
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            All Overview widgets are hidden
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1 mb-4">
            Enable the dashboard widgets you want in Customize &amp; Backup.
          </p>
          <button
            type="button"
            onClick={() => onNavigate('settings')}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl accent-bg text-white text-sm font-medium transition-colors"
          >
            Customize Overview
          </button>
        </div>
      )}

      {/* 1. Greeting, Quick Brain Dump & Quick Actions */}
      {widgets.greetingAndDump && (
        <section className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div>
              <p className="text-xs font-medium uppercase tracking-wider text-slate-400 dark:text-slate-500">
                {todayDisplay}
              </p>
              <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 dark:text-slate-50 mt-0.5">
                {getTimeGreeting()}, {settings.userName || 'Friend'}
              </h1>
            </div>
            <div className="inline-flex items-center gap-1.5 self-start sm:self-auto px-3 py-1 rounded-full text-xs font-medium accent-soft-bg accent-text">
              <Sparkles className="w-3.5 h-3.5" />
              <span>Private &amp; Offline Ready</span>
            </div>
          </div>

          <form onSubmit={handleDumpSubmit} className="flex flex-col sm:flex-row gap-2.5">
            <div className="relative flex-1">
              <Zap className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={dumpText}
                onChange={(e) => setDumpText(e.target.value)}
                placeholder="Quick Brain Dump — capture a thought, link, or reminder instantly..."
                className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/60 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 accent-ring transition-all"
              />
            </div>
            <div className="flex gap-2">
              <select
                value={effectiveDumpFolderId}
                onChange={(e) => setDumpFolderId(e.target.value)}
                aria-label="Destination folder"
                className="px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/60 text-sm text-slate-700 dark:text-slate-200 accent-ring"
              >
                {folders.map((folder) => (
                  <option key={folder.id} value={folder.id}>
                    {folder.emoji} {folder.name}
                  </option>
                ))}
              </select>
              <button
                type="submit"
                disabled={!dumpText.trim()}
                className="px-4 py-2.5 rounded-xl accent-bg text-white text-sm font-medium disabled:opacity-45 disabled:cursor-not-allowed transition-opacity shrink-0"
              >
                Save Note
              </button>
            </div>
          </form>

          {/* Quick Actions Strip */}
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mr-1">
              Quick Actions:
            </span>
            <button
              type="button"
              onClick={() => (onQuickCreateTask ? onQuickCreateTask() : onNavigate('tasks'))}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 hover:border-slate-300 dark:hover:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors"
            >
              <Plus className="w-3.5 h-3.5 accent-text" />
              <span>New Task</span>
            </button>
            <button
              type="button"
              onClick={() =>
                onQuickCreateTransaction ? onQuickCreateTransaction() : onNavigate('finance')
              }
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 hover:border-slate-300 dark:hover:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors"
            >
              <Plus className="w-3.5 h-3.5 accent-text" />
              <span>Log Transaction</span>
            </button>
          </div>
        </section>
      )}

      {/* 2. Upcoming 7-Day Due Dates & Reminders Strip */}
      {widgets.upcomingReminders && (
        <section className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 px-5 py-4 shadow-xs">
          <div className="flex items-center justify-between gap-2 mb-3">
            <div className="flex items-center gap-2">
              <CalendarClock className="w-4 h-4 accent-text" />
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Upcoming Reminders (Next 7 Days)
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('tasks')}
              className="text-xs text-slate-500 dark:text-slate-400 hover:accent-text"
            >
              {upcomingItems.length} {upcomingItems.length === 1 ? 'item' : 'items'}
            </button>
          </div>

          {upcomingItems.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Clear horizon — no tasks or notes due in the next 7 days.
            </p>
          ) : (
            <div className="flex gap-2.5 overflow-x-auto pb-1">
              {upcomingItems.map((item) => (
                <button
                  key={`${item.kind}-${item.id}`}
                  type="button"
                  onClick={() => (item.kind === 'note' ? onOpenNote(item.id) : onNavigate('tasks'))}
                  className="shrink-0 flex items-center gap-2.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 hover:border-slate-300 dark:hover:border-slate-700 text-left transition-colors"
                >
                  <span
                    className={`text-[11px] font-semibold px-2 py-0.5 rounded-md ${
                      item.badge.isUrgent
                        ? 'bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300'
                        : 'bg-slate-200/70 text-slate-600 dark:bg-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {item.badge.text}
                  </span>
                  <span className="text-xs font-medium text-slate-800 dark:text-slate-200 max-w-[200px] truncate">
                    {item.title}
                  </span>
                  <span className="text-[10px] uppercase tracking-wider text-slate-400">
                    {item.kind}
                  </span>
                </button>
              ))}
            </div>
          )}
        </section>
      )}

      {/* 3. Summary Stat Cards */}
      {widgets.summaryStats && (
        <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <button
            type="button"
            onClick={() => onNavigate('notes')}
            className="text-left rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 hover:border-slate-300 dark:hover:border-slate-700 transition-colors"
          >
            <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 mb-2">
              <span className="text-xs font-medium">Saved Memories</span>
              <BookOpen className="w-4 h-4 accent-text" />
            </div>
            <div className="text-2xl font-semibold text-slate-900 dark:text-slate-100">
              {notes.length}
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Across {folders.length} folders
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('tasks')}
            className="text-left rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 hover:border-slate-300 dark:hover:border-slate-700 transition-colors"
          >
            <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 mb-2">
              <span className="text-xs font-medium">Active Tasks</span>
              <CheckSquare className="w-4 h-4 accent-text" />
            </div>
            <div className="text-2xl font-semibold text-slate-900 dark:text-slate-100">
              {activeTasks.length}
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              {completedTasksCount} completed ({taskProgressPercent}%)
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('finance')}
            className="text-left rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 hover:border-slate-300 dark:hover:border-slate-700 transition-colors"
          >
            <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 mb-2">
              <span className="text-xs font-medium">Total Balance</span>
              <Wallet className="w-4 h-4 accent-text" />
            </div>
            <div className="text-2xl font-semibold text-slate-900 dark:text-slate-100 truncate">
              {formatCurrency(walletSummary.totalBalance, currency)}
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400 mt-1 truncate">
              Bank {formatCurrency(walletSummary.onlineBalance, currency)} • Cash{' '}
              {formatCurrency(walletSummary.cashBalance, currency)}
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('vault')}
            className="text-left rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 hover:border-slate-300 dark:hover:border-slate-700 transition-colors"
          >
            <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 mb-2">
              <span className="text-xs font-medium">Vault Status</span>
              <Shield
                className={`w-4 h-4 ${
                  vaultUnlocked
                    ? 'text-emerald-500'
                    : vaultConfigured
                      ? 'text-slate-400'
                      : 'text-amber-500'
                }`}
              />
            </div>
            <div className="text-2xl font-semibold text-slate-900 dark:text-slate-100">
              {!vaultConfigured ? 'Setup' : vaultUnlocked ? 'Unlocked' : 'Locked'}
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              AES-256-GCM Encrypted
            </div>
          </button>
        </section>
      )}

      {/* 4. Monthly Finance Summary & Priority Tasks */}
      {(showFinanceSnapshot || widgets.priorityTasks) && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {showFinanceSnapshot && (
            <section
              className={`${
                widgets.priorityTasks ? 'lg:col-span-6' : 'lg:col-span-12'
              } rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs flex flex-col justify-between space-y-4`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Wallet className="w-4 h-4 accent-text" />
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Monthly Finance Summary
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('finance')}
                  className="inline-flex items-center gap-1 text-xs font-medium accent-text hover:underline"
                >
                  <span>Open Finance</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>

              {!hasAnyFinanceData ? (
                <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-800 p-6 text-center space-y-2 my-auto">
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    No bank or cash transactions recorded yet.
                  </p>
                  <button
                    type="button"
                    onClick={() =>
                      onQuickCreateTransaction
                        ? onQuickCreateTransaction()
                        : onNavigate('finance')
                    }
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl accent-soft-bg accent-text text-xs font-medium"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Log Transaction</span>
                  </button>
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="grid grid-cols-3 gap-2.5">
                    <div className="rounded-xl bg-emerald-50 dark:bg-emerald-500/10 p-3">
                      <div className="text-[11px] text-emerald-700 dark:text-emerald-300">Income</div>
                      <div className="text-sm sm:text-base font-semibold text-emerald-700 dark:text-emerald-300 mt-0.5 truncate">
                        {formatCurrency(walletSummary.totalIncome, currency)}
                      </div>
                    </div>
                    <div className="rounded-xl bg-rose-50 dark:bg-rose-500/10 p-3">
                      <div className="text-[11px] text-rose-700 dark:text-rose-300">Expenses</div>
                      <div className="text-sm sm:text-base font-semibold text-rose-700 dark:text-rose-300 mt-0.5 truncate">
                        {formatCurrency(walletSummary.totalExpenses, currency)}
                      </div>
                    </div>
                    <div className="rounded-xl bg-slate-100 dark:bg-slate-800 p-3">
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">Balance</div>
                      <div className="text-sm sm:text-base font-semibold text-slate-900 dark:text-slate-100 mt-0.5 truncate">
                        {formatCurrency(walletSummary.totalBalance, currency)}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 px-1">
                    <span>
                      Bank: {formatCurrency(walletSummary.onlineBalance, currency)} • Cash:{' '}
                      {formatCurrency(walletSummary.cashBalance, currency)}
                    </span>
                    <span>Savings rate: {walletSummary.savingsRate}%</span>
                  </div>
                </div>
              )}
            </section>
          )}

          {widgets.priorityTasks && (
            <section
              className={`${
                showFinanceSnapshot ? 'lg:col-span-6' : 'lg:col-span-12'
              } rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs space-y-4`}
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <CheckSquare className="w-4 h-4 accent-text" />
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Task Progress &amp; Pending Tasks
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('tasks')}
                  className="inline-flex items-center gap-1 text-xs font-medium accent-text hover:underline"
                >
                  <span>All Tasks</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>

              {tasks.length > 0 && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                    <span>
                      {completedTasksCount} of {tasks.length} completed
                    </span>
                    <span className="font-semibold text-slate-800 dark:text-slate-200">
                      {taskProgressPercent}%
                    </span>
                  </div>
                  <div className="w-full h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-emerald-500 transition-all"
                      style={{ width: `${taskProgressPercent}%` }}
                    />
                  </div>
                </div>
              )}

              {priorityTasks.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-800 p-6 text-center text-xs text-slate-500 dark:text-slate-400">
                  All caught up! Add a new task in Tasks.
                </div>
              ) : (
                <div className="space-y-2">
                  {priorityTasks.map((task) => {
                    const priorityDot =
                      task.priority === 'high'
                        ? 'bg-rose-500'
                        : task.priority === 'medium'
                          ? 'bg-amber-500'
                          : 'bg-slate-400';

                    return (
                      <div
                        key={task.id}
                        className="flex items-center gap-3 px-3 py-2.5 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30"
                      >
                        <button
                          type="button"
                          onClick={() => onToggleTask(task.id)}
                          aria-label={`Mark ${task.title} as done`}
                          className="w-4 h-4 rounded border border-slate-300 dark:border-slate-600 hover:border-slate-500 flex items-center justify-center shrink-0 transition-colors"
                        />
                        <span className="flex-1 text-xs sm:text-sm text-slate-800 dark:text-slate-200 truncate">
                          {task.title}
                        </span>
                        <span
                          className={`w-2 h-2 rounded-full shrink-0 ${priorityDot}`}
                          title={`${task.priority} priority`}
                        />
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          )}
        </div>
      )}

      {/* 5. Pinned / Recent Notes & Recent Files */}
      {(widgets.pinnedNotes || showRecentFiles) && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {widgets.pinnedNotes && (
            <section
              className={`${
                showRecentFiles ? 'lg:col-span-7' : 'lg:col-span-12'
              } rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs`}
            >
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-2">
                  <Pin className="w-4 h-4 accent-text" />
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {pinnedNotes.length > 0 ? 'Pinned Work & Memory Notes' : 'Recent Notes'}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('notes')}
                  className="inline-flex items-center gap-1 text-xs font-medium accent-text hover:underline"
                >
                  <span>Open Hub</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>

              {displayNotes.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-800 p-6 text-center text-xs text-slate-500 dark:text-slate-400">
                  Save or pin important notes in the Work &amp; Memory Hub to keep them one click away.
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {displayNotes.map((note) => {
                    const folder = folderMap.get(note.folderId);
                    const doneChecks = note.checklist.filter((c) => c.done).length;
                    return (
                      <button
                        key={note.id}
                        type="button"
                        onClick={() => onOpenNote(note.id)}
                        className="text-left rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40 hover:border-slate-300 dark:hover:border-slate-700 p-4 transition-all"
                      >
                        <div className="flex items-center justify-between gap-2 mb-1.5">
                          <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
                            {folder ? `${folder.emoji} ${folder.name}` : 'Memory'}
                          </span>
                          {note.checklist.length > 0 && (
                            <span className="text-[11px] font-medium px-1.5 py-0.5 rounded bg-slate-200/70 dark:bg-slate-700 text-slate-600 dark:text-slate-300">
                              {doneChecks}/{note.checklist.length}
                            </span>
                          )}
                        </div>
                        <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {note.title}
                        </h3>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 line-clamp-2">
                          {note.body || 'No description'}
                        </p>
                      </button>
                    );
                  })}
                </div>
              )}
            </section>
          )}

          {showRecentFiles && (
            <section
              className={`${
                widgets.pinnedNotes ? 'lg:col-span-5' : 'lg:col-span-12'
              } rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs`}
            >
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-2">
                  <FolderOpen className="w-4 h-4 accent-text" />
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Recent Files
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('files')}
                  className="inline-flex items-center gap-1 text-xs font-medium accent-text hover:underline"
                >
                  <span>Open Files</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>

              {recentFiles.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-800 p-6 text-center space-y-2">
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    No files uploaded yet. Store documents, images, or PDFs locally in Files Manager.
                  </p>
                  <button
                    type="button"
                    onClick={() => onNavigate('files')}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl accent-soft-bg accent-text text-xs font-medium"
                  >
                    <FolderOpen className="w-3.5 h-3.5" />
                    <span>Browse Files</span>
                  </button>
                </div>
              ) : (
                <div className="space-y-2">
                  {recentFiles.map((file) => (
                    <button
                      key={file.id}
                      type="button"
                      onClick={() => onNavigate('files')}
                      className="w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 hover:border-slate-300 dark:hover:border-slate-700 text-left transition-colors"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <FileText className="w-4 h-4 accent-text shrink-0" />
                        <div className="min-w-0">
                          <div className="text-xs sm:text-sm font-medium text-slate-800 dark:text-slate-200 truncate">
                            {file.name}
                          </div>
                          <div className="text-[11px] text-slate-400 uppercase">
                            {getFileCategory(file.mimeType, file.name)}
                          </div>
                        </div>
                      </div>
                      <span className="text-xs text-slate-500 dark:text-slate-400 shrink-0">
                        {formatFileSize(file.size)}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </section>
          )}
        </div>
      )}
    </div>
  );
};
