import React, { useEffect, useState } from 'react';
import { Activity, Loader2, RefreshCw, TrendingDown, TrendingUp } from 'lucide-react';
import { fetchStockQuote, type StockQuoteSnapshot } from '../lib/marketNews';

interface StockQuoteSnapshotCardProps {
  symbol: string;
  isOnline: boolean;
  refreshSignal?: number;
}

function currencyPrefix(code: string): string {
  const upper = (code || '').toUpperCase();
  if (upper === 'INR') return '₹';
  if (upper === 'USD') return '$';
  if (upper === 'EUR') return '€';
  if (upper === 'GBP') return '£';
  if (upper === 'JPY') return '¥';
  return `${upper} `;
}

export function formatQuotePrice(value: number | null | undefined, currency: string): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  const locale = currency.toUpperCase() === 'INR' ? 'en-IN' : 'en-US';
  return `${currencyPrefix(currency)}${value.toLocaleString(locale, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function formatQuoteVolume(volume: number | null | undefined, currency: string): string {
  if (volume === null || volume === undefined || !Number.isFinite(volume) || volume <= 0) {
    return '—';
  }
  const isInr = currency.toUpperCase() === 'INR';
  if (isInr) {
    if (volume >= 1_00_00_000) return `${(volume / 1_00_00_000).toFixed(2)} Cr`;
    if (volume >= 1_00_000) return `${(volume / 1_00_000).toFixed(2)} L`;
    if (volume >= 1_000) return `${(volume / 1_000).toFixed(1)} K`;
    return volume.toLocaleString('en-IN');
  }
  if (volume >= 1_000_000_000) return `${(volume / 1_000_000_000).toFixed(2)} B`;
  if (volume >= 1_000_000) return `${(volume / 1_000_000).toFixed(2)} M`;
  if (volume >= 1_000) return `${(volume / 1_000).toFixed(1)} K`;
  return volume.toLocaleString('en-US');
}

function rangePercent(low: number | null, high: number | null, current: number): number {
  if (low === null || high === null || high <= low) return 50;
  return Math.max(0, Math.min(100, ((current - low) / (high - low)) * 100));
}

export const StockQuoteSnapshotCard: React.FC<StockQuoteSnapshotCardProps> = ({
  symbol,
  isOnline,
  refreshSignal = 0,
}) => {
  const [quote, setQuote] = useState<StockQuoteSnapshot | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [localRefresh, setLocalRefresh] = useState(0);

  useEffect(() => {
    if (!isOnline || !symbol) {
      setLoading(false);
      return;
    }

    const controller = new AbortController();
    let cancelled = false;
    setLoading(true);
    setError(null);

    fetchStockQuote(symbol, controller.signal)
      .then((data) => {
        if (!cancelled) setQuote(data);
      })
      .catch((err) => {
        if (cancelled || (err instanceof Error && err.name === 'AbortError')) return;
        setQuote(null);
        setError(err instanceof Error ? err.message : 'Quote unavailable');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [symbol, isOnline, refreshSignal, localRefresh]);

  if (!isOnline) return null;

  if (loading && !quote) {
    return (
      <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/30 flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
        <Loader2 className="w-3.5 h-3.5 animate-spin accent-text" />
        <span>Loading live price, 52W High/Low &amp; Volume for {symbol}...</span>
      </div>
    );
  }

  if (error || !quote) {
    return (
      <div className="px-4 py-2 border-b border-slate-100 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/20 flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
        <span>Live 52W High/Low &amp; Volume stats unavailable for {symbol}.</span>
        <button
          type="button"
          onClick={() => setLocalRefresh((n) => n + 1)}
          className="inline-flex items-center gap-1 hover:text-slate-800 dark:hover:text-slate-200 font-medium"
        >
          <RefreshCw className="w-3 h-3" />
          <span>Retry</span>
        </button>
      </div>
    );
  }

  const isUp = (quote.change ?? 0) >= 0;
  const dayPos = rangePercent(quote.dayLow, quote.dayHigh, quote.price);
  const w52Pos = rangePercent(quote.week52Low, quote.week52High, quote.price);
  const from52HighPct =
    quote.week52High && quote.week52High > 0
      ? (((quote.price - quote.week52High) / quote.week52High) * 100).toFixed(1)
      : null;

  return (
    <div
      data-testid="stock-quote-snapshot"
      className="px-4 py-3.5 border-b border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/30 space-y-3"
    >
      {/* Top Row: Live Price + Change + Volume */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-baseline flex-wrap gap-2.5">
          <span className="text-xl sm:text-2xl font-bold tabular-nums text-slate-900 dark:text-slate-100">
            {formatQuotePrice(quote.price, quote.currency)}
          </span>
          {quote.change !== null && quote.changePercent !== null && (
            <span
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold tabular-nums ${
                isUp
                  ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300'
                  : 'bg-rose-100 text-rose-700 dark:bg-rose-500/20 dark:text-rose-300'
              }`}
            >
              {isUp ? <TrendingUp className="w-3.5 h-3.5" /> : <TrendingDown className="w-3.5 h-3.5" />}
              <span>
                {isUp ? '+' : ''}
                {quote.change.toFixed(2)} ({isUp ? '+' : ''}
                {quote.changePercent.toFixed(2)}%)
              </span>
            </span>
          )}
          <span className="text-[10px] font-medium uppercase px-1.5 py-0.5 rounded bg-slate-200/80 dark:bg-slate-700/70 text-slate-600 dark:text-slate-300">
            {quote.exchange || quote.currency}
          </span>
        </div>

        <button
          type="button"
          onClick={() => setLocalRefresh((n) => n + 1)}
          title="Refresh stock stats"
          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
        >
          <RefreshCw className={`w-3 h-3 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh Stats</span>
        </button>
      </div>

      {/* Dhan-style Stats Grid: Open, Prev Close, Volume, 52W High/Low */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
        <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800 px-3 py-2">
          <div className="text-[10px] uppercase tracking-wider text-slate-400">Open</div>
          <div className="font-semibold text-slate-900 dark:text-slate-100 tabular-nums mt-0.5">
            {formatQuotePrice(quote.open, quote.currency)}
          </div>
        </div>
        <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800 px-3 py-2">
          <div className="text-[10px] uppercase tracking-wider text-slate-400">Prev Close</div>
          <div className="font-semibold text-slate-900 dark:text-slate-100 tabular-nums mt-0.5">
            {formatQuotePrice(quote.previousClose, quote.currency)}
          </div>
        </div>
        <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800 px-3 py-2">
          <div className="flex items-center gap-1 text-[10px] uppercase tracking-wider text-slate-400">
            <Activity className="w-3 h-3 text-sky-500" />
            <span>Volume</span>
          </div>
          <div className="font-semibold text-slate-900 dark:text-slate-100 tabular-nums mt-0.5">
            {formatQuoteVolume(quote.volume, quote.currency)}
          </div>
        </div>
        <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800 px-3 py-2">
          <div className="text-[10px] uppercase tracking-wider text-slate-400">From 52W High</div>
          <div className="font-semibold text-slate-900 dark:text-slate-100 tabular-nums mt-0.5">
            {from52HighPct !== null ? `${from52HighPct}%` : '—'}
          </div>
        </div>
      </div>

      {/* Visual Range Sliders: Today's Range + 52-Week Range */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-0.5 text-[11px]">
        <div className="space-y-1">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 tabular-nums">
            <span>
              Day Low:{' '}
              <strong className="text-slate-800 dark:text-slate-200">
                {formatQuotePrice(quote.dayLow, quote.currency)}
              </strong>
            </span>
            <span>
              Day High:{' '}
              <strong className="text-slate-800 dark:text-slate-200">
                {formatQuotePrice(quote.dayHigh, quote.currency)}
              </strong>
            </span>
          </div>
          <div className="relative h-1.5 rounded-full bg-slate-200 dark:bg-slate-700 overflow-visible">
            <div
              className={`h-full rounded-full ${isUp ? 'bg-emerald-500' : 'bg-rose-500'}`}
              style={{ width: `${dayPos}%` }}
            />
            <span
              className="w-2.5 h-2.5 rounded-full bg-white dark:bg-slate-900 border-2 border-slate-900 dark:border-white absolute top-1/2 -translate-y-1/2 -translate-x-1/2 shadow-xs"
              style={{ left: `${dayPos}%` }}
            />
          </div>
        </div>

        <div className="space-y-1">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 tabular-nums">
            <span>
              52W Low:{' '}
              <strong className="text-slate-800 dark:text-slate-200">
                {formatQuotePrice(quote.week52Low, quote.currency)}
              </strong>
            </span>
            <span>
              52W High:{' '}
              <strong className="text-slate-800 dark:text-slate-200">
                {formatQuotePrice(quote.week52High, quote.currency)}
              </strong>
            </span>
          </div>
          <div className="relative h-1.5 rounded-full bg-slate-200 dark:bg-slate-700 overflow-visible">
            <div
              className="h-full rounded-full accent-bg"
              style={{ width: `${w52Pos}%` }}
            />
            <span
              className="w-2.5 h-2.5 rounded-full bg-white dark:bg-slate-900 border-2 border-slate-900 dark:border-white absolute top-1/2 -translate-y-1/2 -translate-x-1/2 shadow-xs"
              style={{ left: `${w52Pos}%` }}
            />
          </div>
        </div>
      </div>
    </div>
  );
};
