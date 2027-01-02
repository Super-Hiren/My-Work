import React, { useEffect, useMemo, useState } from 'react';
import { Check, LineChart, Loader2, Plus, Search, X } from 'lucide-react';
import type { MarketSymbol } from '../types/workspace';
import { normalizeMarketSymbol, searchPresetMarketSymbols } from '../lib/markets';
import { searchStocksLive, type LiveStockSearchResult } from '../lib/marketNews';

type ExchangeFilter = 'all' | 'BSE' | 'NSE' | 'global';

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
  placeholder = 'Search ANY Indian (NSE & BSE) or Global stock (e.g., Suzlon, Zomato, IRCTC, Tata, Waaree, Apple)...',
  autoFocus = false,
  compact = false,
  onAddSymbol,
  onViewChart,
}) => {
  const [query, setQuery] = useState('');
  const [exchangeFilter, setExchangeFilter] = useState<ExchangeFilter>('all');
  const [liveItems, setLiveItems] = useState<LiveStockSearchResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);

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
      setSearchError(null);
      return;
    }

    const controller = new AbortController();
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      setLoading(true);
      setSearchError(null);
      try {
        const res = await searchStocksLive(clean, controller.signal);
        if (!cancelled) {
          setLiveItems(res);
        }
      } catch (err) {
        if (cancelled || (err instanceof Error && err.name === 'AbortError')) return;
        setLiveItems([]);
        setSearchError(
          err instanceof Error ? err.message : 'Unable to reach live stock search right now.'
        );
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, 280);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [query, isOnline]);

  // Merge live API results (ALL NSE & BSE + Global) with instant local presets without duplicates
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
      const inferredEx = sym.includes(':') ? sym.split(':')[0] : item.region;
      out.push({ ...item, exchange: inferredEx });
    }
    return out;
  }, [liveItems, localMatches]);

  const filteredResults = useMemo(() => {
    if (exchangeFilter === 'all') return mergedResults;
    if (exchangeFilter === 'BSE') {
      return mergedResults.filter(
        (item) => item.exchange === 'BSE' || item.symbol.startsWith('BSE:')
      );
    }
    if (exchangeFilter === 'NSE') {
      return mergedResults.filter(
        (item) => item.exchange === 'NSE' || item.symbol.startsWith('NSE:')
      );
    }
    return mergedResults.filter((item) => item.region !== 'india');
  }, [mergedResults, exchangeFilter]);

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
              onClick={() => {
                setQuery('');
                setExchangeFilter('all');
                setSearchError(null);
              }}
              aria-label="Clear stock search"
              className="p-0.5 rounded text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {showDropdown && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/80 overflow-hidden">
          {/* Exchange filter bar: All | BSE | NSE | Global */}
          <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 border-b border-slate-200/70 dark:border-slate-800 bg-white/70 dark:bg-slate-900/60">
            <div className="flex items-center gap-1">
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'BSE', label: 'BSE' },
                  { id: 'NSE', label: 'NSE' },
                  { id: 'global', label: 'Global' },
                ] as { id: ExchangeFilter; label: string }[]
              ).map((pill) => (
                <button
                  key={pill.id}
                  type="button"
                  onClick={() => setExchangeFilter(pill.id)}
                  className={`px-2.5 py-0.5 rounded-full text-[11px] font-medium transition-colors ${
                    exchangeFilter === pill.id
                      ? 'accent-bg text-white'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                  }`}
                >
                  {pill.label}
                </button>
              ))}
            </div>
            <span className="text-[10px] text-slate-400">
              {loading ? 'Searching NSE & BSE...' : `${filteredResults.length} found • BSE loads chart inline`}
            </span>
          </div>

          {!isOnline && (
            <div className="px-3 py-2 text-[11px] text-amber-700 dark:text-amber-300 bg-amber-50/80 dark:bg-amber-500/10 border-b border-amber-200/70 dark:border-amber-500/20">
              Offline mode — showing saved presets only. Connect internet to search all NSE &amp; BSE stocks.
            </div>
          )}

          {searchError && (
            <div className="px-3 py-2 text-[11px] text-rose-700 dark:text-rose-300 bg-rose-50/80 dark:bg-rose-500/10 border-b border-rose-200/70 dark:border-rose-500/20">
              Live search issue: {searchError} (showing presets below).
            </div>
          )}

          <div className="max-h-64 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
            {filteredResults.length === 0 ? (
              <div className="p-4 text-center text-xs text-slate-500 dark:text-slate-400">
                {loading
                  ? 'Searching all Indian (NSE & BSE) & Global stocks...'
                  : 'No stock matched this filter. Try another name (Suzlon, Zomato, IRCTC, Waaree, Tata) or switch to All.'}
              </div>
            ) : (
              filteredResults.slice(0, 30).map((item) => {
                const added = existingSet.has(normalizeMarketSymbol(item.symbol));
                const isBse = item.exchange === 'BSE' || item.symbol.startsWith('BSE:');
                const isNse = item.exchange === 'NSE' || item.symbol.startsWith('NSE:');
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
                            isBse
                              ? 'bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300'
                              : isNse
                                ? 'bg-sky-100 text-sky-700 dark:bg-sky-500/20 dark:text-sky-300'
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
        </div>
      )}
    </div>
  );
};
