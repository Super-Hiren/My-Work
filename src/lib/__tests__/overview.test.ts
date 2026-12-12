import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { OverviewView } from '../../components/OverviewView';
import { createStarterWorkspaceData, getTodayKey } from '../storage';
import { getMonthKey } from '../finance';

describe('OverviewView Unified Personal OS Dashboard', () => {
  beforeEach(() => {
    (globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  });

  it('renders Calendar, Tasks, Active Projects, Finance, Files, Notes, Habits, Focus, and Quick Actions', async () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    const todayKey = getTodayKey();
    const monthKey = getMonthKey();
    const ws = createStarterWorkspaceData();
    ws.settings.userName = 'Hiren';
    ws.tasks[0].done = true; // 1 of 2 tasks done -> 50%
    ws.habits[0].completedDates = [todayKey]; // 1 of 2 habits -> 50%

    ws.events.push({
      id: 'ev_1',
      title: 'Team Standup',
      date: todayKey,
      startTime: '10:00',
      endTime: '10:30',
      allDay: false,
      category: 'meeting',
      notes: '',
      createdAt: '2026-12-12T00:00:00.000Z',
      updatedAt: '2026-12-12T00:00:00.000Z',
    });

    ws.projects.push({
      id: 'proj_1',
      name: 'Personal OS Upgrade',
      description: 'Unified dashboard',
      emoji: '🚀',
      color: 'indigo',
      status: 'active',
      targetDate: '2026-12-31',
      milestones: [
        { id: 'm1', title: 'Foundation', dueDate: null, done: true },
        { id: 'm2', title: 'Overview', dueDate: null, done: false },
      ],
      createdAt: '2026-12-01T00:00:00.000Z',
      updatedAt: '2026-12-12T00:00:00.000Z',
    });

    ws.transactions.push(
      {
        id: 'tx_1',
        type: 'income',
        amount: 4000,
        category: 'Salary',
        title: 'Salary',
        description: 'Salary',
        date: `${monthKey}-01`,
        recurring: false,
        createdAt: '2026-12-01T00:00:00.000Z',
      },
      {
        id: 'tx_2',
        type: 'expense',
        amount: 1000,
        category: 'Housing',
        title: 'Rent',
        description: 'Rent',
        date: `${monthKey}-05`,
        recurring: false,
        createdAt: '2026-12-05T00:00:00.000Z',
      }
    );

    ws.files.push({
      id: 'file_1',
      name: 'architecture.pdf',
      mimeType: 'application/pdf',
      size: 2048,
      tags: [],
      createdAt: '2026-12-12T00:00:00.000Z',
      updatedAt: '2026-12-12T00:00:00.000Z',
    });

    ws.focusStats = { date: todayKey, completedCount: 2 };

    const onQuickDump = vi.fn();
    const onToggleTask = vi.fn();
    const onToggleHabitToday = vi.fn();
    const onNavigate = vi.fn();
    const onOpenNote = vi.fn();
    const onQuickCreateEvent = vi.fn();
    const onQuickCreateTask = vi.fn();
    const onQuickCreateProject = vi.fn();
    const onQuickCreateTransaction = vi.fn();

    await act(async () => {
      root.render(
        React.createElement(OverviewView, {
          settings: ws.settings,
          folders: ws.folders,
          notes: ws.notes,
          tasks: ws.tasks,
          habits: ws.habits,
          events: ws.events,
          projects: ws.projects,
          transactions: ws.transactions,
          files: ws.files,
          focusStats: ws.focusStats,
          vaultConfigured: true,
          vaultUnlocked: false,
          onQuickDump,
          onToggleTask,
          onToggleHabitToday,
          onNavigate,
          onOpenNote,
          onQuickCreateEvent,
          onQuickCreateTask,
          onQuickCreateProject,
          onQuickCreateTransaction,
        })
      );
    });

    // Greeting, Brain Dump & Unified Data
    expect(container.textContent).toContain('Hiren');
    expect(container.textContent).toContain('Team Standup');
    expect(container.textContent).toContain('Personal OS Upgrade');
    expect(container.textContent).toContain('50% (1/2)');
    expect(container.textContent).toContain('$4,000');
    expect(container.textContent).toContain('$1,000');
    expect(container.textContent).toContain('$3,000');
    expect(container.textContent).toContain('architecture.pdf');
    expect(container.textContent).toContain('2 KB');
    expect(container.textContent).toContain('Welcome to MySpace OS');
    expect(container.textContent).toContain('2 focus session(s) • 50m today');

    // Quick Actions
    const clickByText = async (text: string) => {
      const btn = Array.from(container.querySelectorAll('button')).find((b) =>
        b.textContent?.includes(text)
      );
      expect(btn, `Button "${text}" should exist`).toBeDefined();
      await act(async () => {
        btn!.click();
      });
    };

    await clickByText('New Event');
    expect(onQuickCreateEvent).toHaveBeenCalledTimes(1);

    await clickByText('New Task');
    expect(onQuickCreateTask).toHaveBeenCalledTimes(1);

    await clickByText('New Project');
    expect(onQuickCreateProject).toHaveBeenCalledTimes(1);

    await clickByText('Log Transaction');
    expect(onQuickCreateTransaction).toHaveBeenCalledTimes(1);

    // Module Navigation Links
    await clickByText('Open Calendar');
    await clickByText('Open Finance');
    await clickByText('All Projects');
    await clickByText('All Tasks');
    await clickByText('Open Hub');
    await clickByText('Open Files');

    expect(onNavigate).toHaveBeenCalledWith('calendar');
    expect(onNavigate).toHaveBeenCalledWith('finance');
    expect(onNavigate).toHaveBeenCalledWith('projects');
    expect(onNavigate).toHaveBeenCalledWith('tasks');
    expect(onNavigate).toHaveBeenCalledWith('notes');
    expect(onNavigate).toHaveBeenCalledWith('files');

    // Quick Brain Dump
    const dumpInput = container.querySelector(
      'input[placeholder*="Quick Brain Dump"]'
    ) as HTMLInputElement;
    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
      setter?.call(dumpInput, 'Remember backup');
      dumpInput.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await act(async () => {
      dumpInput.closest('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    });
    expect(onQuickDump).toHaveBeenCalledWith('Remember backup', ws.folders[0].id);

    await act(async () => {
      root.unmount();
    });
    container.remove();
  });

  it('respects overviewWidgets customization toggles and renders useful empty states', async () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    const ws = createStarterWorkspaceData();
    ws.notes = [];
    ws.tasks = [];
    ws.habits = [];

    // Empty states when all widgets enabled but no data
    await act(async () => {
      root.render(
        React.createElement(OverviewView, {
          settings: ws.settings,
          folders: ws.folders,
          notes: [],
          tasks: [],
          habits: [],
          events: [],
          projects: [],
          transactions: [],
          files: [],
          focusStats: { date: getTodayKey(), completedCount: 0 },
          vaultConfigured: false,
          vaultUnlocked: false,
          onQuickDump: vi.fn(),
          onToggleTask: vi.fn(),
          onToggleHabitToday: vi.fn(),
          onNavigate: vi.fn(),
          onOpenNote: vi.fn(),
        })
      );
    });

    expect(container.textContent).toContain('No calendar events scheduled');
    expect(container.textContent).toContain('No active projects yet');
    expect(container.textContent).toContain('No files uploaded yet');

    // Turn off Finance and Projects widgets -> hidden from DOM
    ws.settings.overviewWidgets.financeSnapshot = false;
    ws.settings.overviewWidgets.activeProjects = false;

    await act(async () => {
      root.render(
        React.createElement(OverviewView, {
          settings: ws.settings,
          folders: ws.folders,
          notes: [],
          tasks: [],
          habits: [],
          events: [],
          projects: [],
          transactions: [],
          files: [],
          vaultConfigured: false,
          vaultUnlocked: false,
          onQuickDump: vi.fn(),
          onToggleTask: vi.fn(),
          onToggleHabitToday: vi.fn(),
          onNavigate: vi.fn(),
          onOpenNote: vi.fn(),
        })
      );
    });

    expect(container.textContent).not.toContain('Monthly Finance Summary');
    expect(container.textContent).not.toContain('Active Projects');

    // Turn off all widgets -> shows Customize Overview empty state
    Object.keys(ws.settings.overviewWidgets).forEach((k) => {
      (ws.settings.overviewWidgets as unknown as Record<string, boolean>)[k] = false;
    });

    const onNavigate = vi.fn();
    await act(async () => {
      root.render(
        React.createElement(OverviewView, {
          settings: ws.settings,
          folders: ws.folders,
          notes: [],
          tasks: [],
          habits: [],
          vaultConfigured: false,
          vaultUnlocked: false,
          onQuickDump: vi.fn(),
          onToggleTask: vi.fn(),
          onToggleHabitToday: vi.fn(),
          onNavigate,
          onOpenNote: vi.fn(),
        })
      );
    });

    expect(container.textContent).toContain('All Overview widgets are hidden');
    const customizeBtn = Array.from(container.querySelectorAll('button')).find(
      (b) => b.textContent?.trim() === 'Customize Overview'
    );
    await act(async () => {
      customizeBtn!.click();
    });
    expect(onNavigate).toHaveBeenCalledWith('settings');

    await act(async () => {
      root.unmount();
    });
    container.remove();
  });
});
