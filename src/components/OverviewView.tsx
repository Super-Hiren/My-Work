import React, { useMemo, useState } from 'react';
import {
  Zap,
  CalendarClock,
  BookOpen,
  CheckSquare,
  Flame,
  Shield,
  Pin,
  ArrowRight,
  Check,
  SlidersHorizontal,
  Sparkles,
} from 'lucide-react';
import type {
  AppView,
  Folder,
  Habit,
  Note,
  Task,
  WorkspaceSettings,
} from '../types/workspace';
import {
  calculateHabitStreak,
  formatDueBadge,
  getTodayKey,
  isDateWithinNextDays,
} from '../lib/storage';

interface OverviewViewProps {
  settings: WorkspaceSettings;
  folders: Folder[];
  notes: Note[];
  tasks: Task[];
  habits: Habit[];
  vaultConfigured: boolean;
  vaultUnlocked: boolean;
  onQuickDump: (text: string, folderId: string) => void;
  onToggleTask: (taskId: string) => void;
  onToggleHabitToday: (habitId: string) => void;
  onNavigate: (view: AppView) => void;
  onOpenNote: (noteId: string) => void;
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
  habits,
  vaultConfigured,
  vaultUnlocked,
  onQuickDump,
  onToggleTask,
  onToggleHabitToday,
  onNavigate,
  onOpenNote,
}) => {
  const [dumpText, setDumpText] = useState('');
  const [dumpFolderId, setDumpFolderId] = useState<string>(folders[0]?.id ?? '');

  const todayKey = getTodayKey();
  const folderMap = useMemo(() => new Map(folders.map((f) => [f.id, f])), [folders]);

  const activeTasks = useMemo(() => tasks.filter((t) => !t.done), [tasks]);
  const pinnedNotes = useMemo(() => notes.filter((n) => n.pinned), [notes]);

  const todayHabitsPercent = useMemo(() => {
    if (habits.length === 0) return 0;
    const completed = habits.filter((h) => h.completedDates.includes(todayKey)).length;
    return Math.round((completed / habits.length) * 100);
  }, [habits, todayKey]);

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
          dueDate: t.dueDate,
          badge: formatDueBadge(t.dueDate),
        });
      }
    });

    notes.forEach((n) => {
      if (n.dueDate && isDateWithinNextDays(n.dueDate, 7)) {
        items.push({
          id: n.id,
          kind: 'note',
          title: n.title,
          dueDate: n.dueDate,
          badge: formatDueBadge(n.dueDate),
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
  const anyWidgetEnabled = Object.values(widgets).some(Boolean);

  const handleDumpSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = dumpText.trim();
    if (!trimmed) return;
    const targetFolder = folders.some((f) => f.id === dumpFolderId)
      ? dumpFolderId
      : folders[0]?.id ?? '';
    if (!targetFolder) return;
    onQuickDump(trimmed, targetFolder);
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
            Enable the dashboard widgets you want in Customize & Backup.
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

      {/* 1. Greeting & Quick Brain Dump */}
      {widgets.greetingAndDump && (
        <section className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-xs">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-5">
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
              <span>Private & Offline Ready</span>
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
                value={dumpFolderId}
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
            <span className="text-xs text-slate-500 dark:text-slate-400">
              {upcomingItems.length} {upcomingItems.length === 1 ? 'item' : 'items'}
            </span>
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
              {tasks.filter((t) => t.done).length} completed total
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('tasks')}
            className="text-left rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 hover:border-slate-300 dark:hover:border-slate-700 transition-colors"
          >
            <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 mb-2">
              <span className="text-xs font-medium">Today&apos;s Habits</span>
              <Flame className="w-4 h-4 text-amber-500" />
            </div>
            <div className="text-2xl font-semibold text-slate-900 dark:text-slate-100">
              {todayHabitsPercent}%
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              {habits.filter((h) => h.completedDates.includes(todayKey)).length} of {habits.length} checked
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

      {/* 4. Pinned Notes & Priority Tasks Grid */}
      {(widgets.pinnedNotes || widgets.priorityTasks) && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {widgets.pinnedNotes && (
            <section
              className={`${
                widgets.priorityTasks ? 'lg:col-span-7' : 'lg:col-span-12'
              } rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs`}
            >
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-2">
                  <Pin className="w-4 h-4 accent-text" />
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Pinned Work & Memory Notes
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

              {pinnedNotes.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-800 p-6 text-center text-xs text-slate-500 dark:text-slate-400">
                  Pin important notes in the Work & Memory Hub to keep them one click away.
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {pinnedNotes.map((note) => {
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

          {widgets.priorityTasks && (
            <section
              className={`${
                widgets.pinnedNotes ? 'lg:col-span-5' : 'lg:col-span-12'
              } rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs`}
            >
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-2">
                  <CheckSquare className="w-4 h-4 accent-text" />
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Today&apos;s Priority Tasks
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

              {priorityTasks.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-800 p-6 text-center text-xs text-slate-500 dark:text-slate-400">
                  All caught up! Add a new task in Tasks & Habits.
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
                        <span className={`w-2 h-2 rounded-full shrink-0 ${priorityDot}`} title={`${task.priority} priority`} />
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          )}
        </div>
      )}

      {/* 5. Today's Habit Check-in Strip */}
      {widgets.todayHabits && (
        <section className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <Flame className="w-4 h-4 text-amber-500" />
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Today&apos;s Habit Check-in
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('tasks')}
              className="inline-flex items-center gap-1 text-xs font-medium accent-text hover:underline"
            >
              <span>7-Day Grid</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {habits.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              No habits configured yet. Create your first habit in Tasks & Habits.
            </p>
          ) : (
            <div className="flex flex-wrap gap-2.5">
              {habits.map((habit) => {
                const checked = habit.completedDates.includes(todayKey);
                const streak = calculateHabitStreak(habit.completedDates);
                return (
                  <button
                    key={habit.id}
                    type="button"
                    onClick={() => onToggleHabitToday(habit.id)}
                    className={`flex items-center gap-2.5 px-3.5 py-2 rounded-xl border text-xs font-medium transition-all ${
                      checked
                        ? 'accent-soft-bg accent-text accent-border'
                        : 'border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40 text-slate-700 dark:text-slate-200 hover:border-slate-300 dark:hover:border-slate-700'
                    }`}
                  >
                    <span
                      className={`w-4 h-4 rounded-md flex items-center justify-center border ${
                        checked
                          ? 'accent-bg border-transparent text-white'
                          : 'border-slate-300 dark:border-slate-600'
                      }`}
                    >
                      {checked && <Check className="w-3 h-3" />}
                    </span>
                    <span>
                      {habit.emoji} {habit.name}
                    </span>
                    {streak > 0 && (
                      <span className="text-[11px] px-1.5 py-0.5 rounded-full bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300">
                        🔥 {streak}d
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </section>
      )}
    </div>
  );
};
