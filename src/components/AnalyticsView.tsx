import React, { useMemo, useState } from 'react';
import {
  Activity,
  BarChart3,
  BookOpen,
  CheckSquare,
  Flame,
  FolderKanban,
  Lightbulb,
  Timer,
  TrendingUp,
} from 'lucide-react';
import type {
  DailyActivityLog,
  FinanceTransaction,
  FocusSessionStats,
  Folder,
  Habit,
  Note,
  Project,
  Task,
} from '../types/workspace';
import {
  buildProductivityInsights,
  computeFocusAndHeatmap,
  computeHabitAnalytics,
  computeNotesAnalytics,
  computeProjectAnalytics,
  computeTaskAnalytics,
  getDateWindowKeys,
  type AnalyticsRangeDays,
} from '../lib/analytics';
import {
  calculateIncomeVsExpenseSeries,
  formatCurrency,
  getMonthKey,
} from '../lib/finance';

interface AnalyticsViewProps {
  tasks: Task[];
  habits: Habit[];
  notes: Note[];
  folders: Folder[];
  projects: Project[];
  transactions: FinanceTransaction[];
  focusStats: FocusSessionStats;
  activityHistory: Record<string, DailyActivityLog>;
  currency: string;
}

const RANGE_OPTIONS: AnalyticsRangeDays[] = [7, 30, 90];

export const AnalyticsView: React.FC<AnalyticsViewProps> = ({
  tasks,
  habits,
  notes,
  folders,
  projects,
  transactions,
  focusStats,
  activityHistory,
  currency,
}) => {
  const [rangeDays, setRangeDays] = useState<AnalyticsRangeDays>(30);

  const windowKeys = useMemo(() => getDateWindowKeys(rangeDays), [rangeDays]);

  const taskStats = useMemo(
    () => computeTaskAnalytics(tasks, windowKeys),
    [tasks, windowKeys]
  );

  const habitStats = useMemo(
    () => computeHabitAnalytics(habits, windowKeys),
    [habits, windowKeys]
  );

  const focusAndHeatmap = useMemo(
    () => computeFocusAndHeatmap(activityHistory, focusStats, tasks, habits, windowKeys),
    [activityHistory, focusStats, tasks, habits, windowKeys]
  );

  const projectStats = useMemo(() => computeProjectAnalytics(projects), [projects]);

  const notesStats = useMemo(
    () => computeNotesAnalytics(notes, folders, windowKeys),
    [notes, folders, windowKeys]
  );

  const financeMonthsCount = rangeDays === 7 ? 3 : rangeDays === 30 ? 6 : 6;
  const financeSeries = useMemo(
    () => calculateIncomeVsExpenseSeries(transactions, getMonthKey(), financeMonthsCount),
    [transactions, financeMonthsCount]
  );
  const hasFinanceData = useMemo(
    () => financeSeries.some((p) => p.income > 0 || p.expense > 0),
    [financeSeries]
  );
  const maxFinanceVal = useMemo(() => {
    const m = financeSeries.reduce((acc, p) => Math.max(acc, p.income, p.expense), 0);
    return m > 0 ? m : 100;
  }, [financeSeries]);

  const insights = useMemo(
    () =>
      buildProductivityInsights({
        rangeDays,
        tasks: taskStats,
        habits: habitStats,
        focus: focusAndHeatmap,
        projects: projectStats,
        notes: notesStats,
        transactions,
        currency,
      }),
    [rangeDays, taskStats, habitStats, focusAndHeatmap, projectStats, notesStats, transactions, currency]
  );

  const maxTaskDaily = useMemo(
    () => Math.max(1, ...taskStats.dailyTrend.map((d) => d.completed)),
    [taskStats.dailyTrend]
  );

  const maxHabitDaily = useMemo(
    () => Math.max(1, ...habitStats.dailyTrend.map((d) => d.completed)),
    [habitStats.dailyTrend]
  );

  const maxFocusDaily = useMemo(
    () => Math.max(25, ...focusAndHeatmap.cells.map((c) => c.focusMinutes)),
    [focusAndHeatmap.cells]
  );

  const heatmapBgClass = (level: 0 | 1 | 2 | 3 | 4): string => {
    if (level === 0) return 'bg-slate-100 dark:bg-slate-800/80';
    if (level === 1) return 'bg-emerald-200 dark:bg-emerald-900/60';
    if (level === 2) return 'bg-emerald-400 dark:bg-emerald-700';
    if (level === 3) return 'bg-emerald-500 dark:bg-emerald-500';
    return 'bg-emerald-600 dark:bg-emerald-400';
  };

  return (
    <div className="space-y-6">
      {/* Header & Date Filter */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-semibold text-slate-900 dark:text-slate-100">
            Analytics Dashboard
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            Unified offline insights across tasks, habits, focus sessions, projects, notes, and finance.
          </p>
        </div>

        <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800 self-start sm:self-auto">
          {RANGE_OPTIONS.map((days) => (
            <button
              key={days}
              type="button"
              onClick={() => setRangeDays(days)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                rangeDays === days
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              {days} Days
            </button>
          ))}
        </div>
      </div>

      {/* Top KPI Cards */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 mb-2">
            <span className="text-xs font-medium">Task Completion</span>
            <CheckSquare className="w-4 h-4 accent-text" />
          </div>
          <div className="text-2xl font-semibold text-slate-900 dark:text-slate-100">
            {taskStats.completionRate}%
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {taskStats.completedInRange} done in {rangeDays}d • {taskStats.activeTasks} active
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 mb-2">
            <span className="text-xs font-medium">Habit Rate</span>
            <Flame className="w-4 h-4 text-amber-500" />
          </div>
          <div className="text-2xl font-semibold text-slate-900 dark:text-slate-100">
            {habitStats.averageCompletionRate}%
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Best streak: {habitStats.bestStreak}d
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 mb-2">
            <span className="text-xs font-medium">Focus Minutes</span>
            <Timer className="w-4 h-4 accent-text" />
          </div>
          <div className="text-2xl font-semibold text-slate-900 dark:text-slate-100">
            {focusAndHeatmap.totalFocusMinutes}m
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {focusAndHeatmap.totalFocusSessions} sessions • {focusAndHeatmap.activeDaysCount} active days
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 mb-2">
            <span className="text-xs font-medium">Notes Created</span>
            <BookOpen className="w-4 h-4 accent-text" />
          </div>
          <div className="text-2xl font-semibold text-slate-900 dark:text-slate-100">
            {notesStats.createdInRange}
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {notesStats.totalNotes} total • {notesStats.pinnedCount} pinned
          </div>
        </div>
      </section>

      {/* Activity Heatmap + Daily Focus Minutes */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-6 rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Activity className="w-4 h-4 text-emerald-500" />
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Activity Heatmap ({rangeDays} Days)
              </h2>
            </div>
            <span className="text-xs text-slate-400">
              {focusAndHeatmap.activeDaysCount} active days
            </span>
          </div>

          {focusAndHeatmap.activeDaysCount === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-800 p-8 text-center text-xs text-slate-500 dark:text-slate-400">
              No recorded tasks, habits, or focus sessions in the last {rangeDays} days yet.
            </div>
          ) : (
            <div className="space-y-3">
              <div
                className="flex flex-wrap gap-1.5"
                role="grid"
                aria-label="Workspace activity heatmap"
              >
                {focusAndHeatmap.cells.map((cell) => (
                  <div
                    key={cell.dateKey}
                    title={`${cell.dateKey}: ${cell.focusMinutes}m focus, ${cell.tasksCompleted} tasks, ${cell.habitsCompleted} habits`}
                    className={`w-4 h-4 sm:w-4.5 sm:h-4.5 rounded-xs transition-colors ${heatmapBgClass(cell.intensityLevel)}`}
                  />
                ))}
              </div>
              <div className="flex items-center justify-end gap-1.5 text-[11px] text-slate-400">
                <span>Less</span>
                {([0, 1, 2, 3, 4] as const).map((lvl) => (
                  <span key={lvl} className={`w-3 h-3 rounded-xs ${heatmapBgClass(lvl)}`} />
                ))}
                <span>More</span>
              </div>
            </div>
          )}
        </section>

        <section className="lg:col-span-6 rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Timer className="w-4 h-4 accent-text" />
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Daily Focus Minutes
              </h2>
            </div>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              {focusAndHeatmap.totalFocusMinutes} min total
            </span>
          </div>

          {focusAndHeatmap.totalFocusMinutes === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-800 p-8 text-center text-xs text-slate-500 dark:text-slate-400">
              Complete a Pomodoro focus session in Tasks &amp; Habits to track daily focus minutes.
            </div>
          ) : (
            <svg
              viewBox="0 0 420 130"
              className="w-full h-36"
              role="img"
              aria-label="Daily focus minutes bar chart"
            >
              <line
                x1="10"
                y1="112"
                x2="410"
                y2="112"
                stroke="currentColor"
                className="text-slate-200 dark:text-slate-700"
              />
              {focusAndHeatmap.cells.map((cell, idx) => {
                const slot = 400 / focusAndHeatmap.cells.length;
                const barW = Math.max(2, slot * 0.72);
                const h =
                  cell.focusMinutes > 0
                    ? Math.max(4, (cell.focusMinutes / maxFocusDaily) * 96)
                    : 0;
                return (
                  <rect
                    key={cell.dateKey}
                    x={10 + idx * slot + (slot - barW) / 2}
                    y={112 - h}
                    width={barW}
                    height={h}
                    rx="2"
                    fill="var(--accent-primary)"
                  >
                    <title>{`${cell.dateKey}: ${cell.focusMinutes}m`}</title>
                  </rect>
                );
              })}
            </svg>
          )}
        </section>
      </div>

      {/* Tasks & Habits Trends */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-6 rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <BarChart3 className="w-4 h-4 accent-text" />
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Task Completion Trend
              </h2>
            </div>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              {taskStats.completedTotal}/{taskStats.totalTasks} completed
            </span>
          </div>

          {taskStats.totalTasks === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-800 p-8 text-center text-xs text-slate-500 dark:text-slate-400">
              No tasks found yet. Add tasks to see priority breakdown and completion trends.
            </div>
          ) : (
            <div className="space-y-4">
              <svg
                viewBox="0 0 420 120"
                className="w-full h-32"
                role="img"
                aria-label="Task completion trend chart"
              >
                <line
                  x1="10"
                  y1="104"
                  x2="410"
                  y2="104"
                  stroke="currentColor"
                  className="text-slate-200 dark:text-slate-700"
                />
                {taskStats.dailyTrend.map((pt, idx) => {
                  const slot = 400 / taskStats.dailyTrend.length;
                  const barW = Math.max(2, slot * 0.72);
                  const h =
                    pt.completed > 0 ? Math.max(4, (pt.completed / maxTaskDaily) * 88) : 0;
                  return (
                    <rect
                      key={pt.dateKey}
                      x={10 + idx * slot + (slot - barW) / 2}
                      y={104 - h}
                      width={barW}
                      height={h}
                      rx="2"
                      fill="#10b981"
                    >
                      <title>{`${pt.dateKey}: ${pt.completed} task(s) completed`}</title>
                    </rect>
                  );
                })}
              </svg>

              <div className="grid grid-cols-3 gap-2 text-center text-xs">
                <div className="rounded-xl bg-rose-50 dark:bg-rose-500/10 p-2 text-rose-700 dark:text-rose-300">
                  <div className="font-semibold">{taskStats.priorityBreakdown.high}</div>
                  <div>High</div>
                </div>
                <div className="rounded-xl bg-amber-50 dark:bg-amber-500/10 p-2 text-amber-800 dark:text-amber-300">
                  <div className="font-semibold">{taskStats.priorityBreakdown.medium}</div>
                  <div>Medium</div>
                </div>
                <div className="rounded-xl bg-slate-100 dark:bg-slate-800 p-2 text-slate-600 dark:text-slate-300">
                  <div className="font-semibold">{taskStats.priorityBreakdown.low}</div>
                  <div>Low</div>
                </div>
              </div>
            </div>
          )}
        </section>

        <section className="lg:col-span-6 rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Flame className="w-4 h-4 text-amber-500" />
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Habit Consistency &amp; Streaks
              </h2>
            </div>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              {habitStats.averageCompletionRate}% avg
            </span>
          </div>

          {habitStats.totalHabits === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-800 p-8 text-center text-xs text-slate-500 dark:text-slate-400">
              No habits configured yet. Add daily habits to measure consistency and streak trends.
            </div>
          ) : (
            <div className="space-y-3">
              <svg
                viewBox="0 0 420 96"
                className="w-full h-24"
                role="img"
                aria-label="Habit completion trend chart"
              >
                <line
                  x1="10"
                  y1="82"
                  x2="410"
                  y2="82"
                  stroke="currentColor"
                  className="text-slate-200 dark:text-slate-700"
                />
                {habitStats.dailyTrend.map((pt, idx) => {
                  const slot = 400 / habitStats.dailyTrend.length;
                  const barW = Math.max(2, slot * 0.72);
                  const h =
                    pt.completed > 0 ? Math.max(4, (pt.completed / maxHabitDaily) * 68) : 0;
                  return (
                    <rect
                      key={pt.dateKey}
                      x={10 + idx * slot + (slot - barW) / 2}
                      y={82 - h}
                      width={barW}
                      height={h}
                      rx="2"
                      fill="#f59e0b"
                    >
                      <title>{`${pt.dateKey}: ${pt.completed} habit(s)`}</title>
                    </rect>
                  );
                })}
              </svg>

              <div className="space-y-2 max-h-36 overflow-y-auto pr-1">
                {habitStats.perHabit.map((h) => (
                  <div key={h.id} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-slate-700 dark:text-slate-200 truncate">
                        {h.emoji} {h.name}
                      </span>
                      <span className="text-slate-500 dark:text-slate-400 shrink-0 ml-2">
                        {h.ratePercent}% • 🔥 {h.streak}d
                      </span>
                    </div>
                    <div className="w-full h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-amber-500"
                        style={{ width: `${h.ratePercent}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Projects Progress & Monthly Finance */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-6 rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <FolderKanban className="w-4 h-4 accent-text" />
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Project Progress &amp; Status
              </h2>
            </div>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              {projectStats.averageProgressPercent}% avg progress
            </span>
          </div>

          {projectStats.totalProjects === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-800 p-8 text-center text-xs text-slate-500 dark:text-slate-400">
              No projects tracked yet. Create a project with milestones to monitor progress here.
            </div>
          ) : (
            <div className="space-y-4">
              <div className="grid grid-cols-3 gap-2 text-center text-xs">
                <div className="rounded-xl bg-emerald-50 dark:bg-emerald-500/10 p-2 text-emerald-700 dark:text-emerald-300">
                  <div className="font-semibold">{projectStats.statusCounts.active}</div>
                  <div>Active</div>
                </div>
                <div className="rounded-xl bg-amber-50 dark:bg-amber-500/10 p-2 text-amber-800 dark:text-amber-300">
                  <div className="font-semibold">{projectStats.statusCounts.paused}</div>
                  <div>Paused</div>
                </div>
                <div className="rounded-xl bg-indigo-50 dark:bg-indigo-500/10 p-2 text-indigo-700 dark:text-indigo-300">
                  <div className="font-semibold">{projectStats.statusCounts.completed}</div>
                  <div>Completed</div>
                </div>
              </div>

              <div className="space-y-2.5 max-h-40 overflow-y-auto pr-1">
                {projectStats.items.map((proj) => (
                  <div key={proj.id} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-slate-800 dark:text-slate-200 truncate">
                        {proj.emoji} {proj.name}
                      </span>
                      <span className="text-slate-500 dark:text-slate-400 shrink-0 ml-2">
                        {proj.percent}% ({proj.completedMilestones}/{proj.totalMilestones})
                      </span>
                    </div>
                    <div className="w-full h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div
                        className="h-full rounded-full accent-bg"
                        style={{ width: `${proj.percent}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>

        <section className="lg:col-span-6 rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <TrendingUp className="w-4 h-4 accent-text" />
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Monthly Income vs Expenses
              </h2>
            </div>
            <div className="flex items-center gap-3 text-xs text-slate-400">
              <span className="inline-flex items-center gap-1">
                <span className="w-2 h-2 rounded-xs bg-emerald-500" /> Income
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-2 h-2 rounded-xs bg-rose-500" /> Expenses
              </span>
            </div>
          </div>

          {!hasFinanceData ? (
            <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-800 p-8 text-center text-xs text-slate-500 dark:text-slate-400">
              No transactions logged yet. Record income or expenses in Finance Tracker to see monthly cashflow trends.
            </div>
          ) : (
            <svg
              viewBox="0 0 420 165"
              className="w-full h-44"
              role="img"
              aria-label="Analytics monthly income versus expenses chart"
            >
              <line
                x1="20"
                y1="132"
                x2="400"
                y2="132"
                stroke="currentColor"
                className="text-slate-200 dark:text-slate-700"
              />
              {financeSeries.map((pt, idx) => {
                const groupW = 380 / financeSeries.length;
                const centerX = 20 + idx * groupW + groupW / 2;
                const barW = 14;
                const incH = pt.income > 0 ? Math.max(4, (pt.income / maxFinanceVal) * 108) : 0;
                const expH = pt.expense > 0 ? Math.max(4, (pt.expense / maxFinanceVal) * 108) : 0;
                return (
                  <g key={pt.monthKey}>
                    <rect
                      x={centerX - barW - 2}
                      y={132 - incH}
                      width={barW}
                      height={incH}
                      rx="3"
                      fill="#10b981"
                    >
                      <title>{`${pt.label} Income: ${formatCurrency(pt.income, currency)}`}</title>
                    </rect>
                    <rect
                      x={centerX + 2}
                      y={132 - expH}
                      width={barW}
                      height={expH}
                      rx="3"
                      fill="#f43f5e"
                    >
                      <title>{`${pt.label} Expenses: ${formatCurrency(pt.expense, currency)}`}</title>
                    </rect>
                    <text
                      x={centerX}
                      y="152"
                      textAnchor="middle"
                      fontSize="11"
                      className="fill-current text-slate-400"
                    >
                      {pt.label}
                    </text>
                  </g>
                );
              })}
            </svg>
          )}
        </section>
      </div>

      {/* Notes Distribution & Productivity Insights */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-5 rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs space-y-3">
          <div className="flex items-center gap-2">
            <BookOpen className="w-4 h-4 accent-text" />
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Notes by Folder
            </h2>
          </div>

          {notesStats.totalNotes === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-800 p-6 text-center text-xs text-slate-500 dark:text-slate-400">
              No memory notes saved yet.
            </div>
          ) : (
            <div className="space-y-2">
              {notesStats.byFolder.map((f) => {
                const pct =
                  notesStats.totalNotes > 0
                    ? Math.round((f.count / notesStats.totalNotes) * 100)
                    : 0;
                return (
                  <div key={f.folderId} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-700 dark:text-slate-200 font-medium truncate">
                        {f.emoji} {f.name}
                      </span>
                      <span className="text-slate-500 dark:text-slate-400">
                        {f.count} ({pct}%)
                      </span>
                    </div>
                    <div className="w-full h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div className="h-full rounded-full accent-bg" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <section className="lg:col-span-7 rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs space-y-3">
          <div className="flex items-center gap-2">
            <Lightbulb className="w-4 h-4 text-amber-500" />
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Productivity Insights
            </h2>
          </div>

          {insights.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-800 p-6 text-center text-xs text-slate-500 dark:text-slate-400">
              Start completing tasks, checking in habits, or logging transactions to generate workspace insights.
            </div>
          ) : (
            <ul className="space-y-2">
              {insights.map((line, idx) => (
                <li
                  key={idx}
                  className="flex items-start gap-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/40 px-3.5 py-2.5 text-xs sm:text-sm text-slate-700 dark:text-slate-200"
                >
                  <span className="w-1.5 h-1.5 rounded-full accent-bg mt-2 shrink-0" />
                  <span>{line}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
};
