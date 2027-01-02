import React, { useEffect, useMemo, useState } from 'react';
import { Check, LineChart, Loader2, Plus, Search, X } from 'lucide-react';
import type { MarketSymbol } from '../types/workspace';
import { normalizeMarketSymbol, searchPresetMarketSymbols } from '../lib/markets';
import { searchStocksLive, type LiveStockSearchResult } from '../lib/marketNews';

interface LiveStockSearchBoxProps {
  watchlist: MarketSymbol[];
  isOnline: boolean;
  placeholder?: string;
  autoFocus?: boolean;
  compact?: boolean;
  onAddSymbol: (item: MarketSymbol) => void;
  onViewChart?: (symbol: string) => void;
}

export const LiveStockSearchBox: React.FC<LiveStockSearchBoxProps> = ({
  watchlist,
  isOnline,
  placeholder = 'Search ANY Indian or Global stock (e.g., Suzlon, Cupid, IRCTC, Tata, Gold, Apple)...',
  autoFocus = false,
  compact = false,
  onAddSymbol,
  onViewChart,
}) => {
  const [query, setQuery] = useState('');
  const [liveItems, setLiveItems] = useState<LiveStockSearchResult[]>([]);
  const [loading, setLoading] = useState(false);

  const existingSet = useMemo(
    () => new Set(watchlist.map((w) => normalizeMarketSymbol(w.symbol))),
    [watchlist]
  );

  const localMatches = useMemo(() => searchPresetMarketSymbols(query), [query]);

  useEffect(() => {
    const clean = query.trim();
    if (!isOnline || clean.length < 2) {
      setLiveItems([]);
      setLoading(false);
      return;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setLoading(true);
      try {
        const res = await searchStocksLive(clean, controller.signal);
        setLiveItems(res);
      } catch {
        setLiveItems([]);
      } finally {
        setLoading(false);
      }
    }, 300);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [query, isOnline]);

  // Merge live API results + instant local presets without duplicates (live Indian BSE first)
  const mergedResults = useMemo(() => {
    const seen = new Set<string>();
    const out: Array<MarketSymbol & { exchange?: string }> = [];

    for (const item of liveItems) {
      const sym = normalizeMarketSymbol(item.symbol);
      if (seen.has(sym)) continue;
      seen.add(sym);
      out.push({ symbol: sym, label: item.label, region: item.region, exchange: item.exchange });
    }
    for (const item of localMatches) {
      const sym = normalizeMarketSymbol(item.symbol);
      if (seen.has(sym)) continue;
      seen.add(sym);
      out.push(item);
    }
    return out;
  }, [liveItems, localMatches]);

  const showDropdown = compact ? query.trim().length >= 1 : true;

  return (
    <div className="space-y-2.5">
      <div className="relative">
        <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={placeholder}
          aria-label="Search Indian or global stock"
          autoFocus={autoFocus}
          className="w-full pl-10 pr-9 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 accent-ring"
        />
        <div className="absolute right-3 top-1/2 -translate-y-1/2 flex items-center gap-1">
          {loading && <Loader2 className="w-4 h-4 animate-spin accent-text" />}
          {query && !loading && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Clear stock search"
              className="p-0.5 rounded text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {showDropdown && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/70 max-h-60 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
          {mergedResults.length === 0 ? (
            <div className="p-3.5 text-center text-xs text-slate-500 dark:text-slate-400">
              {loading
                ? 'Searching Indian (BSE/NSE) & Global stocks...'
                : 'No stock matched yet. Try another name like Suzlon, IRCTC, Tata, or Reliance.'}
            </div>
          ) : (
            mergedResults.slice(0, 12).map((item) => {
              const added = existingSet.has(normalizeMarketSymbol(item.symbol));
              return (
                <div
                  key={item.symbol}
                  className="px-3 py-2 flex items-center justify-between gap-2 hover:bg-white dark:hover:bg-slate-800/60 transition-colors"
                >
                  <button
                    type="button"
                    onClick={() => {
                      if (onViewChart) {
                        onViewChart(item.symbol);
                        if (compact) setQuery('');
                      } else if (!added) {
                        onAddSymbol({ symbol: item.symbol, label: item.label, region: item.region });
                      }
                    }}
                    className="min-w-0 flex-1 text-left"
                  >
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                        {item.label}
                      </span>
                      <span
                        className={`px-1.5 py-0.5 rounded text-[10px] font-semibold uppercase ${
                          item.region === 'india'
                            ? 'bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300'
                            : item.region === 'crypto'
                              ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300'
                              : 'bg-indigo-100 text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-300'
                        }`}
                      >
                        {item.exchange || item.region}
                      </span>
                    </div>
                    <div className="text-[11px] font-mono text-slate-400 truncate">
                      {item.symbol}
                    </div>
                  </button>

                  <div className="flex items-center gap-1 shrink-0">
                    {onViewChart && (
                      <button
                        type="button"
                        onClick={() => {
                          onViewChart(item.symbol);
                          if (compact) setQuery('');
                        }}
                        title="Open chart"
                        className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700"
                      >
                        <LineChart className="w-3.5 h-3.5" />
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={added}
                      onClick={() =>
                        onAddSymbol({
                          symbol: item.symbol,
                          label: item.label,
                          region: item.region,
                        })
                      }
                      className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-medium transition-colors ${
                        added
                          ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300 cursor-default'
                          : 'accent-bg text-white'
                      }`}
                    >
                      {added ? <Check className="w-3 h-3" /> : <Plus className="w-3 h-3" />}
                      <span>{added ? 'Added' : 'Add'}</span>
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}
    </div>
  );
};
