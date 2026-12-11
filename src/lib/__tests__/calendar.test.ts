import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  formatEventTimeRange,
  getEventsInDateRange,
  getMonthGridDays,
  getWeekDays,
  shiftMonth,
  shiftWeek,
  sortEventsByTime,
} from '../calendar';
import {
  createStarterWorkspaceData,
  loadWorkspaceData,
  saveWorkspaceData,
} from '../storage';
import { CalendarView } from '../../components/CalendarView';
import type { CalendarEvent } from '../../types/workspace';

function makeEvent(overrides: Partial<CalendarEvent> = {}): CalendarEvent {
  return {
    id: 'ev_1',
    title: 'Sample Event',
    date: '2026-12-11',
    startTime: '09:00',
    endTime: '10:00',
    allDay: false,
    category: 'work',
    notes: 'Agenda details',
    createdAt: '2026-12-11T00:00:00.000Z',
    updatedAt: '2026-12-11T00:00:00.000Z',
    ...overrides,
  };
}

describe('Calendar Utilities', () => {
  it('builds a 42-cell month grid with accurate inCurrentMonth boundaries', () => {
    const cells = getMonthGridDays(2026, 11); // December 2026
    expect(cells).toHaveLength(42);

    const decDays = cells.filter((c) => c.inCurrentMonth);
    expect(decDays).toHaveLength(31);
    expect(decDays[0].dateKey).toBe('2026-12-01');
    expect(decDays[30].dateKey).toBe('2026-12-31');
  });

  it('computes 7-day week columns and shifts months and weeks cleanly', () => {
    const anchor = new Date(2026, 11, 11); // Fri Dec 11, 2026
    const week = getWeekDays(anchor);
    expect(week).toHaveLength(7);
    expect(week[0].dateKey).toBe('2026-12-06'); // Sunday
    expect(week[6].dateKey).toBe('2026-12-12'); // Saturday

    const nextWeek = getWeekDays(shiftWeek(anchor, 1));
    expect(nextWeek[0].dateKey).toBe('2026-12-13');

    const prevMonth = shiftMonth(anchor, -1);
    expect(prevMonth.getFullYear()).toBe(2026);
    expect(prevMonth.getMonth()).toBe(10); // November
  });

  it('sorts events by date, all-day priority, and startTime', () => {
    const eLate = makeEvent({ id: 'e1', title: 'Late', date: '2026-12-11', startTime: '15:00' });
    const eEarly = makeEvent({ id: 'e2', title: 'Early', date: '2026-12-11', startTime: '08:30' });
    const eAllDay = makeEvent({ id: 'e3', title: 'All Day', date: '2026-12-11', allDay: true, startTime: null });
    const eNextDay = makeEvent({ id: 'e4', title: 'Tomorrow', date: '2026-12-12', startTime: '07:00' });

    const sorted = sortEventsByTime([eLate, eNextDay, eEarly, eAllDay]);
    expect(sorted.map((e) => e.id)).toEqual(['e3', 'e2', 'e1', 'e4']);
  });

  it('filters events by date range and formats time ranges', () => {
    const e1 = makeEvent({ id: 'e1', date: '2026-12-09', startTime: '09:00', endTime: '10:30' });
    const e2 = makeEvent({ id: 'e2', date: '2026-12-11', allDay: true, startTime: null, endTime: null });
    const e3 = makeEvent({ id: 'e3', date: '2026-12-15', startTime: '14:00', endTime: null });

    expect(getEventsInDateRange([e1, e2, e3], '2026-12-10', '2026-12-12').map((e) => e.id)).toEqual(['e2']);
    expect(formatEventTimeRange(e1)).toBe('09:00 – 10:30');
    expect(formatEventTimeRange(e2)).toBe('All day');
    expect(formatEventTimeRange(e3)).toBe('14:00');
  });

  it('persists calendar events in localStorage via saveWorkspaceData and loadWorkspaceData', () => {
    localStorage.clear();
    const ws = createStarterWorkspaceData();
    const ev = makeEvent({ id: 'ev_persist', title: 'Persisted Meeting', category: 'meeting' });
    ws.events.push(ev);

    expect(saveWorkspaceData(ws)).toBe(true);

    const reloaded = loadWorkspaceData();
    expect(reloaded.events).toHaveLength(1);
    expect(reloaded.events[0].title).toBe('Persisted Meeting');
    expect(reloaded.events[0].category).toBe('meeting');
  });
});

describe('CalendarView UI', () => {
  beforeEach(() => {
    (globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  });

  it('renders Month, Week, and Agenda views and submits new/edited/deleted events', async () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    const onSaveEvent = vi.fn();
    const onDeleteEvent = vi.fn();
    const onConsumeAutoOpenNewEvent = vi.fn();

    const today = new Date();
    const yyyy = today.getFullYear();
    const mm = String(today.getMonth() + 1).padStart(2, '0');
    const dd = String(today.getDate()).padStart(2, '0');
    const todayKey = `${yyyy}-${mm}-${dd}`;

    const existingEvent = makeEvent({
      id: 'ev_ui_1',
      title: 'Design Sync',
      date: todayKey,
      category: 'meeting',
      notes: 'Discuss layout',
    });

    await act(async () => {
      root.render(
        React.createElement(CalendarView, {
          events: [existingEvent],
          autoOpenNewEvent: false,
          onConsumeAutoOpenNewEvent,
          onSaveEvent,
          onDeleteEvent,
        })
      );
    });

    expect(container.textContent).toContain('Design Sync');

    // Switch to Week view
    const weekBtn = Array.from(container.querySelectorAll('button')).find(
      (b) => b.textContent?.trim().toLowerCase() === 'week'
    );
    expect(weekBtn).toBeDefined();
    await act(async () => {
      weekBtn!.click();
    });
    expect(container.textContent).toContain('Design Sync');

    // Switch to Agenda view
    const agendaBtn = Array.from(container.querySelectorAll('button')).find(
      (b) => b.textContent?.trim().toLowerCase() === 'agenda'
    );
    expect(agendaBtn).toBeDefined();
    await act(async () => {
      agendaBtn!.click();
    });
    expect(container.textContent).toContain('All Scheduled Events');
    expect(container.textContent).toContain('Discuss layout');

    // Open New Event modal and submit
    const newEventBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('New Event')
    );
    expect(newEventBtn).toBeDefined();
    await act(async () => {
      newEventBtn!.click();
    });

    const titleInput = container.querySelector('#cal-event-title') as HTMLInputElement;
    expect(titleInput).not.toBeNull();
    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
      setter?.call(titleInput, 'Release Milestone');
      titleInput.dispatchEvent(new Event('input', { bubbles: true }));
    });

    const form = titleInput.closest('form')!;
    await act(async () => {
      form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    });

    expect(onSaveEvent).toHaveBeenCalledTimes(1);
    expect(onSaveEvent.mock.calls[0][0]).toMatchObject({
      title: 'Release Milestone',
      date: todayKey,
      category: 'work',
    });

    // Trigger Delete confirmation modal from Agenda view
    const deleteBtn = Array.from(container.querySelectorAll('button')).find(
      (b) => b.textContent?.trim() === 'Delete'
    );
    expect(deleteBtn).toBeDefined();
    await act(async () => {
      deleteBtn!.click();
    });

    const confirmDeleteBtn = Array.from(container.querySelectorAll('button')).filter(
      (b) => b.textContent?.trim() === 'Delete'
    );
    await act(async () => {
      confirmDeleteBtn[confirmDeleteBtn.length - 1].click();
    });
    expect(onDeleteEvent).toHaveBeenCalledWith('ev_ui_1');

    await act(async () => {
      root.unmount();
    });
    container.remove();
  });
});
