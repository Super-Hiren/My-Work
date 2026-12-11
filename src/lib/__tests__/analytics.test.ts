import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  buildProductivityInsights,
  computeFocusAndHeatmap,
  computeHabitAnalytics,
  computeNotesAnalytics,
  computeProjectAnalytics,
  computeTaskAnalytics,
  getDateWindowKeys,
} from '../analytics';
import { addDaysKey, createStarterWorkspaceData, getTodayKey } from '../storage';
import { AnalyticsView } from '../../components/AnalyticsView';
import type {
  DailyActivityLog,
  FinanceTransaction,
  Project,
  Task,
} from '../../types/workspace';

describe('Analytics Calculations', () => {
  it('generates exact 7, 30, and 90 day date windows ending at reference date', () => {
    const ref = new Date(2026, 11, 11);
    const w7 = getDateWindowKeys(7, ref);
    const w30 = getDateWindowKeys(30, ref);
    const w90 = getDateWindowKeys(90, ref);

    expect(w7).toHaveLength(7);
    expect(w7[0]).toBe('2026-12-05');
    expect(w7[6]).toBe('2026-12-11');
    expect(w30).toHaveLength(30);
    expect(w90).toHaveLength(90);
  });

  it('computes task, habit, focus/heatmap, project, and notes analytics accurately', () => {
    const ref = new Date(2026, 11, 11);
    const windowKeys = getDateWindowKeys(7, ref);
    const todayKey = getTodayKey(ref);
    const yesterdayKey = getTodayKey(new Date(2026, 11, 10));

    const tasks: Task[] = [
      {
        id: 't1',
        title: 'Task 1',
        priority: 'high',
        dueDate: null,
        done: true,
        createdAt: `${todayKey}T08:00:00.000Z`,
        completedAt: `${todayKey}T10:00:00.000Z`,
      },
      {
        id: 't2',
        title: 'Task 2',
        priority: 'medium',
        dueDate: null,
        done: false,
        createdAt: `${yesterdayKey}T08:00:00.000Z`,
        completedAt: null,
      },
    ];

    const taskStats = computeTaskAnalytics(tasks, windowKeys);
    expect(taskStats.totalTasks).toBe(2);
    expect(taskStats.completedTotal).toBe(1);
    expect(taskStats.activeTasks).toBe(1);
    expect(taskStats.completedInRange).toBe(1);
    expect(taskStats.completionRate).toBe(50);
    expect(taskStats.priorityBreakdown).toEqual({ high: 1, medium: 1, low: 0 });
    expect(taskStats.dailyTrend[6]).toEqual({ dateKey: todayKey, completed: 1 });

    const habits = [
      {
        id: 'h1',
        name: 'Read',
        emoji: '📚',
        completedDates: [yesterdayKey, todayKey],
        createdAt: '2026-12-01T00:00:00.000Z',
      },
    ];
    const habitStats = computeHabitAnalytics(habits, windowKeys, ref);
    expect(habitStats.bestStreak).toBe(2);
    expect(habitStats.averageCompletionRate).toBe(29); // 2 / 7 = 28.57 -> 29%

    const activityHistory: Record<string, DailyActivityLog> = {
      [yesterdayKey]: {
        date: yesterdayKey,
        focusSessions: 2,
        focusMinutes: 50,
        tasksCompleted: 0,
        habitsCompleted: 1,
      },
    };
    const focusStats = { date: todayKey, completedCount: 1 };
    const focusAndHeatmap = computeFocusAndHeatmap(
      activityHistory,
      focusStats,
      tasks,
      habits,
      windowKeys
    );
    expect(focusAndHeatmap.totalFocusSessions).toBe(3);
    expect(focusAndHeatmap.totalFocusMinutes).toBe(75);
    expect(focusAndHeatmap.activeDaysCount).toBe(2);
    expect(focusAndHeatmap.cells[5].intensityLevel).toBeGreaterThan(0);
    expect(focusAndHeatmap.cells[6].intensityLevel).toBeGreaterThan(0);

    const projects: Project[] = [
      {
        id: 'p1',
        name: 'Alpha',
        description: '',
        emoji: '🚀',
        color: 'indigo',
        status: 'active',
        targetDate: null,
        milestones: [
          { id: 'm1', title: 'M1', dueDate: null, done: true },
          { id: 'm2', title: 'M2', dueDate: null, done: false },
        ],
        createdAt: '2026-12-01T00:00:00.000Z',
        updatedAt: '2026-12-10T00:00:00.000Z',
      },
    ];
    const projStats = computeProjectAnalytics(projects);
    expect(projStats.averageProgressPercent).toBe(50);
    expect(projStats.statusCounts.active).toBe(1);

    const ws = createStarterWorkspaceData();
    const notesStats = computeNotesAnalytics(ws.notes, ws.folders, getDateWindowKeys(30));
    expect(notesStats.totalNotes).toBe(2);

    const insights = buildProductivityInsights({
      rangeDays: 7,
      tasks: taskStats,
      habits: habitStats,
      focus: focusAndHeatmap,
      projects: projStats,
      notes: notesStats,
      transactions: [],
      currency: '$',
    });
    expect(insights.length).toBeGreaterThanOrEqual(4);
  });
});

describe('AnalyticsView UI', () => {
  beforeEach(() => {
    (globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  });

  it('renders clear empty states when workspace has no data', async () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(
        React.createElement(AnalyticsView, {
          tasks: [],
          habits: [],
          notes: [],
          folders: [],
          projects: [],
          transactions: [],
          focusStats: { date: getTodayKey(), completedCount: 0 },
          activityHistory: {},
          currency: '$',
        })
      );
    });

    expect(container.textContent).toContain('No tasks found yet.');
    expect(container.textContent).toContain('No habits configured yet.');
    expect(container.textContent).toContain('No projects tracked yet.');
    expect(container.textContent).toContain('No transactions logged yet.');
    expect(container.textContent).toContain('No memory notes saved yet.');

    await act(async () => {
      root.unmount();
    });
    container.remove();
  });

  it('renders SVG charts and switches between 7, 30, and 90 day filters', async () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    const todayKey = getTodayKey();
    const tenDaysAgoKey = addDaysKey(-10);
    const ws = createStarterWorkspaceData();
    ws.tasks[0].done = true;
    ws.tasks[0].completedAt = `${tenDaysAgoKey}T12:00:00.000Z`;
    ws.habits[0].completedDates = [todayKey];
    ws.projects.push({
      id: 'p1',
      name: 'MySpace Analytics',
      description: '',
      emoji: '📊',
      color: 'indigo',
      status: 'active',
      targetDate: null,
      milestones: [{ id: 'm1', title: 'Charts', dueDate: null, done: true }],
      createdAt: '2026-12-01T00:00:00.000Z',
      updatedAt: '2026-12-10T00:00:00.000Z',
    });
    const transactions: FinanceTransaction[] = [
      {
        id: 'tx1',
        type: 'income',
        amount: 2500,
        category: 'Salary',
        title: 'Salary',
        description: 'Salary',
        date: todayKey,
        recurring: false,
        createdAt: '2026-12-10T00:00:00.000Z',
      },
    ];

    await act(async () => {
      root.render(
        React.createElement(AnalyticsView, {
          tasks: ws.tasks,
          habits: ws.habits,
          notes: ws.notes,
          folders: ws.folders,
          projects: ws.projects,
          transactions,
          focusStats: { date: todayKey, completedCount: 2 },
          activityHistory: {},
          currency: '$',
        })
      );
    });

    // Default 30 Days includes task completed 10 days ago
    expect(container.textContent).toContain('1 done in 30d');
    expect(container.textContent).toContain('50m');
    expect(container.querySelector('[aria-label="Workspace activity heatmap"]')).not.toBeNull();
    expect(container.querySelector('[aria-label="Daily focus minutes bar chart"]')).not.toBeNull();
    expect(container.querySelector('[aria-label="Task completion trend chart"]')).not.toBeNull();
    expect(container.querySelector('[aria-label="Habit completion trend chart"]')).not.toBeNull();
    expect(
      container.querySelector('[aria-label="Analytics monthly income versus expenses chart"]')
    ).not.toBeNull();

    // Switch to 7 Days -> 10-day-old task is outside 7-day window
    const btn7 = Array.from(container.querySelectorAll('button')).find(
      (b) => b.textContent?.trim() === '7 Days'
    );
    expect(btn7).toBeDefined();
    await act(async () => {
      btn7!.click();
    });
    expect(container.textContent).toContain('0 done in 7d');

    // Switch to 90 Days -> 10-day-old task is included again
    const btn90 = Array.from(container.querySelectorAll('button')).find(
      (b) => b.textContent?.trim() === '90 Days'
    );
    expect(btn90).toBeDefined();
    await act(async () => {
      btn90!.click();
    });
    expect(container.textContent).toContain('1 done in 90d');

    await act(async () => {
      root.unmount();
    });
    container.remove();
  });
});
