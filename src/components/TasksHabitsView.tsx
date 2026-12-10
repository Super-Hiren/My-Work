import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Plus,
  Check,
  Trash2,
  Play,
  Pause,
  RotateCcw,
  Volume2,
  VolumeX,
  Flame,
  Calendar,
  Sparkles,
} from 'lucide-react';
import type { FocusSessionStats, Habit, Task, TaskPriority } from '../types/workspace';
import { calculateHabitStreak, formatDueBadge, getLast7DayKeys } from '../lib/storage';
import { playTimerChime } from '../lib/sound';
import { Modal } from './Modal';

type TimerMode = 'focus' | 'short' | 'long';

const TIMER_DURATIONS: Record<TimerMode, { label: string; seconds: number }> = {
  focus: { label: 'Focus', seconds: 25 * 60 },
  short: { label: 'Short Break', seconds: 5 * 60 },
  long: { label: 'Long Break', seconds: 15 * 60 },
};

const HABIT_EMOJIS = ['🎯', '💧', '📚', '🏃', '🧘', '💻', '🥗', '✍️', '😴', '⚡'];

interface TasksHabitsViewProps {
  tasks: Task[];
  habits: Habit[];
  focusStats: FocusSessionStats;
  timerMuted: boolean;
  autoFocusNewTask: boolean;
  onConsumeAutoFocusNewTask: () => void;
  onAddTask: (title: string, priority: TaskPriority, dueDate: string | null) => void;
  onToggleTask: (taskId: string) => void;
  onDeleteTask: (taskId: string) => void;
  onClearCompletedTasks: () => void;
  onAddHabit: (name: string, emoji: string) => void;
  onToggleHabitDate: (habitId: string, dateKey: string) => void;
  onDeleteHabit: (habitId: string) => void;
  onToggleTimerMute: () => void;
  onFocusSessionCompleted: () => void;
}

export const TasksHabitsView: React.FC<TasksHabitsViewProps> = ({
  tasks,
  habits,
  focusStats,
  timerMuted,
  autoFocusNewTask,
  onConsumeAutoFocusNewTask,
  onAddTask,
  onToggleTask,
  onDeleteTask,
  onClearCompletedTasks,
  onAddHabit,
  onToggleHabitDate,
  onDeleteHabit,
  onToggleTimerMute,
  onFocusSessionCompleted,
}) => {
  // Tasks state
  const [taskTitle, setTaskTitle] = useState('');
  const [taskPriority, setTaskPriority] = useState<TaskPriority>('medium');
  const [taskDueDate, setTaskDueDate] = useState('');
  const [taskFilter, setTaskFilter] = useState<'all' | 'active' | 'done'>('all');
  const taskInputRef = useRef<HTMLInputElement>(null);

  // Habits state
  const [habitModalOpen, setHabitModalOpen] = useState(false);
  const [habitName, setHabitName] = useState('');
  const [habitEmoji, setHabitEmoji] = useState('🎯');
  const [confirmDeleteHabit, setConfirmDeleteHabit] = useState<Habit | null>(null);

  // Pomodoro state
  const [timerMode, setTimerMode] = useState<TimerMode>('focus');
  const [secondsLeft, setSecondsLeft] = useState(TIMER_DURATIONS.focus.seconds);
  const [timerRunning, setTimerRunning] = useState(false);

  useEffect(() => {
    if (autoFocusNewTask) {
      window.setTimeout(() => taskInputRef.current?.focus(), 40);
      onConsumeAutoFocusNewTask();
    }
  }, [autoFocusNewTask]);

  useEffect(() => {
    if (!timerRunning) return;
    const interval = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          setTimerRunning(false);
          if (!timerMuted) {
            playTimerChime();
          }
          if (timerMode === 'focus') {
            onFocusSessionCompleted();
          }
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(interval);
  }, [timerRunning, timerMode, timerMuted, onFocusSessionCompleted]);

  const switchTimerMode = (mode: TimerMode) => {
    setTimerRunning(false);
    setTimerMode(mode);
    setSecondsLeft(TIMER_DURATIONS[mode].seconds);
  };

  const resetTimer = () => {
    setTimerRunning(false);
    setSecondsLeft(TIMER_DURATIONS[timerMode].seconds);
  };

  const totalSeconds = TIMER_DURATIONS[timerMode].seconds;
  const progress = (totalSeconds - secondsLeft) / totalSeconds;
  const radius = 58;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference * (1 - progress);

  const minutesStr = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const secondsStr = String(secondsLeft % 60).padStart(2, '0');

  const last7Days = useMemo(() => getLast7DayKeys(), []);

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

  const handleTaskSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = taskTitle.trim();
    if (!clean) return;
    onAddTask(clean, taskPriority, taskDueDate || null);
    setTaskTitle('');
    setTaskDueDate('');
  };

  const handleCreateHabit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = habitName.trim();
    if (!clean) return;
    onAddHabit(clean, habitEmoji || '🎯');
    setHabitName('');
    setHabitEmoji('🎯');
    setHabitModalOpen(false);
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl sm:text-2xl font-semibold text-slate-900 dark:text-slate-100">
          Tasks, Habits & Focus
        </h1>
        <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
          Prioritize daily tasks, build 7-day habit streaks, and stay locked in with Pomodoro sessions.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Tasks Column */}
        <section className="lg:col-span-7 rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Work & Daily Tasks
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

          <form onSubmit={handleTaskSubmit} className="flex flex-col sm:flex-row gap-2">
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
              <input
                type="date"
                value={taskDueDate}
                onChange={(e) => setTaskDueDate(e.target.value)}
                aria-label="Due date"
                className="px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/60 text-xs sm:text-sm text-slate-700 dark:text-slate-200 accent-ring"
              />
              <button
                type="submit"
                disabled={!taskTitle.trim()}
                className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl accent-bg text-white text-sm font-medium disabled:opacity-45"
              >
                <Plus className="w-4 h-4" />
                <span className="hidden sm:inline">Add</span>
              </button>
            </div>
          </form>

          {filteredTasks.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-800 p-8 text-center text-xs text-slate-500 dark:text-slate-400">
              No tasks in this view.
            </div>
          ) : (
            <div className="space-y-2 max-h-[380px] overflow-y-auto pr-1">
              {filteredTasks.map((task) => {
                const due = task.dueDate ? formatDueBadge(task.dueDate) : null;
                const priorityStyles: Record<TaskPriority, string> = {
                  high: 'bg-rose-100 text-rose-700 dark:bg-rose-500/20 dark:text-rose-300',
                  medium: 'bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300',
                  low: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400',
                };

                return (
                  <div
                    key={task.id}
                    className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30"
                  >
                    <button
                      type="button"
                      onClick={() => onToggleTask(task.id)}
                      className="flex items-center gap-3 flex-1 min-w-0 text-left"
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

                    <div className="flex items-center gap-2 shrink-0">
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
                      <span
                        className={`px-2 py-0.5 rounded-md text-[11px] font-medium capitalize ${priorityStyles[task.priority]}`}
                      >
                        {task.priority}
                      </span>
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

        {/* Pomodoro Focus Timer Column */}
        <section className="lg:col-span-5 rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Pomodoro Focus Timer
            </h2>
            <button
              type="button"
              onClick={onToggleTimerMute}
              title={timerMuted ? 'Unmute chime' : 'Mute chime'}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              {timerMuted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
              <span>{timerMuted ? 'Muted' : 'Sound On'}</span>
            </button>
          </div>

          {/* Mode Tabs */}
          <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-slate-800 my-4">
            {(['focus', 'short', 'long'] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => switchTimerMode(mode)}
                className={`py-1.5 rounded-lg text-xs font-medium transition-colors ${
                  timerMode === mode
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                {TIMER_DURATIONS[mode].label}
              </button>
            ))}
          </div>

          {/* Circular Progress Ring */}
          <div className="flex flex-col items-center justify-center my-2">
            <div className="relative w-36 h-36 flex items-center justify-center">
              <svg className="w-36 h-36 -rotate-90" viewBox="0 0 132 132">
                <circle
                  cx="66"
                  cy="66"
                  r={radius}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="8"
                  className="text-slate-100 dark:text-slate-800"
                />
                <circle
                  cx="66"
                  cy="66"
                  r={radius}
                  fill="none"
                  stroke="var(--accent-primary)"
                  strokeWidth="8"
                  strokeLinecap="round"
                  strokeDasharray={circumference}
                  strokeDashoffset={strokeDashoffset}
                  className="transition-all duration-500"
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className="text-3xl font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                  {minutesStr}:{secondsStr}
                </span>
                <span className="text-[11px] font-medium text-slate-400">
                  {TIMER_DURATIONS[timerMode].label}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2.5 mt-4">
              <button
                type="button"
                onClick={() => setTimerRunning((r) => !r)}
                className="inline-flex items-center gap-2 px-5 py-2 rounded-xl accent-bg text-white text-sm font-medium transition-colors"
              >
                {timerRunning ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                <span>{timerRunning ? 'Pause' : 'Start'}</span>
              </button>
              <button
                type="button"
                onClick={resetTimer}
                aria-label="Reset timer"
                className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span className="inline-flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 accent-text" />
              Today&apos;s Focus Sessions
            </span>
            <span className="font-semibold text-slate-900 dark:text-slate-100">
              {focusStats.completedCount} completed
            </span>
          </div>
        </section>
      </div>

      {/* 7-Day Habit Tracker */}
      <section className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Flame className="w-4 h-4 text-amber-500" />
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              7-Day Habit Tracker
            </h2>
          </div>
          <button
            type="button"
            onClick={() => setHabitModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl accent-bg text-white text-xs font-medium"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New Habit</span>
          </button>
        </div>

        {habits.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-800 p-8 text-center text-xs text-slate-500 dark:text-slate-400">
            No habits yet. Create a daily habit to start tracking your 7-day grid and streak.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[540px]">
              <thead>
                <tr className="border-b border-slate-100 dark:border-slate-800 text-[11px] font-medium text-slate-400">
                  <th className="py-2 pr-4">Habit</th>
                  <th className="py-2 px-2 text-center">Streak</th>
                  {last7Days.map((day) => (
                    <th key={day.key} className="py-2 px-2 text-center">
                      <div>{day.shortDay}</div>
                      <div className="text-[10px] font-normal opacity-75">{day.label}</div>
                    </th>
                  ))}
                  <th className="py-2 pl-2 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                {habits.map((habit) => {
                  const streak = calculateHabitStreak(habit.completedDates);
                  return (
                    <tr key={habit.id}>
                      <td className="py-3 pr-4 text-sm font-medium text-slate-800 dark:text-slate-200">
                        <span className="mr-2">{habit.emoji}</span>
                        {habit.name}
                      </td>
                      <td className="py-3 px-2 text-center">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium ${
                            streak > 0
                              ? 'bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300'
                              : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'
                          }`}
                        >
                          🔥 {streak}d
                        </span>
                      </td>
                      {last7Days.map((day) => {
                        const done = habit.completedDates.includes(day.key);
                        return (
                          <td key={day.key} className="py-3 px-2 text-center">
                            <button
                              type="button"
                              onClick={() => onToggleHabitDate(habit.id, day.key)}
                              aria-label={`${habit.name} on ${day.label}`}
                              className={`w-7 h-7 mx-auto rounded-lg flex items-center justify-center border transition-all ${
                                done
                                  ? 'accent-bg border-transparent text-white shadow-xs'
                                  : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 hover:border-slate-300 dark:hover:border-slate-600'
                              }`}
                            >
                              {done && <Check className="w-4 h-4" />}
                            </button>
                          </td>
                        );
                      })}
                      <td className="py-3 pl-2 text-right">
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteHabit(habit)}
                          aria-label={`Delete ${habit.name}`}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/10"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* New Habit Modal */}
      <Modal
        open={habitModalOpen}
        onClose={() => setHabitModalOpen(false)}
        title="New Daily Habit"
        maxWidthClass="max-w-sm"
      >
        <form onSubmit={handleCreateHabit} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
              Choose Emoji
            </label>
            <div className="flex flex-wrap gap-1.5 mb-2">
              {HABIT_EMOJIS.map((em) => (
                <button
                  key={em}
                  type="button"
                  onClick={() => setHabitEmoji(em)}
                  className={`w-8 h-8 rounded-lg flex items-center justify-center text-base border transition-colors ${
                    habitEmoji === em
                      ? 'accent-soft-bg accent-border'
                      : 'border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  {em}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              Habit Name
            </label>
            <input
              type="text"
              required
              value={habitName}
              onChange={(e) => setHabitName(e.target.value)}
              placeholder="e.g., Read 20 pages"
              className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/60 text-sm text-slate-900 dark:text-slate-100 accent-ring"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setHabitModalOpen(false)}
              className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-600 dark:text-slate-300"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-xl accent-bg text-white text-sm font-medium"
            >
              Create Habit
            </button>
          </div>
        </form>
      </Modal>

      {/* Delete Habit Confirmation */}
      <Modal
        open={confirmDeleteHabit !== null}
        onClose={() => setConfirmDeleteHabit(null)}
        title="Delete Habit?"
        maxWidthClass="max-w-sm"
      >
        <p className="text-sm text-slate-600 dark:text-slate-300 mb-5">
          Remove habit{' '}
          <span className="font-semibold text-slate-900 dark:text-slate-100">
            {confirmDeleteHabit?.emoji} {confirmDeleteHabit?.name}
          </span>
          ? Its 7-day history will also be removed.
        </p>
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={() => setConfirmDeleteHabit(null)}
            className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-600 dark:text-slate-300"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => {
              if (confirmDeleteHabit) onDeleteHabit(confirmDeleteHabit.id);
              setConfirmDeleteHabit(null);
            }}
            className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-medium"
          >
            Delete
          </button>
        </div>
      </Modal>
    </div>
  );
};
