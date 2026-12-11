import type {
  DailyActivityLog,
  FinanceTransaction,
  FocusSessionStats,
  Folder,
  Habit,
  Note,
  Project,
  ProjectStatus,
  Task,
} from '../types/workspace';
import { calculateProjectProgress } from './projects';
import { calculateIncomeVsExpenseSeries, formatCurrency, getMonthKey } from './finance';
import { calculateHabitStreak, getTodayKey } from './storage';

export type AnalyticsRangeDays = 7 | 30 | 90;

export function getDateWindowKeys(
  days: AnalyticsRangeDays,
  referenceDate: Date = new Date()
): string[] {
  const keys: string[] = [];
  for (let offset = days - 1; offset >= 0; offset--) {
    const d = new Date(referenceDate);
    d.setHours(0, 0, 0, 0);
    d.setDate(d.getDate() - offset);
    keys.push(getTodayKey(d));
  }
  return keys;
}

export interface TaskAnalytics {
  totalTasks: number;
  completedTotal: number;
  activeTasks: number;
  completedInRange: number;
  completionRate: number;
  priorityBreakdown: { high: number; medium: number; low: number };
  dailyTrend: { dateKey: string; completed: number }[];
}

export function computeTaskAnalytics(tasks: Task[], windowKeys: string[]): TaskAnalytics {
  const windowSet = new Set(windowKeys);
  const completedByDay = new Map<string, number>();

  let completedTotal = 0;
  let completedInRange = 0;
  const priorityBreakdown = { high: 0, medium: 0, low: 0 };

  for (const task of tasks) {
    priorityBreakdown[task.priority] += 1;
    if (task.done) {
      completedTotal += 1;
      const dayKey = task.completedAt ? task.completedAt.slice(0, 10) : null;
      if (dayKey && windowSet.has(dayKey)) {
        completedInRange += 1;
        completedByDay.set(dayKey, (completedByDay.get(dayKey) ?? 0) + 1);
      }
    }
  }

  const totalTasks = tasks.length;
  const activeTasks = totalTasks - completedTotal;
  const completionRate = totalTasks > 0 ? Math.round((completedTotal / totalTasks) * 100) : 0;

  return {
    totalTasks,
    completedTotal,
    activeTasks,
    completedInRange,
    completionRate,
    priorityBreakdown,
    dailyTrend: windowKeys.map((dateKey) => ({
      dateKey,
      completed: completedByDay.get(dateKey) ?? 0,
    })),
  };
}

export interface HabitAnalyticsItem {
  id: string;
  name: string;
  emoji: string;
  completedInRange: number;
  ratePercent: number;
  streak: number;
}

export interface HabitAnalytics {
  totalHabits: number;
  averageCompletionRate: number;
  bestStreak: number;
  perHabit: HabitAnalyticsItem[];
  dailyTrend: { dateKey: string; completed: number }[];
}

export function computeHabitAnalytics(
  habits: Habit[],
  windowKeys: string[],
  referenceDate: Date = new Date()
): HabitAnalytics {
  const windowSet = new Set(windowKeys);
  const dailyCounts = new Map<string, number>();

  let totalCompletionsInRange = 0;
  let bestStreak = 0;

  const perHabit: HabitAnalyticsItem[] = habits.map((habit) => {
    let completedInRange = 0;
    for (const dateKey of habit.completedDates) {
      if (windowSet.has(dateKey)) {
        completedInRange += 1;
        totalCompletionsInRange += 1;
        dailyCounts.set(dateKey, (dailyCounts.get(dateKey) ?? 0) + 1);
      }
    }
    const streak = calculateHabitStreak(habit.completedDates, referenceDate);
    if (streak > bestStreak) bestStreak = streak;

    const ratePercent =
      windowKeys.length > 0 ? Math.round((completedInRange / windowKeys.length) * 100) : 0;

    return {
      id: habit.id,
      name: habit.name,
      emoji: habit.emoji,
      completedInRange,
      ratePercent,
      streak,
    };
  });

  const totalSlots = habits.length * windowKeys.length;
  const averageCompletionRate =
    totalSlots > 0 ? Math.round((totalCompletionsInRange / totalSlots) * 100) : 0;

  return {
    totalHabits: habits.length,
    averageCompletionRate,
    bestStreak,
    perHabit,
    dailyTrend: windowKeys.map((dateKey) => ({
      dateKey,
      completed: dailyCounts.get(dateKey) ?? 0,
    })),
  };
}

export interface HeatmapCell {
  dateKey: string;
  focusSessions: number;
  focusMinutes: number;
  tasksCompleted: number;
  habitsCompleted: number;
  activityScore: number;
  intensityLevel: 0 | 1 | 2 | 3 | 4;
}

export interface FocusAndHeatmapAnalytics {
  totalFocusSessions: number;
  totalFocusMinutes: number;
  activeDaysCount: number;
  cells: HeatmapCell[];
}

export function computeFocusAndHeatmap(
  activityHistory: Record<string, DailyActivityLog>,
  focusStats: FocusSessionStats,
  tasks: Task[],
  habits: Habit[],
  windowKeys: string[]
): FocusAndHeatmapAnalytics {
  const tasksDoneByDay = new Map<string, number>();
  for (const t of tasks) {
    if (t.done && t.completedAt) {
      const k = t.completedAt.slice(0, 10);
      tasksDoneByDay.set(k, (tasksDoneByDay.get(k) ?? 0) + 1);
    }
  }

  const habitsDoneByDay = new Map<string, number>();
  for (const h of habits) {
    for (const d of h.completedDates) {
      habitsDoneByDay.set(d, (habitsDoneByDay.get(d) ?? 0) + 1);
    }
  }

  let totalFocusSessions = 0;
  let totalFocusMinutes = 0;
  let activeDaysCount = 0;

  const cells: HeatmapCell[] = windowKeys.map((dateKey) => {
    const log = activityHistory[dateKey];
    const todaySessions = focusStats.date === dateKey ? focusStats.completedCount : 0;
    const focusSessions = Math.max(log?.focusSessions ?? 0, todaySessions);
    const focusMinutes = Math.max(log?.focusMinutes ?? 0, focusSessions * 25);
    const tasksCompleted = Math.max(log?.tasksCompleted ?? 0, tasksDoneByDay.get(dateKey) ?? 0);
    const habitsCompleted = Math.max(log?.habitsCompleted ?? 0, habitsDoneByDay.get(dateKey) ?? 0);

    totalFocusSessions += focusSessions;
    totalFocusMinutes += focusMinutes;

    const activityScore = focusSessions * 2 + tasksCompleted + habitsCompleted;
    if (activityScore > 0) activeDaysCount += 1;

    const intensityLevel: 0 | 1 | 2 | 3 | 4 =
      activityScore === 0
        ? 0
        : activityScore <= 2
          ? 1
          : activityScore <= 4
            ? 2
            : activityScore <= 7
              ? 3
              : 4;

    return {
      dateKey,
      focusSessions,
      focusMinutes,
      tasksCompleted,
      habitsCompleted,
      activityScore,
      intensityLevel,
    };
  });

  return {
    totalFocusSessions,
    totalFocusMinutes,
    activeDaysCount,
    cells,
  };
}

export interface ProjectAnalytics {
  totalProjects: number;
  statusCounts: Record<ProjectStatus, number>;
  averageProgressPercent: number;
  items: {
    id: string;
    name: string;
    emoji: string;
    status: ProjectStatus;
    percent: number;
    completedMilestones: number;
    totalMilestones: number;
  }[];
}

export function computeProjectAnalytics(projects: Project[]): ProjectAnalytics {
  const statusCounts: Record<ProjectStatus, number> = {
    active: 0,
    paused: 0,
    completed: 0,
    archived: 0,
  };

  let progressSum = 0;
  const items = projects.map((p) => {
    statusCounts[p.status] += 1;
    const prog = calculateProjectProgress(p.milestones);
    progressSum += prog.percent;
    return {
      id: p.id,
      name: p.name,
      emoji: p.emoji,
      status: p.status,
      percent: prog.percent,
      completedMilestones: prog.completed,
      totalMilestones: prog.total,
    };
  });

  return {
    totalProjects: projects.length,
    statusCounts,
    averageProgressPercent:
      projects.length > 0 ? Math.round(progressSum / projects.length) : 0,
    items,
  };
}

export interface NotesAnalytics {
  totalNotes: number;
  createdInRange: number;
  pinnedCount: number;
  byFolder: { folderId: string; name: string; emoji: string; count: number }[];
}

export function computeNotesAnalytics(
  notes: Note[],
  folders: Folder[],
  windowKeys: string[]
): NotesAnalytics {
  const windowSet = new Set(windowKeys);
  const countsByFolder = new Map<string, number>();

  let createdInRange = 0;
  let pinnedCount = 0;

  for (const note of notes) {
    if (note.pinned) pinnedCount += 1;
    if (note.createdAt && windowSet.has(note.createdAt.slice(0, 10))) {
      createdInRange += 1;
    }
    countsByFolder.set(note.folderId, (countsByFolder.get(note.folderId) ?? 0) + 1);
  }

  return {
    totalNotes: notes.length,
    createdInRange,
    pinnedCount,
    byFolder: folders
      .map((f) => ({
        folderId: f.id,
        name: f.name,
        emoji: f.emoji,
        count: countsByFolder.get(f.id) ?? 0,
      }))
      .sort((a, b) => b.count - a.count),
  };
}

export function buildProductivityInsights(params: {
  rangeDays: AnalyticsRangeDays;
  tasks: TaskAnalytics;
  habits: HabitAnalytics;
  focus: FocusAndHeatmapAnalytics;
  projects: ProjectAnalytics;
  notes: NotesAnalytics;
  transactions: FinanceTransaction[];
  currency: string;
}): string[] {
  const insights: string[] = [];
  const { rangeDays, tasks, habits, focus, projects, notes, transactions, currency } = params;

  if (tasks.totalTasks > 0) {
    insights.push(
      `Task completion is at ${tasks.completionRate}% overall (${tasks.completedInRange} completed in the last ${rangeDays} days).`
    );
  }

  if (habits.totalHabits > 0) {
    insights.push(
      `Habits averaged ${habits.averageCompletionRate}% completion over ${rangeDays} days, with a best streak of ${habits.bestStreak} day(s).`
    );
  }

  if (focus.totalFocusMinutes > 0) {
    insights.push(
      `Logged ${focus.totalFocusMinutes} focus minutes across ${focus.totalFocusSessions} Pomodoro session(s).`
    );
  }

  if (projects.totalProjects > 0) {
    insights.push(
      `Tracking ${projects.statusCounts.active} active project(s) with ${projects.averageProgressPercent}% average milestone progress.`
    );
  }

  if (notes.createdInRange > 0) {
    insights.push(
      `Captured ${notes.createdInRange} new memory note(s) in the last ${rangeDays} days (${notes.totalNotes} total).`
    );
  }

  const financeSeries = calculateIncomeVsExpenseSeries(transactions, getMonthKey(), 1);
  const currentMonth = financeSeries[0];
  if (currentMonth && (currentMonth.income > 0 || currentMonth.expense > 0)) {
    const net = currentMonth.income - currentMonth.expense;
    insights.push(
      `This month's cashflow: ${formatCurrency(currentMonth.income, currency)} income vs ${formatCurrency(currentMonth.expense, currency)} expenses (net ${formatCurrency(net, currency)}).`
    );
  }

  return insights;
}
