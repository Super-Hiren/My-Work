import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Plus, Check, Trash2, Calendar } from 'lucide-react';
import type { Task, TaskPriority } from '../types/workspace';
import { formatDueBadge } from '../lib/storage';

interface TasksHabitsViewProps {
  tasks: Task[];
  autoFocusNewTask: boolean;
  onConsumeAutoFocusNewTask: () => void;
  onAddTask: (title: string, priority: TaskPriority, dueDate: string | null) => void;
  onToggleTask: (taskId: string) => void;
  onDeleteTask: (taskId: string) => void;
  onClearCompletedTasks: () => void;
}

export const TasksHabitsView: React.FC<TasksHabitsViewProps> = ({
  tasks,
  autoFocusNewTask,
  onConsumeAutoFocusNewTask,
  onAddTask,
  onToggleTask,
  onDeleteTask,
  onClearCompletedTasks,
}) => {
  const [taskTitle, setTaskTitle] = useState('');
  const [taskPriority, setTaskPriority] = useState<TaskPriority>('medium');
  const [taskDueDate, setTaskDueDate] = useState('');
  const [taskFilter, setTaskFilter] = useState<'all' | 'active' | 'done'>('all');
  const taskInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (autoFocusNewTask) {
      window.setTimeout(() => taskInputRef.current?.focus(), 40);
      onConsumeAutoFocusNewTask();
    }
  }, [autoFocusNewTask, onConsumeAutoFocusNewTask]);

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

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl sm:text-2xl font-semibold text-slate-900 dark:text-slate-100">
          Tasks
        </h1>
        <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
          Prioritize daily tasks, set due dates, and track what is done.
        </p>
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
          <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-800 p-10 text-center text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            No tasks in this view.
          </div>
        ) : (
          <div className="space-y-2 max-h-[540px] overflow-y-auto pr-1">
            {filteredTasks.map((task) => {
              const due = task.dueDate ? formatDueBadge(task.dueDate) : null;
              const priorityStyles: Record<TaskPriority, string> = {
                high: 'bg-rose-100 text-rose-700 dark:bg-rose-500/20 dark:text-rose-300',
                medium: 'bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300',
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
    </div>
  );
};
