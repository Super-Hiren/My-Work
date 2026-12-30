import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  formatTaskDueWithTime,
  formatTime12h,
  getDueTaskReminders,
  getTaskReminderDate,
  isTaskReminderDue,
} from '../reminders';
import { TasksHabitsView } from '../../components/TasksHabitsView';
import {
  WORKSPACE_STORAGE_KEY,
  createStarterWorkspaceData,
  getTodayKey,
  loadWorkspaceData,
  saveWorkspaceData,
} from '../storage';
import { App } from '../../App';
import type { Task } from '../../types/workspace';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

function setInputValue(input: HTMLInputElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
  setter?.call(input, value);
  input.dispatchEvent(new Event('input', { bubbles: true }));
  input.dispatchEvent(new Event('change', { bubbles: true }));
}

function makeTask(overrides: Partial<Task> = {}): Task {
  return {
    id: 'task_1',
    title: 'Pay electricity bill',
    priority: 'high',
    dueDate: '2026-12-30',
    dueTime: '14:30',
    reminderEnabled: true,
    reminderNotifiedAt: null,
    done: false,
    createdAt: '2026-12-30T08:00:00.000Z',
    completedAt: null,
    ...overrides,
  };
}

describe('Task reminder helpers', () => {
  it('parses date and time into a local Date and defaults missing time to 09:00', () => {
    const dt = getTaskReminderDate(makeTask({ dueDate: '2026-12-30', dueTime: '18:45' }));
    expect(dt).not.toBeNull();
    expect(dt?.getFullYear()).toBe(2026);
    expect(dt?.getMonth()).toBe(11);
    expect(dt?.getDate()).toBe(30);
    expect(dt?.getHours()).toBe(18);
    expect(dt?.getMinutes()).toBe(45);

    const defaulted = getTaskReminderDate(makeTask({ dueDate: '2026-12-30', dueTime: null }));
    expect(defaulted?.getHours()).toBe(9);
    expect(defaulted?.getMinutes()).toBe(0);

    expect(getTaskReminderDate(makeTask({ dueDate: null }))).toBeNull();
    expect(getTaskReminderDate(makeTask({ dueDate: 'invalid' }))).toBeNull();
  });

  it('determines accurately when a task reminder is due', () => {
    const now = new Date(2026, 11, 30, 15, 0, 0, 0);

    expect(isTaskReminderDue(makeTask({ dueTime: '14:30' }), now)).toBe(true);
    expect(isTaskReminderDue(makeTask({ dueTime: '15:00' }), now)).toBe(true);
    expect(isTaskReminderDue(makeTask({ dueTime: '15:30' }), now)).toBe(false);
    expect(isTaskReminderDue(makeTask({ reminderEnabled: false }), now)).toBe(false);
    expect(isTaskReminderDue(makeTask({ done: true }), now)).toBe(false);
    expect(
      isTaskReminderDue(makeTask({ reminderNotifiedAt: '2026-12-30T09:00:00.000Z' }), now)
    ).toBe(false);
    expect(isTaskReminderDue(makeTask({ dueDate: null }), now)).toBe(false);

    const list = [
      makeTask({ id: 'due', dueTime: '14:00' }),
      makeTask({ id: 'future', dueTime: '17:00' }),
      makeTask({ id: 'done', dueTime: '13:00', done: true }),
    ];
    expect(getDueTaskReminders(list, now).map((t) => t.id)).toEqual(['due']);
  });

  it('formats 24-hour times into 12-hour labels and combines with due badge', () => {
    expect(formatTime12h('00:00')).toBe('12:00 AM');
    expect(formatTime12h('09:05')).toBe('9:05 AM');
    expect(formatTime12h('12:30')).toBe('12:30 PM');
    expect(formatTime12h('21:15')).toBe('9:15 PM');
    expect(formatTime12h(null)).toBe('');

    const combined = formatTaskDueWithTime(getTodayKey(), '16:45');
    expect(combined.text).toBe('Due today • 4:45 PM');
    expect(combined.isUrgent).toBe(true);
  });
});

describe('TasksHabitsView reminder UI', () => {
  let container: HTMLDivElement;
  let root: ReturnType<typeof createRoot>;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => {
      root.unmount();
    });
    container.remove();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('adds a task with date, time, and auto-enabled reminder', () => {
    const onAddTask = vi.fn();

    act(() => {
      root.render(
        React.createElement(TasksHabitsView, {
          tasks: [],
          autoFocusNewTask: false,
          onConsumeAutoFocusNewTask: () => {},
          onAddTask,
          onToggleTask: () => {},
          onDeleteTask: () => {},
          onClearCompletedTasks: () => {},
        })
      );
    });

    const titleInput = container.querySelector<HTMLInputElement>('input[placeholder="Add a task..."]');
    const dateInput = container.querySelector<HTMLInputElement>('input[aria-label="Due date"]');
    const timeInput = container.querySelector<HTMLInputElement>('input[aria-label="Reminder time"]');
    const form = container.querySelector('form');

    expect(titleInput && dateInput && timeInput && form).toBeTruthy();

    act(() => {
      setInputValue(titleInput!, 'Call CA regarding tax');
      setInputValue(dateInput!, '2026-12-31');
      setInputValue(timeInput!, '11:15');
    });

    expect(container.textContent).toContain('Reminder On');

    act(() => {
      form!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    });

    expect(onAddTask).toHaveBeenCalledWith(
      'Call CA regarding tax',
      'medium',
      '2026-12-31',
      '11:15',
      true
    );
  });

  it('opens edit modal and updates an existing task reminder', () => {
    const onUpdateTask = vi.fn();
    const task = makeTask({
      id: 'task_edit',
      title: 'Check portfolio',
      dueDate: '2026-12-31',
      dueTime: '09:30',
      reminderEnabled: false,
    });

    act(() => {
      root.render(
        React.createElement(TasksHabitsView, {
          tasks: [task],
          autoFocusNewTask: false,
          onConsumeAutoFocusNewTask: () => {},
          onAddTask: () => {},
          onUpdateTask,
          onToggleTask: () => {},
          onDeleteTask: () => {},
          onClearCompletedTasks: () => {},
        })
      );
    });

    const editBtn = container.querySelector<HTMLButtonElement>(
      'button[aria-label="Edit task Check portfolio"]'
    );
    expect(editBtn).toBeTruthy();

    act(() => {
      editBtn!.click();
    });

    const modalTime = container.querySelector<HTMLInputElement>(
      'input[aria-label="Edit reminder time"]'
    );
    expect(modalTime).toBeTruthy();

    act(() => {
      setInputValue(modalTime!, '15:45');
    });

    const saveBtn = Array.from(container.querySelectorAll<HTMLButtonElement>('button')).find(
      (b) => b.textContent?.trim() === 'Save Changes'
    );
    expect(saveBtn).toBeTruthy();

    act(() => {
      saveBtn!.click();
    });

    expect(onUpdateTask).toHaveBeenCalledWith('task_edit', {
      title: 'Check portfolio',
      priority: 'high',
      dueDate: '2026-12-31',
      dueTime: '15:45',
      reminderEnabled: true,
    });
  });

  it('shows Notifications On and Test button when permission is granted', () => {
    const onTestNotification = vi.fn();
    class MockNotification {
      static permission: NotificationPermission = 'granted';
      static requestPermission = vi.fn().mockResolvedValue('granted');
      onclick: (() => void) | null = null;
      close() {}
    }
    vi.stubGlobal('Notification', MockNotification);

    act(() => {
      root.render(
        React.createElement(TasksHabitsView, {
          tasks: [],
          autoFocusNewTask: false,
          onConsumeAutoFocusNewTask: () => {},
          onAddTask: () => {},
          onToggleTask: () => {},
          onDeleteTask: () => {},
          onClearCompletedTasks: () => {},
          onTestNotification,
        })
      );
    });

    expect(container.textContent).toContain('Notifications On');
    const testBtn = Array.from(container.querySelectorAll<HTMLButtonElement>('button')).find(
      (b) => b.textContent?.trim() === 'Test'
    );
    expect(testBtn).toBeTruthy();

    act(() => {
      testBtn!.click();
    });
    expect(onTestNotification).toHaveBeenCalledTimes(1);
  });
});

describe('App global task reminder scheduler', () => {
  let container: HTMLDivElement;
  let root: ReturnType<typeof createRoot>;

  beforeEach(() => {
    vi.stubEnv('VITE_SUPABASE_URL', '');
    vi.stubEnv('VITE_SUPABASE_ANON_KEY', '');
    localStorage.clear();
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => {
      root.unmount();
    });
    container.remove();
    localStorage.clear();
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it('fires browser notification once and stamps reminderNotifiedAt for a due task', () => {
    const notificationSpy = vi.fn();
    class MockNotification {
      static permission: NotificationPermission = 'granted';
      static requestPermission = vi.fn().mockResolvedValue('granted');
      onclick: (() => void) | null = null;
      constructor(title: string, options?: NotificationOptions) {
        notificationSpy(title, options);
      }
      close() {}
    }
    vi.stubGlobal('Notification', MockNotification);

    const starter = createStarterWorkspaceData();
    starter.tasks = [
      makeTask({
        id: 'due_now',
        title: 'Take medicine',
        dueDate: '2020-01-01',
        dueTime: '08:00',
        reminderEnabled: true,
        reminderNotifiedAt: null,
      }),
    ];
    saveWorkspaceData(starter);
    expect(localStorage.getItem(WORKSPACE_STORAGE_KEY)).toBeTruthy();

    act(() => {
      root.render(React.createElement(App));
    });

    expect(notificationSpy).toHaveBeenCalledTimes(1);
    expect(notificationSpy.mock.calls[0][0]).toBe('Task Reminder');
    expect(String(notificationSpy.mock.calls[0][1]?.body)).toContain('Take medicine');

    const saved = loadWorkspaceData();
    const updatedTask = saved.tasks.find((t) => t.id === 'due_now');
    expect(updatedTask?.reminderNotifiedAt).toBeTruthy();
    expect(container.textContent).toContain('Take medicine');
  });
});
