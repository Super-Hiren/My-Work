import type { CalendarEvent, CalendarEventCategory } from '../types/workspace';
import { getTodayKey } from './storage';

export type CalendarDisplayMode = 'month' | 'week' | 'agenda';

export interface CalendarCategoryMeta {
  id: CalendarEventCategory;
  label: string;
  badgeClass: string;
  dotClass: string;
}

export const CALENDAR_CATEGORIES: CalendarCategoryMeta[] = [
  {
    id: 'work',
    label: 'Work',
    badgeClass: 'bg-indigo-100 text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-300',
    dotClass: 'bg-indigo-500',
  },
  {
    id: 'personal',
    label: 'Personal',
    badgeClass: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300',
    dotClass: 'bg-emerald-500',
  },
  {
    id: 'meeting',
    label: 'Meeting',
    badgeClass: 'bg-cyan-100 text-cyan-700 dark:bg-cyan-500/20 dark:text-cyan-300',
    dotClass: 'bg-cyan-500',
  },
  {
    id: 'deadline',
    label: 'Deadline',
    badgeClass: 'bg-rose-100 text-rose-700 dark:bg-rose-500/20 dark:text-rose-300',
    dotClass: 'bg-rose-500',
  },
  {
    id: 'reminder',
    label: 'Reminder',
    badgeClass: 'bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300',
    dotClass: 'bg-amber-500',
  },
];

export function getCategoryMeta(category: CalendarEventCategory): CalendarCategoryMeta {
  return CALENDAR_CATEGORIES.find((c) => c.id === category) ?? CALENDAR_CATEGORIES[0];
}

export function parseDateKey(dateKey: string): Date {
  const [y, m, d] = dateKey.split('-').map(Number);
  if (!y || !m || !d) return new Date();
  const date = new Date(y, m - 1, d);
  date.setHours(0, 0, 0, 0);
  return date;
}

export function formatMonthYear(date: Date): string {
  return date.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
}

export function formatFullDateLabel(dateKey: string): string {
  const date = parseDateKey(dateKey);
  return date.toLocaleDateString(undefined, {
    weekday: 'long',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function shiftMonth(anchorDate: Date, deltaMonths: number): Date {
  return new Date(anchorDate.getFullYear(), anchorDate.getMonth() + deltaMonths, 1);
}

export function shiftWeek(anchorDate: Date, deltaWeeks: number): Date {
  const next = new Date(anchorDate);
  next.setHours(0, 0, 0, 0);
  next.setDate(next.getDate() + deltaWeeks * 7);
  return next;
}

export interface MonthGridCell {
  dateKey: string;
  dayNumber: number;
  inCurrentMonth: boolean;
}

export function getMonthGridDays(year: number, monthIndex: number): MonthGridCell[] {
  const firstOfMonth = new Date(year, monthIndex, 1);
  const startWeekday = firstOfMonth.getDay(); // 0 = Sun
  const gridStart = new Date(year, monthIndex, 1 - startWeekday);

  const cells: MonthGridCell[] = [];
  for (let i = 0; i < 42; i++) {
    const cellDate = new Date(
      gridStart.getFullYear(),
      gridStart.getMonth(),
      gridStart.getDate() + i
    );
    cells.push({
      dateKey: getTodayKey(cellDate),
      dayNumber: cellDate.getDate(),
      inCurrentMonth: cellDate.getMonth() === monthIndex,
    });
  }
  return cells;
}

export interface WeekDayColumn {
  dateKey: string;
  dayShort: string;
  dayNumber: number;
  monthShort: string;
}

export function getWeekDays(anchorDate: Date): WeekDayColumn[] {
  const d = new Date(anchorDate);
  d.setHours(0, 0, 0, 0);
  const weekday = d.getDay(); // 0 = Sun
  const sunday = new Date(d.getFullYear(), d.getMonth(), d.getDate() - weekday);

  const days: WeekDayColumn[] = [];
  for (let i = 0; i < 7; i++) {
    const cur = new Date(sunday.getFullYear(), sunday.getMonth(), sunday.getDate() + i);
    days.push({
      dateKey: getTodayKey(cur),
      dayShort: cur.toLocaleDateString(undefined, { weekday: 'short' }),
      dayNumber: cur.getDate(),
      monthShort: cur.toLocaleDateString(undefined, { month: 'short' }),
    });
  }
  return days;
}

export function sortEventsByTime(events: CalendarEvent[]): CalendarEvent[] {
  return [...events].sort((a, b) => {
    if (a.date !== b.date) return a.date.localeCompare(b.date);
    if (a.allDay !== b.allDay) return a.allDay ? -1 : 1;
    const tA = a.startTime ?? '';
    const tB = b.startTime ?? '';
    if (tA !== tB) return tA.localeCompare(tB);
    return a.title.localeCompare(b.title);
  });
}

export function getEventsInDateRange(
  events: CalendarEvent[],
  startDateKey: string,
  endDateKey: string
): CalendarEvent[] {
  return sortEventsByTime(
    events.filter((ev) => ev.date >= startDateKey && ev.date <= endDateKey)
  );
}

export function formatEventTimeRange(event: CalendarEvent): string {
  if (event.allDay || !event.startTime) return 'All day';
  if (event.endTime) return `${event.startTime} – ${event.endTime}`;
  return event.startTime;
}
