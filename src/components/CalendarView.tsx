import React, { useEffect, useMemo, useState } from 'react';
import {
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Clock,
  Edit3,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import type { CalendarEvent, CalendarEventCategory } from '../types/workspace';
import {
  CALENDAR_CATEGORIES,
  formatEventTimeRange,
  formatFullDateLabel,
  formatMonthYear,
  getCategoryMeta,
  getMonthGridDays,
  getWeekDays,
  parseDateKey,
  shiftMonth,
  shiftWeek,
  sortEventsByTime,
  type CalendarDisplayMode,
} from '../lib/calendar';
import { getTodayKey } from '../lib/storage';
import { Modal } from './Modal';

export type CalendarEventInput = Omit<CalendarEvent, 'id' | 'createdAt' | 'updatedAt'> & {
  id?: string;
};

interface CalendarViewProps {
  events: CalendarEvent[];
  autoOpenNewEvent: boolean;
  onConsumeAutoOpenNewEvent: () => void;
  onSaveEvent: (event: CalendarEventInput) => void;
  onDeleteEvent: (eventId: string) => void;
}

const WEEKDAY_HEADERS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export const CalendarView: React.FC<CalendarViewProps> = ({
  events,
  autoOpenNewEvent,
  onConsumeAutoOpenNewEvent,
  onSaveEvent,
  onDeleteEvent,
}) => {
  const todayKey = getTodayKey();

  const [displayMode, setDisplayMode] = useState<CalendarDisplayMode>('month');
  const [anchorDate, setAnchorDate] = useState<Date>(() => {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    return d;
  });
  const [selectedDateKey, setSelectedDateKey] = useState<string>(todayKey);
  const [categoryFilter, setCategoryFilter] = useState<CalendarEventCategory | 'all'>('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Event modal state
  const [eventModalOpen, setEventModalOpen] = useState(false);
  const [editingEventId, setEditingEventId] = useState<string | null>(null);
  const [formTitle, setFormTitle] = useState('');
  const [formDate, setFormDate] = useState(todayKey);
  const [formAllDay, setFormAllDay] = useState(false);
  const [formStartTime, setFormStartTime] = useState('09:00');
  const [formEndTime, setFormEndTime] = useState('10:00');
  const [formCategory, setFormCategory] = useState<CalendarEventCategory>('work');
  const [formDescription, setFormDescription] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  // Delete confirmation modal
  const [confirmDeleteEvent, setConfirmDeleteEvent] = useState<CalendarEvent | null>(null);

  const openNewEventModal = (dateKey: string = selectedDateKey) => {
    setEditingEventId(null);
    setFormTitle('');
    setFormDate(dateKey || todayKey);
    setFormAllDay(false);
    setFormStartTime('09:00');
    setFormEndTime('10:00');
    setFormCategory(categoryFilter === 'all' ? 'work' : categoryFilter);
    setFormDescription('');
    setFormError(null);
    setEventModalOpen(true);
  };

  const openEditEventModal = (ev: CalendarEvent) => {
    setEditingEventId(ev.id);
    setFormTitle(ev.title);
    setFormDate(ev.date);
    setFormAllDay(ev.allDay);
    setFormStartTime(ev.startTime ?? '09:00');
    setFormEndTime(ev.endTime ?? '');
    setFormCategory(ev.category);
    setFormDescription(ev.notes);
    setFormError(null);
    setEventModalOpen(true);
  };

  useEffect(() => {
    if (autoOpenNewEvent) {
      openNewEventModal(selectedDateKey);
      onConsumeAutoOpenNewEvent();
    }
  }, [autoOpenNewEvent]);

  const filteredEvents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return sortEventsByTime(
      events.filter((ev) => {
        if (categoryFilter !== 'all' && ev.category !== categoryFilter) return false;
        if (!q) return true;
        return (
          ev.title.toLowerCase().includes(q) ||
          ev.notes.toLowerCase().includes(q) ||
          ev.category.toLowerCase().includes(q)
        );
      })
    );
  }, [events, categoryFilter, searchQuery]);

  const eventsByDate = useMemo(() => {
    const map = new Map<string, CalendarEvent[]>();
    filteredEvents.forEach((ev) => {
      const list = map.get(ev.date) ?? [];
      list.push(ev);
      map.set(ev.date, list);
    });
    return map;
  }, [filteredEvents]);

  const monthCells = useMemo(
    () => getMonthGridDays(anchorDate.getFullYear(), anchorDate.getMonth()),
    [anchorDate]
  );

  const weekColumns = useMemo(() => getWeekDays(anchorDate), [anchorDate]);

  const selectedDayEvents = useMemo(
    () => eventsByDate.get(selectedDateKey) ?? [],
    [eventsByDate, selectedDateKey]
  );

  const agendaGroups = useMemo(() => {
    const groups: { dateKey: string; items: CalendarEvent[] }[] = [];
    const seen = new Map<string, CalendarEvent[]>();
    filteredEvents.forEach((ev) => {
      let arr = seen.get(ev.date);
      if (!arr) {
        arr = [];
        seen.set(ev.date, arr);
        groups.push({ dateKey: ev.date, items: arr });
      }
      arr.push(ev);
    });
    return groups;
  }, [filteredEvents]);

  const handlePrev = () => {
    if (displayMode === 'week') {
      const next = shiftWeek(anchorDate, -1);
      setAnchorDate(next);
      setSelectedDateKey(getTodayKey(next));
    } else {
      const next = shiftMonth(anchorDate, -1);
      setAnchorDate(next);
    }
  };

  const handleNext = () => {
    if (displayMode === 'week') {
      const next = shiftWeek(anchorDate, 1);
      setAnchorDate(next);
      setSelectedDateKey(getTodayKey(next));
    } else {
      const next = shiftMonth(anchorDate, 1);
      setAnchorDate(next);
    }
  };

  const handleJumpToday = () => {
    const now = new Date();
    now.setHours(0, 0, 0, 0);
    setAnchorDate(now);
    setSelectedDateKey(getTodayKey(now));
  };

  const handleEventSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const title = formTitle.trim();
    if (!title) {
      setFormError('Event title is required.');
      return;
    }
    if (!formDate) {
      setFormError('Event date is required.');
      return;
    }
    if (!formAllDay && !formStartTime && formEndTime) {
      setFormError('Start time is required when an end time is specified.');
      return;
    }
    if (!formAllDay && formStartTime && formEndTime && formEndTime < formStartTime) {
      setFormError('End time must be after start time.');
      return;
    }

    onSaveEvent({
      id: editingEventId ?? undefined,
      title,
      date: formDate,
      startTime: formAllDay ? null : formStartTime || null,
      endTime: formAllDay ? null : formEndTime || null,
      allDay: formAllDay,
      category: formCategory,
      notes: formDescription.trim(),
    });
    setSelectedDateKey(formDate);
    setAnchorDate(parseDateKey(formDate));
    setEventModalOpen(false);
  };

  const headerRangeLabel = useMemo(() => {
    if (displayMode === 'week' && weekColumns.length === 7) {
      const first = weekColumns[0];
      const last = weekColumns[6];
      return `${first.monthShort} ${first.dayNumber} – ${last.monthShort} ${last.dayNumber}`;
    }
    return formatMonthYear(anchorDate);
  }, [displayMode, anchorDate, weekColumns]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-semibold text-slate-900 dark:text-slate-100">
            Calendar
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            Schedule events, meetings, deadlines, and personal reminders locally.
          </p>
        </div>

        <button
          type="button"
          onClick={() => openNewEventModal(selectedDateKey)}
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl accent-bg text-white text-xs sm:text-sm font-medium self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          <span>New Event</span>
        </button>
      </div>

      {/* Controls Bar */}
      <div className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3 shadow-xs">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          {/* Date Navigation */}
          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={handleJumpToday}
              className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              Today
            </button>
            {displayMode !== 'agenda' && (
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={handlePrev}
                  aria-label={displayMode === 'week' ? 'Previous week' : 'Previous month'}
                  className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={handleNext}
                  aria-label={displayMode === 'week' ? 'Next week' : 'Next month'}
                  className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            )}
            <h2 className="text-sm sm:text-base font-semibold text-slate-900 dark:text-slate-100 ml-1">
              {displayMode === 'agenda' ? 'All Scheduled Events' : headerRangeLabel}
            </h2>
          </div>

          {/* Mode Switcher */}
          <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800 w-full md:w-64">
            {(['month', 'week', 'agenda'] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => setDisplayMode(mode)}
                className={`py-1.5 rounded-lg text-xs font-medium capitalize transition-colors ${
                  displayMode === mode
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                {mode}
              </button>
            ))}
          </div>
        </div>

        {/* Search & Category Filter */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pt-1">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search events by title or description..."
              className="w-full pl-10 pr-4 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/50 text-xs sm:text-sm text-slate-900 dark:text-slate-100 accent-ring"
            />
          </div>

          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setCategoryFilter('all')}
              className={`px-2.5 py-1 rounded-xl text-xs font-medium transition-colors ${
                categoryFilter === 'all'
                  ? 'accent-bg text-white'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
              }`}
            >
              All ({events.length})
            </button>
            {CALENDAR_CATEGORIES.map((cat) => {
              const count = events.filter((e) => e.category === cat.id).length;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setCategoryFilter(categoryFilter === cat.id ? 'all' : cat.id)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-xs font-medium transition-colors ${
                    categoryFilter === cat.id
                      ? 'accent-bg text-white'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  <span className={`w-2 h-2 rounded-full ${cat.dotClass}`} />
                  <span>
                    {cat.label} ({count})
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* MONTH VIEW */}
      {displayMode === 'month' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <section className="lg:col-span-8 rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 sm:p-4 shadow-xs">
            <div className="grid grid-cols-7 mb-2">
              {WEEKDAY_HEADERS.map((day) => (
                <div
                  key={day}
                  className="text-center text-[11px] font-semibold uppercase tracking-wider text-slate-400 py-1.5"
                >
                  {day}
                </div>
              ))}
            </div>

            <div className="grid grid-cols-7 gap-1 sm:gap-1.5">
              {monthCells.map((cell) => {
                const dayEvents = eventsByDate.get(cell.dateKey) ?? [];
                const isToday = cell.dateKey === todayKey;
                const isSelected = cell.dateKey === selectedDateKey;

                return (
                  <button
                    key={cell.dateKey}
                    type="button"
                    onClick={() => setSelectedDateKey(cell.dateKey)}
                    className={`min-h-[64px] sm:min-h-[92px] p-1.5 sm:p-2 rounded-xl border text-left flex flex-col transition-all ${
                      isSelected
                        ? 'accent-border accent-soft-bg'
                        : 'border-slate-100 dark:border-slate-800/80 hover:border-slate-300 dark:hover:border-slate-700'
                    } ${!cell.inCurrentMonth ? 'opacity-45' : ''}`}
                  >
                    <div className="flex items-center justify-between w-full mb-1">
                      <span
                        className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-medium ${
                          isToday
                            ? 'accent-bg text-white'
                            : 'text-slate-700 dark:text-slate-200'
                        }`}
                      >
                        {cell.dayNumber}
                      </span>
                      {dayEvents.length > 0 && (
                        <span className="sm:hidden text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                          {dayEvents.length}
                        </span>
                      )}
                    </div>

                    {/* Desktop event pills */}
                    <div className="hidden sm:flex flex-col gap-1 w-full overflow-hidden">
                      {dayEvents.slice(0, 2).map((ev) => {
                        const meta = getCategoryMeta(ev.category);
                        return (
                          <div
                            key={ev.id}
                            className={`px-1.5 py-0.5 rounded text-[10px] font-medium truncate ${meta.badgeClass}`}
                          >
                            {!ev.allDay && ev.startTime ? `${ev.startTime} ` : ''}
                            {ev.title}
                          </div>
                        );
                      })}
                      {dayEvents.length > 2 && (
                        <span className="text-[10px] font-medium text-slate-400 px-1">
                          +{dayEvents.length - 2} more
                        </span>
                      )}
                    </div>

                    {/* Mobile category dots */}
                    {dayEvents.length > 0 && (
                      <div className="flex sm:hidden gap-1 mt-auto pt-1 flex-wrap">
                        {dayEvents.slice(0, 3).map((ev) => (
                          <span
                            key={ev.id}
                            className={`w-1.5 h-1.5 rounded-full ${getCategoryMeta(ev.category).dotClass}`}
                          />
                        ))}
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          </section>

          {/* Selected Day Details Panel */}
          <aside className="lg:col-span-4 rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs flex flex-col">
            <div className="flex items-start justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  {selectedDateKey === todayKey ? 'Today' : 'Selected Day'}
                </p>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
                  {formatFullDateLabel(selectedDateKey)}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => openNewEventModal(selectedDateKey)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl accent-soft-bg accent-text text-xs font-medium shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add</span>
              </button>
            </div>

            <div className="flex-1 pt-4 space-y-2.5">
              {selectedDayEvents.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-800 p-6 text-center">
                  <CalendarIcon className="w-6 h-6 mx-auto text-slate-400 mb-2" />
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    No events scheduled for this day.
                  </p>
                </div>
              ) : (
                selectedDayEvents.map((ev) => {
                  const meta = getCategoryMeta(ev.category);
                  return (
                    <div
                      key={ev.id}
                      className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40 p-3.5 space-y-1.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className={`px-2 py-0.5 rounded-md text-[11px] font-medium ${meta.badgeClass}`}>
                          {meta.label}
                        </span>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => openEditEventModal(ev)}
                            title="Edit event"
                            className="p-1 rounded text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteEvent(ev)}
                            title="Delete event"
                            className="p-1 rounded text-slate-400 hover:text-rose-600"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                      <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {ev.title}
                      </h4>
                      <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                        <Clock className="w-3.5 h-3.5" />
                        <span>{formatEventTimeRange(ev)}</span>
                      </div>
                      {ev.notes && (
                        <p className="text-xs text-slate-600 dark:text-slate-300 whitespace-pre-wrap pt-1">
                          {ev.notes}
                        </p>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </aside>
        </div>
      )}

      {/* WEEK VIEW */}
      {displayMode === 'week' && (
        <section className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-7 gap-3">
          {weekColumns.map((col) => {
            const dayEvents = eventsByDate.get(col.dateKey) ?? [];
            const isToday = col.dateKey === todayKey;

            return (
              <div
                key={col.dateKey}
                className={`rounded-2xl border bg-white dark:bg-slate-900 p-3.5 flex flex-col min-h-[220px] shadow-xs ${
                  isToday
                    ? 'accent-border'
                    : 'border-slate-200/90 dark:border-slate-800'
                }`}
              >
                <div className="flex items-center justify-between pb-2.5 mb-2.5 border-b border-slate-100 dark:border-slate-800">
                  <div>
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                      {col.dayShort}
                    </div>
                    <div className="flex items-center gap-1.5 mt-0.5">
                      <span
                        className={`text-sm font-semibold ${
                          isToday ? 'accent-text' : 'text-slate-900 dark:text-slate-100'
                        }`}
                      >
                        {col.monthShort} {col.dayNumber}
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => openNewEventModal(col.dateKey)}
                    aria-label={`Add event on ${col.monthShort} ${col.dayNumber}`}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="space-y-2 flex-1">
                  {dayEvents.length === 0 ? (
                    <p className="text-[11px] text-slate-400 py-4 text-center">No events</p>
                  ) : (
                    dayEvents.map((ev) => {
                      const meta = getCategoryMeta(ev.category);
                      return (
                        <div
                          key={ev.id}
                          className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-2.5 space-y-1"
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span
                              className={`px-1.5 py-0.5 rounded text-[10px] font-medium ${meta.badgeClass}`}
                            >
                              {meta.label}
                            </span>
                            <div className="flex items-center gap-0.5">
                              <button
                                type="button"
                                onClick={() => openEditEventModal(ev)}
                                title="Edit event"
                                className="p-0.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                              >
                                <Edit3 className="w-3 h-3" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteEvent(ev)}
                                title="Delete event"
                                className="p-0.5 text-slate-400 hover:text-rose-600"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            </div>
                          </div>
                          <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 break-words">
                            {ev.title}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400">
                            {formatEventTimeRange(ev)}
                          </div>
                          {ev.notes && (
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2">
                              {ev.notes}
                            </p>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            );
          })}
        </section>
      )}

      {/* AGENDA VIEW */}
      {displayMode === 'agenda' && (
        <section className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs space-y-5">
          {agendaGroups.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-800 p-12 text-center">
              <CalendarIcon className="w-8 h-8 mx-auto text-slate-400 mb-3" />
              <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                No calendar events match this filter yet.
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 mb-4">
                Create an event with date, time, category, and description.
              </p>
              <button
                type="button"
                onClick={() => openNewEventModal(todayKey)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl accent-bg text-white text-xs font-medium"
              >
                <Plus className="w-4 h-4" />
                <span>New Event</span>
              </button>
            </div>
          ) : (
            agendaGroups.map((group) => (
              <div key={group.dateKey} className="space-y-2.5">
                <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-1.5">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    {group.dateKey === todayKey ? 'Today — ' : ''}
                    {formatFullDateLabel(group.dateKey)}
                  </h3>
                  <button
                    type="button"
                    onClick={() => openNewEventModal(group.dateKey)}
                    className="text-xs font-medium accent-text hover:underline"
                  >
                    + Add on this day
                  </button>
                </div>

                <div className="space-y-2">
                  {group.items.map((ev) => {
                    const meta = getCategoryMeta(ev.category);
                    return (
                      <div
                        key={ev.id}
                        className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 p-3.5"
                      >
                        <div className="space-y-1 min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span
                              className={`px-2 py-0.5 rounded-md text-[11px] font-medium ${meta.badgeClass}`}
                            >
                              {meta.label}
                            </span>
                            <span className="inline-flex items-center gap-1 text-xs text-slate-500 dark:text-slate-400">
                              <Clock className="w-3.5 h-3.5" />
                              {formatEventTimeRange(ev)}
                            </span>
                          </div>
                          <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                            {ev.title}
                          </div>
                          {ev.notes && (
                            <p className="text-xs text-slate-600 dark:text-slate-300 whitespace-pre-wrap">
                              {ev.notes}
                            </p>
                          )}
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0 self-end sm:self-center">
                          <button
                            type="button"
                            onClick={() => openEditEventModal(ev)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-800"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            <span>Edit</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteEvent(ev)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-rose-200 dark:border-rose-500/30 text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Delete</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))
          )}
        </section>
      )}

      {/* Create / Edit Event Modal */}
      <Modal
        open={eventModalOpen}
        onClose={() => setEventModalOpen(false)}
        title={editingEventId ? 'Edit Calendar Event' : 'New Calendar Event'}
        description="Stored locally in your workspace and included in JSON backups."
        maxWidthClass="max-w-lg"
      >
        <form onSubmit={handleEventSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="cal-event-title"
              className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1"
            >
              Event Title
            </label>
            <input
              id="cal-event-title"
              type="text"
              required
              value={formTitle}
              onChange={(e) => setFormTitle(e.target.value)}
              placeholder="e.g., Sprint Review or Dentist Appointment"
              className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/60 text-sm text-slate-900 dark:text-slate-100 accent-ring"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="cal-event-date"
                className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1"
              >
                Date
              </label>
              <input
                id="cal-event-date"
                type="date"
                required
                value={formDate}
                onChange={(e) => setFormDate(e.target.value)}
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/60 text-sm text-slate-900 dark:text-slate-100 accent-ring"
              />
            </div>

            <div>
              <label
                htmlFor="cal-event-category"
                className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1"
              >
                Category
              </label>
              <select
                id="cal-event-category"
                value={formCategory}
                onChange={(e) => setFormCategory(e.target.value as CalendarEventCategory)}
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/60 text-sm text-slate-900 dark:text-slate-100 accent-ring"
              >
                {CALENDAR_CATEGORIES.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="space-y-2">
            <label className="inline-flex items-center gap-2 text-xs sm:text-sm text-slate-700 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={formAllDay}
                onChange={(e) => setFormAllDay(e.target.checked)}
                className="rounded border-slate-300"
              />
              <span>All-day event</span>
            </label>

            {!formAllDay && (
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="cal-event-start"
                    className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1"
                  >
                    Start Time
                  </label>
                  <input
                    id="cal-event-start"
                    type="time"
                    value={formStartTime}
                    onChange={(e) => setFormStartTime(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/60 text-sm text-slate-900 dark:text-slate-100 accent-ring"
                  />
                </div>
                <div>
                  <label
                    htmlFor="cal-event-end"
                    className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1"
                  >
                    End Time (Optional)
                  </label>
                  <input
                    id="cal-event-end"
                    type="time"
                    value={formEndTime}
                    onChange={(e) => setFormEndTime(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/60 text-sm text-slate-900 dark:text-slate-100 accent-ring"
                  />
                </div>
              </div>
            )}
          </div>

          <div>
            <label
              htmlFor="cal-event-description"
              className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1"
            >
              Description (Optional)
            </label>
            <textarea
              id="cal-event-description"
              rows={3}
              value={formDescription}
              onChange={(e) => setFormDescription(e.target.value)}
              placeholder="Location, agenda, or notes..."
              className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/60 text-sm text-slate-900 dark:text-slate-100 accent-ring"
            />
          </div>

          {formError && (
            <div className="rounded-xl bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/30 px-3.5 py-2 text-xs text-rose-700 dark:text-rose-300">
              {formError}
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setEventModalOpen(false)}
              className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs sm:text-sm font-medium text-slate-600 dark:text-slate-300"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-xl accent-bg text-white text-xs sm:text-sm font-medium"
            >
              {editingEventId ? 'Save Changes' : 'Create Event'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Delete Event Confirmation Modal */}
      <Modal
        open={confirmDeleteEvent !== null}
        onClose={() => setConfirmDeleteEvent(null)}
        title="Delete Event?"
        maxWidthClass="max-w-sm"
      >
        <p className="text-sm text-slate-600 dark:text-slate-300 mb-5">
          Remove{' '}
          <span className="font-semibold text-slate-900 dark:text-slate-100">
            {confirmDeleteEvent?.title}
          </span>{' '}
          from your calendar?
        </p>
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={() => setConfirmDeleteEvent(null)}
            className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-600 dark:text-slate-300"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => {
              if (confirmDeleteEvent) onDeleteEvent(confirmDeleteEvent.id);
              setConfirmDeleteEvent(null);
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
