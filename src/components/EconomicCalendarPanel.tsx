import React, { useEffect, useMemo, useState } from 'react';
import { CalendarClock, Flame, Loader2, RefreshCw, WifiOff } from 'lucide-react';
import { fetchEconomicCalendar, type EconomicEvent } from '../lib/marketNews';

interface EconomicCalendarPanelProps {
  isOnline: boolean;
  refreshSignal?: number;
}

function formatIstDateTime(iso: string): { dateLabel: string; timeLabel: string; relative: string } {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return { dateLabel: iso, timeLabel: '', relative: '' };

  const dateLabel = d.toLocaleDateString('en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    timeZone: 'Asia/Kolkata',
  });
  const timeLabel = `${d.toLocaleTimeString('en-IN', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
    timeZone: 'Asia/Kolkata',
  })} IST`;

  const now = new Date();
  const dayDiff = Math.round(
    (Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) -
      Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())) /
      86_400_000
  );
  let relative = '';
  if (d.getTime() < now.getTime()) relative = 'Released';
  else if (dayDiff === 0) relative = 'Today';
  else if (dayDiff === 1) relative = 'Tomorrow';
  else relative = `In ${dayDiff}d`;

  return { dateLabel, timeLabel, relative };
}

function fmtVal(val: string | null, unit: string): string {
  if (val === null || val === '') return '—';
  return `${val}${unit || ''}`;
}

export const EconomicCalendarPanel: React.FC<EconomicCalendarPanelProps> = ({
  isOnline,
  refreshSignal = 0,
}) => {
  const [countryFilter, setCountryFilter] = useState<'US,IN' | 'US' | 'IN'>('US,IN');
  const [highImpactOnly, setHighImpactOnly] = useState(true);
  const [events, setEvents] = useState<EconomicEvent[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [localRefresh, setLocalRefresh] = useState(0);

  useEffect(() => {
    if (!isOnline) {
      setLoading(false);
      return;
    }

    const controller = new AbortController();
    let cancelled = false;
    setLoading(true);
    setError(null);

    fetchEconomicCalendar(countryFilter, controller.signal, localRefresh > 0)
      .then((res) => {
        if (!cancelled) setEvents(res.events);
      })
      .catch((err) => {
        if (cancelled || (err instanceof Error && err.name === 'AbortError')) return;
        setEvents([]);
        setError(err instanceof Error ? err.message : 'Unable to load economic calendar.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [countryFilter, isOnline, refreshSignal, localRefresh]);

  const visibleEvents = useMemo(
    () =>
      (highImpactOnly ? events.filter((e) => e.importance >= 1) : events.filter((e) => e.importance >= 0)).slice(
        0,
        24
      ),
    [events, highImpactOnly]
  );

  return (
    <section
      data-testid="economic-calendar-panel"
      className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden shadow-xs"
    >
      <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <span className="w-8 h-8 rounded-xl bg-rose-100 dark:bg-rose-500/20 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
            <CalendarClock className="w-4 h-4" />
          </span>
          <div>
            <h2 className="text-sm sm:text-base font-semibold text-slate-900 dark:text-slate-100">
              US &amp; India Economic Results Calendar (IST Time)
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Fed Rate, CPI, NFP Jobs, PMI, GDP &amp; RBI events — exact release date &amp; time in IST.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center p-0.5 rounded-xl bg-slate-100 dark:bg-slate-800">
            {(
              [
                { id: 'US,IN', label: 'All' },
                { id: 'US', label: 'US Events' },
                { id: 'IN', label: 'India' },
              ] as { id: 'US,IN' | 'US' | 'IN'; label: string }[]
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setCountryFilter(opt.id)}
                className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-colors ${
                  countryFilter === opt.id
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setHighImpactOnly((v) => !v)}
            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-medium border transition-colors ${
              highImpactOnly
                ? 'border-rose-300 bg-rose-50 text-rose-700 dark:border-rose-500/40 dark:bg-rose-500/15 dark:text-rose-300'
                : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
            }`}
          >
            <Flame className="w-3.5 h-3.5" />
            <span>{highImpactOnly ? 'High Impact Only' : 'Show All Impact'}</span>
          </button>

          <button
            type="button"
            onClick={() => setLocalRefresh((n) => n + 1)}
            aria-label="Refresh economic calendar"
            className="p-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {!isOnline ? (
        <div className="py-10 px-6 flex flex-col items-center justify-center gap-2 text-center text-xs text-slate-500 dark:text-slate-400">
          <WifiOff className="w-6 h-6 text-slate-400" />
          <span>Connect internet to load upcoming US &amp; India economic event times.</span>
        </div>
      ) : loading && events.length === 0 ? (
        <div className="py-10 flex items-center justify-center gap-2 text-xs text-slate-500 dark:text-slate-400">
          <Loader2 className="w-4 h-4 animate-spin accent-text" />
          <span>Loading upcoming US &amp; India event schedule...</span>
        </div>
      ) : error ? (
        <div className="py-8 px-6 text-center text-xs text-rose-600 dark:text-rose-400">
          {error}
        </div>
      ) : visibleEvents.length === 0 ? (
        <div className="py-10 px-6 text-center text-xs text-slate-500 dark:text-slate-400">
          No upcoming events match this filter. Try switching to &ldquo;Show All Impact&rdquo;.
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-100 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/40 text-[10px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
                <th className="py-2.5 px-4 font-semibold">Date &amp; Time (IST)</th>
                <th className="py-2.5 px-3 font-semibold">Event</th>
                <th className="py-2.5 px-3 font-semibold text-right">Actual</th>
                <th className="py-2.5 px-3 font-semibold text-right">Forecast</th>
                <th className="py-2.5 px-4 font-semibold text-right">Previous</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-xs">
              {visibleEvents.map((ev) => {
                const { dateLabel, timeLabel, relative } = formatIstDateTime(ev.date);
                const isHigh = ev.importance >= 1;
                const isReleased = relative === 'Released';
                return (
                  <tr
                    key={ev.id}
                    className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
                  >
                    <td className="py-2.5 px-4 whitespace-nowrap">
                      <div className="font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                        {dateLabel} • {timeLabel}
                      </div>
                      <span
                        className={`inline-block mt-0.5 px-1.5 py-0.5 rounded text-[9px] font-semibold uppercase ${
                          isReleased
                            ? 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'
                            : relative === 'Today'
                              ? 'bg-rose-100 text-rose-700 dark:bg-rose-500/20 dark:text-rose-300'
                              : 'bg-sky-100 text-sky-700 dark:bg-sky-500/20 dark:text-sky-300'
                        }`}
                      >
                        {relative}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 max-w-[300px]">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span
                          className={`px-1.5 py-0.5 rounded text-[9px] font-bold uppercase ${
                            ev.country === 'US'
                              ? 'bg-indigo-100 text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-300'
                              : 'bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300'
                          }`}
                        >
                          {ev.country}
                        </span>
                        {isHigh && (
                          <span
                            title="High Market Impact"
                            className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[9px] font-semibold bg-rose-100 text-rose-700 dark:bg-rose-500/20 dark:text-rose-300"
                          >
                            HIGH
                          </span>
                        )}
                      </div>
                      <div className="font-medium text-slate-800 dark:text-slate-100 mt-0.5">
                        {ev.title}
                      </div>
                    </td>
                    <td className="py-2.5 px-3 text-right font-bold tabular-nums text-slate-900 dark:text-slate-100 whitespace-nowrap">
                      {fmtVal(ev.actual, ev.unit)}
                    </td>
                    <td className="py-2.5 px-3 text-right tabular-nums text-slate-600 dark:text-slate-300 whitespace-nowrap">
                      {fmtVal(ev.forecast, ev.unit)}
                    </td>
                    <td className="py-2.5 px-4 text-right tabular-nums text-slate-500 dark:text-slate-400 whitespace-nowrap">
                      {fmtVal(ev.previous, ev.unit)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
};
