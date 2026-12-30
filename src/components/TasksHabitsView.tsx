import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Plus,
  Check,
  Trash2,
  Calendar,
  Bell,
  BellOff,
  BellRing,
  Clock,
  Pencil,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type { Task, TaskPriority } from '../types/workspace';
import { getTodayKey } from '../lib/storage';
import {
  formatTaskDueWithTime,
  formatTime12h,
  getDefaultReminderDateTime,
  getNotificationStatus,
  requestNotificationPermission,
  type NotificationStatus,
} from '../lib/reminders';
import {
  getNativeNotificationStatus,
  isNativePlatform,
  requestNativeNotificationPermission,
} from '../lib/nativePlatform';

export interface TaskUpdatePatch {
  title: string;
  priority: TaskPriority;
  dueDate: string | null;
  dueTime: string | null;
  reminderEnabled: boolean;
}

interface TasksHabitsViewProps {
  tasks: Task[];
  autoFocusNewTask: boolean;
  onConsumeAutoFocusNewTask: () => void;
  onAddTask: (
    title: string,
    priority: TaskPriority,
    dueDate: string | null,
    dueTime: string | null,
    reminderEnabled: boolean
  ) => void;
  onUpdateTask?: (taskId: string, patch: TaskUpdatePatch) => void;
  onToggleTask: (taskId: string) => void;
  onDeleteTask: (taskId: string) => void;
  onClearCompletedTasks: () => void;
  soundMuted?: boolean;
  onToggleSound?: () => void;
  onTestNotification?: () => void;
}

export const TasksHabitsView: React.FC<TasksHabitsViewProps> = ({
  tasks,
  autoFocusNewTask,
  onConsumeAutoFocusNewTask,
  onAddTask,
  onUpdateTask,
  onToggleTask,
  onDeleteTask,
  onClearCompletedTasks,
  soundMuted = false,
  onToggleSound,
  onTestNotification,
}) => {
  const [taskTitle, setTaskTitle] = useState('');
  const [taskPriority, setTaskPriority] = useState<TaskPriority>('medium');
  const [taskDueDate, setTaskDueDate] = useState('');
  const [taskDueTime, setTaskDueTime] = useState('');
  const [taskReminderEnabled, setTaskReminderEnabled] = useState(false);
  const [taskFilter, setTaskFilter] = useState<'all' | 'active' | 'done'>('all');
  const [notificationStatus, setNotificationStatus] = useState<NotificationStatus>(() =>
    isNativePlatform() ? 'default' : getNotificationStatus()
  );
  const [requestingPermission, setRequestingPermission] = useState(false);

  useEffect(() => {
    if (!isNativePlatform()) return;
    let active = true;
    void getNativeNotificationStatus().then((status) => {
      if (active) setNotificationStatus(status);
    });
    return () => {
      active = false;
    };
  }, []);

  // Edit Task / Reminder Modal state
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editPriority, setEditPriority] = useState<TaskPriority>('medium');
  const [editDueDate, setEditDueDate] = useState('');
  const [editDueTime, setEditDueTime] = useState('');
  const [editReminderEnabled, setEditReminderEnabled] = useState(false);

  const taskInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (autoFocusNewTask) {
      window.setTimeout(() => taskInputRef.current?.focus(), 40);
      onConsumeAutoFocusNewTask();
    }
  }, [autoFocusNewTask, onConsumeAutoFocusNewTask]);

  useEffect(() => {
    if (!editingTask) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setEditingTask(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [editingTask]);

  const filteredTasks = useMemo(() => {
    const priorityRank: Record<TaskPriority, number> = { high: 0, medium: 1, low: 2 };
    return tasks
      .filter((t) => {
        if (taskFilter === 'active') return !t.done;
        if (taskFilter === 'done') return t.done;
        return true;
      })
      .sort((a, b) => {
        if (a.done !== b.done) return a.done ? 1 : -1;
        if (priorityRank[a.priority] !== priorityRank[b.priority]) {
          return priorityRank[a.priority] - priorityRank[b.priority];
        }
        return b.createdAt.localeCompare(a.createdAt);
      });
  }, [tasks, taskFilter]);

  const completedTasksCount = useMemo(() => tasks.filter((t) => t.done).length, [tasks]);
  const activeRemindersCount = useMemo(
    () => tasks.filter((t) => !t.done && t.reminderEnabled && t.dueDate && !t.reminderNotifiedAt).length,
    [tasks]
  );

  const handleEnableNotifications = async () => {
    setRequestingPermission(true);
    try {
      const next = isNativePlatform()
        ? await requestNativeNotificationPermission()
        : await requestNotificationPermission();
      setNotificationStatus(next);
    } finally {
      setRequestingPermission(false);
    }
  };

  const handleDateChange = (nextDate: string) => {
    setTaskDueDate(nextDate);
    if (!nextDate) {
      setTaskDueTime('');
      setTaskReminderEnabled(false);
    }
  };

  const handleTimeChange = (nextTime: string) => {
    setTaskDueTime(nextTime);
    if (nextTime) {
      if (!taskDueDate) {
        setTaskDueDate(getTodayKey());
      }
      setTaskReminderEnabled(true);
    }
  };

  const handleToggleAddReminder = () => {
    if (taskReminderEnabled) {
      setTaskReminderEnabled(false);
      return;
    }
    if (!taskDueDate) {
      const defaults = getDefaultReminderDateTime();
      setTaskDueDate(defaults.date);
      if (!taskDueTime) setTaskDueTime(defaults.time);
    }
    setTaskReminderEnabled(true);
  };

  const handleTaskSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = taskTitle.trim();
    if (!clean) return;
    const dueDate = taskDueDate || null;
    const dueTime = dueDate && taskDueTime ? taskDueTime : null;
    const reminderEnabled = Boolean(dueDate && taskReminderEnabled);
    onAddTask(clean, taskPriority, dueDate, dueTime, reminderEnabled);
    setTaskTitle('');
    setTaskDueDate('');
    setTaskDueTime('');
    setTaskReminderEnabled(false);
  };

  const openEditModal = (task: Task) => {
    setEditingTask(task);
    setEditTitle(task.title);
    setEditPriority(task.priority);
    setEditDueDate(task.dueDate ?? '');
    setEditDueTime(task.dueTime ?? '');
    setEditReminderEnabled(Boolean(task.reminderEnabled && task.dueDate));
  };

  const handleEditDateChange = (nextDate: string) => {
    setEditDueDate(nextDate);
    if (!nextDate) {
      setEditDueTime('');
      setEditReminderEnabled(false);
    }
  };

  const handleEditTimeChange = (nextTime: string) => {
    setEditDueTime(nextTime);
    if (nextTime) {
      if (!editDueDate) {
        setEditDueDate(getTodayKey());
      }
      setEditReminderEnabled(true);
    }
  };

  const handleToggleEditReminder = () => {
    if (editReminderEnabled) {
      setEditReminderEnabled(false);
      return;
    }
    if (!editDueDate) {
      const defaults = getDefaultReminderDateTime();
      setEditDueDate(defaults.date);
      if (!editDueTime) setEditDueTime(defaults.time);
    }
    setEditReminderEnabled(true);
  };

  const handleEditSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingTask || !onUpdateTask) return;
    const clean = editTitle.trim();
    if (!clean) return;
    const dueDate = editDueDate || null;
    const dueTime = dueDate && editDueTime ? editDueTime : null;
    const reminderEnabled = Boolean(dueDate && editReminderEnabled);
    onUpdateTask(editingTask.id, {
      title: clean,
      priority: editPriority,
      dueDate,
      dueTime,
      reminderEnabled,
    });
    setEditingTask(null);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-semibold text-slate-900 dark:text-slate-100">
            Tasks
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            Prioritize daily tasks, set date &amp; time reminders, and track what is done.
          </p>
        </div>
        {activeRemindersCount > 0 && (
          <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium accent-soft-bg accent-text">
            <BellRing className="w-3.5 h-3.5" />
            <span>
              {activeRemindersCount} active {activeRemindersCount === 1 ? 'reminder' : 'reminders'}
            </span>
          </div>
        )}
      </div>

      {/* Browser Notification Permission Strip */}
      <div
        className={`flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-xs sm:text-sm ${
          notificationStatus === 'granted'
            ? 'border-emerald-200 dark:border-emerald-500/30 bg-emerald-50/70 dark:bg-emerald-500/10 text-emerald-900 dark:text-emerald-200'
            : notificationStatus === 'denied'
              ? 'border-amber-200 dark:border-amber-500/30 bg-amber-50/80 dark:bg-amber-500/10 text-amber-900 dark:text-amber-200'
              : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300'
        }`}
      >
        <div className="flex items-start sm:items-center gap-2.5">
          {notificationStatus === 'granted' ? (
            <BellRing className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5 sm:mt-0" />
          ) : notificationStatus === 'denied' ? (
            <BellOff className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5 sm:mt-0" />
          ) : (
            <Bell className="w-4 h-4 accent-text shrink-0 mt-0.5 sm:mt-0" />
          )}
          <div>
            {notificationStatus === 'granted' && (
              <span>
                <strong>Notifications On</strong> — Task alerts fire with popup &amp; chime while the app tab is open or minimized.
              </span>
            )}
            {notificationStatus === 'default' && (
              <span>
                Enable browser notifications to get task alerts right on time (works while this tab is open or minimized).
              </span>
            )}
            {notificationStatus === 'denied' && (
              <span>
                Notifications are blocked in your browser. Click the site settings/lock icon next to the address bar to allow Notifications. In-app toast &amp; chime still work.
              </span>
            )}
            {notificationStatus === 'unsupported' && (
              <span>
                Browser popup notifications are not supported here. In-app toast &amp; sound alerts still work while open.
              </span>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0 self-end sm:self-auto">
          {onToggleSound && (
            <button
              type="button"
              onClick={onToggleSound}
              aria-label={soundMuted ? 'Unmute reminder chime' : 'Mute reminder chime'}
              title={soundMuted ? 'Sound Muted (click to unmute)' : 'Sound On (click to mute)'}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white/80 dark:bg-slate-800/80 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors"
            >
              {soundMuted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
              <span>{soundMuted ? 'Muted' : 'Sound'}</span>
            </button>
          )}
          {notificationStatus === 'default' && (
            <button
              type="button"
              onClick={() => void handleEnableNotifications()}
              disabled={requestingPermission}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg accent-bg text-white text-xs font-medium disabled:opacity-60"
            >
              <Bell className="w-3.5 h-3.5" />
              <span>{requestingPermission ? 'Enabling...' : 'Enable Notifications'}</span>
            </button>
          )}
          {notificationStatus === 'granted' && onTestNotification && (
            <button
              type="button"
              onClick={onTestNotification}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-medium transition-colors"
            >
              <BellRing className="w-3.5 h-3.5" />
              <span>Test</span>
            </button>
          )}
        </div>
      </div>

      <section className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Work &amp; Daily Tasks
          </h2>
          <div className="flex items-center gap-1.5">
            {(['all', 'active', 'done'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setTaskFilter(tab)}
                className={`px-2.5 py-1 rounded-lg text-xs font-medium capitalize transition-colors ${
                  taskFilter === tab
                    ? 'accent-soft-bg accent-text'
                    : 'text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                {tab}
              </button>
            ))}
            {completedTasksCount > 0 && (
              <button
                type="button"
                onClick={onClearCompletedTasks}
                className="ml-1 px-2.5 py-1 rounded-lg text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10 transition-colors"
              >
                Clear Completed
              </button>
            )}
          </div>
        </div>

        <form onSubmit={handleTaskSubmit} className="space-y-2.5">
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              ref={taskInputRef}
              type="text"
              value={taskTitle}
              onChange={(e) => setTaskTitle(e.target.value)}
              placeholder="Add a task..."
              className="flex-1 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/60 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 accent-ring"
            />
            <div className="flex gap-2">
              <select
                value={taskPriority}
                onChange={(e) => setTaskPriority(e.target.value as TaskPriority)}
                aria-label="Priority"
                className="px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/60 text-xs sm:text-sm text-slate-700 dark:text-slate-200 accent-ring"
              >
                <option value="high">High</option>
                <option value="medium">Medium</option>
                <option value="low">Low</option>
              </select>
              <button
                type="submit"
                disabled={!taskTitle.trim()}
                className="inline-flex items-center gap-1 px-4 py-2 rounded-xl accent-bg text-white text-sm font-medium disabled:opacity-45"
              >
                <Plus className="w-4 h-4" />
                <span>Add</span>
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
              <Calendar className="w-3.5 h-3.5" />
              <input
                type="date"
                value={taskDueDate}
                onChange={(e) => handleDateChange(e.target.value)}
                aria-label="Due date"
                className="px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/60 text-xs text-slate-700 dark:text-slate-200 accent-ring"
              />
            </label>

            <label className="inline-flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
              <Clock className="w-3.5 h-3.5" />
              <input
                type="time"
                value={taskDueTime}
                onChange={(e) => handleTimeChange(e.target.value)}
                aria-label="Reminder time"
                className="px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/60 text-xs text-slate-700 dark:text-slate-200 accent-ring"
              />
            </label>

            <button
              type="button"
              onClick={handleToggleAddReminder}
              aria-pressed={taskReminderEnabled}
              aria-label={taskReminderEnabled ? 'Disable reminder' : 'Enable reminder'}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-medium transition-colors ${
                taskReminderEnabled
                  ? 'border-transparent accent-soft-bg accent-text'
                  : 'border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/60 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              {taskReminderEnabled ? (
                <BellRing className="w-3.5 h-3.5" />
              ) : (
                <Bell className="w-3.5 h-3.5" />
              )}
              <span>{taskReminderEnabled ? 'Reminder On' : 'Remind Me'}</span>
            </button>

            {taskReminderEnabled && taskDueDate && (
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                Alert: {formatTaskDueWithTime(taskDueDate, taskDueTime || '09:00').text}
                {!taskDueTime ? ' (default)' : ''}
              </span>
            )}
          </div>
        </form>

        {filteredTasks.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-800 p-10 text-center text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            No tasks in this view.
          </div>
        ) : (
          <div className="space-y-2 max-h-[540px] overflow-y-auto pr-1">
            {filteredTasks.map((task) => {
              const due = task.dueDate ? formatTaskDueWithTime(task.dueDate, task.dueTime) : null;
              const hasActiveReminder = Boolean(
                !task.done && task.reminderEnabled && task.dueDate && !task.reminderNotifiedAt
              );
              const wasReminded = Boolean(
                !task.done && task.reminderEnabled && task.dueDate && task.reminderNotifiedAt
              );
              const priorityStyles: Record<TaskPriority, string> = {
                high: 'bg-rose-100 text-rose-700 dark:bg-rose-500/20 dark:text-rose-300',
                medium: 'bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300',
                low: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400',
              };

              return (
                <div
                  key={task.id}
                  className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30"
                >
                  <button
                    type="button"
                    onClick={() => onToggleTask(task.id)}
                    className="flex items-center gap-3 flex-1 min-w-[180px] text-left"
                  >
                    <span
                      className={`w-4 h-4 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
                        task.done
                          ? 'accent-bg border-transparent text-white'
                          : 'border-slate-300 dark:border-slate-600'
                      }`}
                    >
                      {task.done && <Check className="w-3 h-3" />}
                    </span>
                    <span
                      className={`text-sm truncate ${
                        task.done
                          ? 'line-through text-slate-400 dark:text-slate-500'
                          : 'text-slate-800 dark:text-slate-200'
                      }`}
                    >
                      {task.title}
                    </span>
                  </button>

                  <div className="flex items-center gap-1.5 sm:gap-2 shrink-0 ml-auto">
                    {due && !task.done && (
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium ${
                          due.isUrgent
                            ? 'bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300'
                            : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
                        }`}
                      >
                        <Calendar className="w-3 h-3" />
                        {due.text}
                      </span>
                    )}
                    {hasActiveReminder && (
                      <span
                        title={`Reminder set for ${task.dueDate} at ${formatTime12h(task.dueTime) || '9:00 AM'}`}
                        className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[11px] font-medium accent-soft-bg accent-text"
                      >
                        <BellRing className="w-3 h-3" />
                      </span>
                    )}
                    {wasReminded && (
                      <span
                        title="Reminder already sent"
                        className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-medium bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300"
                      >
                        Reminded
                      </span>
                    )}
                    <span
                      className={`px-2 py-0.5 rounded-md text-[11px] font-medium capitalize ${priorityStyles[task.priority]}`}
                    >
                      {task.priority}
                    </span>
                    {onUpdateTask && (
                      <button
                        type="button"
                        onClick={() => openEditModal(task)}
                        aria-label={`Edit task ${task.title}`}
                        title="Edit task & reminder"
                        className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-200/60 dark:hover:bg-slate-700/60"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onDeleteTask(task.id)}
                      aria-label="Delete task"
                      className="p-1 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/10"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Edit Task & Reminder Modal */}
      {editingTask && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs"
          onClick={() => setEditingTask(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Edit Task and Reminder"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xl p-5 sm:p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Edit Task &amp; Reminder
              </h3>
              <button
                type="button"
                onClick={() => setEditingTask(null)}
                aria-label="Close modal"
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleEditSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                  Task Title
                </label>
                <input
                  type="text"
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/60 text-sm text-slate-900 dark:text-slate-100 accent-ring"
                  autoFocus
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                    Priority
                  </label>
                  <select
                    value={editPriority}
                    onChange={(e) => setEditPriority(e.target.value as TaskPriority)}
                    aria-label="Edit priority"
                    className="w-full px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/60 text-xs sm:text-sm text-slate-700 dark:text-slate-200 accent-ring"
                  >
                    <option value="high">High</option>
                    <option value="medium">Medium</option>
                    <option value="low">Low</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                    Date
                  </label>
                  <input
                    type="date"
                    value={editDueDate}
                    onChange={(e) => handleEditDateChange(e.target.value)}
                    aria-label="Edit due date"
                    className="w-full px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/60 text-xs text-slate-700 dark:text-slate-200 accent-ring"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                    Time
                  </label>
                  <input
                    type="time"
                    value={editDueTime}
                    onChange={(e) => handleEditTimeChange(e.target.value)}
                    aria-label="Edit reminder time"
                    className="w-full px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/60 text-xs text-slate-700 dark:text-slate-200 accent-ring"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <button
                  type="button"
                  onClick={handleToggleEditReminder}
                  aria-pressed={editReminderEnabled}
                  className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-medium transition-colors ${
                    editReminderEnabled
                      ? 'border-transparent accent-soft-bg accent-text'
                      : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {editReminderEnabled ? (
                    <BellRing className="w-3.5 h-3.5" />
                  ) : (
                    <BellOff className="w-3.5 h-3.5" />
                  )}
                  <span>{editReminderEnabled ? 'Reminder On' : 'Reminder Off'}</span>
                </button>

                {editDueDate && (
                  <button
                    type="button"
                    onClick={() => handleEditDateChange('')}
                    className="text-xs text-slate-500 hover:text-rose-600 dark:text-slate-400 dark:hover:text-rose-400"
                  >
                    Clear date &amp; time
                  </button>
                )}
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setEditingTask(null)}
                  className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={!editTitle.trim()}
                  className="px-4 py-2 rounded-xl accent-bg text-white text-xs sm:text-sm font-medium disabled:opacity-45"
                >
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
