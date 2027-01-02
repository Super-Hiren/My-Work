import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  ArrowLeft,
  Check,
  Flame,
  LayoutGrid,
  LineChart,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  TrendingDown,
  TrendingUp,
  WifiOff,
} from 'lucide-react';
import type { MarketSymbol, ThemeMode } from '../types/workspace';
import { normalizeMarketSymbol } from '../lib/markets';
import {
  fetchMarketScanner,
  type MarketScannerCategory,
  type MarketScannerExchange,
  type MarketScannerItem,
  type MarketSectorSummary,
} from '../lib/marketNews';
import { StockDetailModal } from './StockDetailModal';

interface MarketScannerTabProps {
  watchlist: MarketSymbol[];
  theme?: ThemeMode;
  isOnline: boolean;
  refreshNonce?: number;
  onAddSymbol: (item: MarketSymbol) => void;
  onViewChart: (symbol: string) => void;
}

type MainScannerTab = '52w_high' | '52w_low' | 'gainers' | 'losers' | 'volume' | 'sectors';

const SCANNER_TABS: {
  id: MainScannerTab;
  label: string;
  description: string;
  Icon: React.ComponentType<{ className?: string }>;
}[] = [
  {
    id: '52w_high',
    label: '52W High',
    description: 'Stocks hitting their 52-week high today',
    Icon: Flame,
  },
  {
    id: '52w_low',
    label: '52W Low',
    description: 'Stocks hitting their 52-week low today',
    Icon: TrendingDown,
  },
  {
    id: 'gainers',
    label: 'Top Gainers',
    description: 'Biggest percentage gainers today',
    Icon: TrendingUp,
  },
  {
    id: 'losers',
    label: 'Top Losers',
    description: 'Biggest percentage losers today',
    Icon: TrendingDown,
  },
  {
    id: 'volume',
    label: 'High Volume',
    description: 'Most actively traded stocks by volume',
    Icon: Activity,
  },
  {
    id: 'sectors',
    label: 'Sectors',
    description: 'Groww-style Indian sector explorer — tap any sector to view its top stocks',
    Icon: LayoutGrid,
  },
];

export function formatIndianCompact(value: number | null | undefined, prefix = ''): string {
  if (value === null || value === undefined || !Number.isFinite(value) || value <= 0) return '—';
  if (value >= 1_00_00_000) return `${prefix}${(value / 1_00_00_000).toFixed(2)} Cr`;
  if (value >= 1_00_000) return `${prefix}${(value / 1_00_000).toFixed(2)} L`;
  if (value >= 1_000) return `${prefix}${(value / 1_000).toFixed(1)} K`;
  return `${prefix}${value.toLocaleString('en-IN')}`;
}

function formatInr(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  return `₹${value.toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function compute52wPos(low: number | null, high: number | null, price: number): number {
  if (low === null || high === null || high <= low) return 50;
  return Math.max(0, Math.min(100, ((price - low) / (high - low)) * 100));
}

export const MarketScannerTab: React.FC<MarketScannerTabProps> = ({
  watchlist,
  theme = 'dark',
  isOnline,
  refreshNonce = 0,
  onAddSymbol,
  onViewChart,
}) => {
  const [category, setCategory] = useState<MainScannerTab>('52w_high');
  const [selectedSector, setSelectedSector] = useState<MarketSectorSummary | null>(null);
  const [selectedStock, setSelectedStock] = useState<MarketScannerItem | null>(null);
  const [exchange, setExchange] = useState<MarketScannerExchange>('NSE');
  const [search, setSearch] = useState('');
  const [items, setItems] = useState<MarketScannerItem[]>([]);
  const [sectors, setSectors] = useState<MarketSectorSummary[]>([]);
  const [totalCount, setTotalCount] = useState<number>(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [localRefresh, setLocalRefresh] = useState(0);

  const existingSet = useMemo(
    () => new Set(watchlist.map((w) => normalizeMarketSymbol(w.symbol))),
    [watchlist]
  );

  const effectiveApiCategory: MarketScannerCategory =
    category === 'sectors' ? (selectedSector ? 'sector' : 'sectors') : category;

  useEffect(() => {
    if (!isOnline) {
      setLoading(false);
      return;
    }

    const controller = new AbortController();
    let cancelled = false;
    setLoading(true);
    setError(null);

    fetchMarketScanner(effectiveApiCategory, exchange, controller.signal, {
      sector: selectedSector?.id,
      forceRefresh: localRefresh > 0,
    })
      .then((res) => {
        if (cancelled) return;
        if (effectiveApiCategory === 'sectors') {
          setSectors(Array.isArray(res.sectors) ? res.sectors : []);
          setItems([]);
        } else {
          setItems(res.items);
        }
        setTotalCount(res.totalCount);
      })
      .catch((err) => {
        if (cancelled || (err instanceof Error && err.name === 'AbortError')) return;
        setItems([]);
        setSectors([]);
        setTotalCount(0);
        setError(err instanceof Error ? err.message : 'Unable to load scanner list.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [effectiveApiCategory, selectedSector?.id, exchange, isOnline, refreshNonce, localRefresh]);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (i) =>
        i.name.toLowerCase().includes(q) ||
        i.ticker.toLowerCase().includes(q) ||
        i.symbol.toLowerCase().includes(q)
    );
  }, [items, search]);

  const filteredSectors = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return sectors;
    return sectors.filter(
      (s) =>
        s.label.toLowerCase().includes(q) ||
        (s.topStock ?? '').toLowerCase().includes(q)
    );
  }, [sectors, search]);

  const activeMeta = SCANNER_TABS.find((t) => t.id === category)!;
  const showingSectorGrid = category === 'sectors' && !selectedSector;

  return (
    <div className="space-y-5">
      {/* Scanner Header Card */}
      <section className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              {category === 'sectors' && selectedSector && (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedSector(null);
                    setSearch('');
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>All Sectors</span>
                </button>
              )}
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                {category === 'sectors' && selectedSector
                  ? selectedSector.label
                  : '52W High / Low, Movers & Sectors'}
              </h2>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300">
                {exchange} • {totalCount} stocks
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {category === 'sectors' && selectedSector
                ? `Top ${exchange} stocks in ${selectedSector.label} sorted by Market Cap. View-only.`
                : `${activeMeta.description}. Live during market hours (9:15 AM – 3:30 PM IST).`}
            </p>
          </div>

          <div className="flex items-center gap-2 self-start sm:self-auto">
            {/* Exchange Toggle: NSE | BSE */}
            <div className="inline-flex items-center p-0.5 rounded-xl bg-slate-100 dark:bg-slate-800">
              {(['NSE', 'BSE'] as MarketScannerExchange[]).map((ex) => (
                <button
                  key={ex}
                  type="button"
                  onClick={() => setExchange(ex)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                    exchange === ex
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {ex}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setLocalRefresh((n) => n + 1)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">Refresh</span>
            </button>
          </div>
        </div>

        {/* Category Pills */}
        <div className="flex flex-wrap gap-1.5">
          {SCANNER_TABS.map(({ id, label, Icon }) => {
            const active = category === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setCategory(id);
                  setSelectedSector(null);
                  setSearch('');
                }}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors ${
                  active
                    ? 'accent-bg text-white shadow-xs'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{label}</span>
              </button>
            );
          })}
        </div>

        {/* Search inside loaded list or sectors */}
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={
              showingSectorGrid
                ? 'Search sectors (e.g., Banking, IT, Pharma, Auto, Energy)...'
                : 'Filter this list by stock name or ticker...'
            }
            className="w-full pl-10 pr-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/50 text-xs sm:text-sm accent-ring"
          />
        </div>
      </section>

      {/* Main Content: Groww-Style Sector Grid OR Stock Table */}
      <section className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden shadow-xs">
        {!isOnline ? (
          <div className="py-14 px-6 flex flex-col items-center justify-center gap-2 text-center">
            <WifiOff className="w-7 h-7 text-slate-400" />
            <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
              Live scanner &amp; sectors unavailable offline
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Connect to the internet to load live NSE &amp; BSE stocks.
            </p>
          </div>
        ) : loading && (showingSectorGrid ? sectors.length === 0 : items.length === 0) ? (
          <div className="py-14 flex items-center justify-center gap-2 text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            <Loader2 className="w-4 h-4 animate-spin accent-text" />
            <span>
              Loading {exchange}{' '}
              {showingSectorGrid
                ? 'Sectors'
                : selectedSector
                  ? selectedSector.label
                  : activeMeta.label}
              ...
            </span>
          </div>
        ) : error ? (
          <div className="py-12 px-6 text-center space-y-2.5">
            <p className="text-xs sm:text-sm text-rose-600 dark:text-rose-400">{error}</p>
            <button
              type="button"
              onClick={() => setLocalRefresh((n) => n + 1)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Retry</span>
            </button>
          </div>
        ) : showingSectorGrid ? (
          <div className="p-4 sm:p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {filteredSectors.map((sec) => {
              const isUp = sec.avgChangePercent >= 0;
              const totalBreadth = Math.max(1, sec.gainers + sec.losers);
              const gainerPct = (sec.gainers / totalBreadth) * 100;
              return (
                <button
                  key={sec.id}
                  type="button"
                  data-testid={`sector-card-${sec.id}`}
                  onClick={() => {
                    setSelectedSector(sec);
                    setSearch('');
                  }}
                  className="text-left rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40 hover:border-indigo-400/60 dark:hover:border-indigo-500/50 p-4 space-y-3 transition-all"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                        {sec.label}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                        {sec.count} stocks{sec.topStock ? ` • Lead: ${sec.topStock}` : ''}
                      </div>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[11px] font-bold tabular-nums shrink-0 ${
                        isUp
                          ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300'
                          : 'bg-rose-100 text-rose-700 dark:bg-rose-500/20 dark:text-rose-300'
                      }`}
                    >
                      {isUp ? '+' : ''}
                      {sec.avgChangePercent.toFixed(2)}%
                    </span>
                  </div>

                  {/* Advance / Decline breadth bar */}
                  <div className="space-y-1">
                    <div className="h-1.5 rounded-full bg-rose-200 dark:bg-rose-500/30 overflow-hidden">
                      <div
                        className="h-full bg-emerald-500 rounded-full"
                        style={{ width: `${gainerPct}%` }}
                      />
                    </div>
                    <div className="flex justify-between text-[10px] font-medium tabular-nums">
                      <span className="text-emerald-600 dark:text-emerald-400">
                        {sec.gainers} Up
                      </span>
                      <span className="text-rose-600 dark:text-rose-400">
                        {sec.losers} Down
                      </span>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="py-12 text-center text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            No stocks matched right now. Try switching exchange (NSE ↔ BSE) or category.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-100 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/40 text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  <th className="py-3 px-4 font-semibold">Stock</th>
                  <th className="py-3 px-3 font-semibold text-right">Price</th>
                  <th className="py-3 px-3 font-semibold text-right">Change</th>
                  <th className="py-3 px-3 font-semibold min-w-[160px]">52W Range</th>
                  <th className="py-3 px-3 font-semibold text-right">Volume</th>
                  <th className="py-3 px-3 font-semibold text-right hidden md:table-cell">Mkt Cap</th>
                  <th className="py-3 px-4 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-xs sm:text-sm">
                {filteredItems.map((item) => {
                  const isUp = (item.changePercent ?? 0) >= 0;
                  const bseChartSymbol = `BSE:${item.ticker}`;
                  const added =
                    existingSet.has(normalizeMarketSymbol(item.symbol)) ||
                    existingSet.has(normalizeMarketSymbol(bseChartSymbol));
                  const pos = compute52wPos(item.week52Low, item.week52High, item.price);

                  return (
                    <tr
                      key={item.symbol}
                      onClick={() => setSelectedStock(item)}
                      className="cursor-pointer hover:bg-slate-50/90 dark:hover:bg-slate-800/60 transition-colors"
                    >
                      <td className="py-3 px-4 max-w-[220px]">
                        <div className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {item.name}
                        </div>
                        <div className="flex items-center gap-1.5 mt-0.5">
                          <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                            {item.ticker}
                          </span>
                          <span
                            className={`px-1.5 py-0.2 rounded text-[9px] font-semibold uppercase ${
                              item.exchange === 'BSE'
                                ? 'bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300'
                                : 'bg-sky-100 text-sky-700 dark:bg-sky-500/20 dark:text-sky-300'
                            }`}
                          >
                            {item.exchange}
                          </span>
                        </div>
                      </td>

                      <td className="py-3 px-3 text-right font-bold tabular-nums text-slate-900 dark:text-slate-100 whitespace-nowrap">
                        {formatInr(item.price)}
                      </td>

                      <td className="py-3 px-3 text-right whitespace-nowrap">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold tabular-nums ${
                            isUp
                              ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300'
                              : 'bg-rose-100 text-rose-700 dark:bg-rose-500/20 dark:text-rose-300'
                          }`}
                        >
                          {isUp ? '+' : ''}
                          {item.changePercent !== null ? `${item.changePercent.toFixed(2)}%` : '—'}
                        </span>
                      </td>

                      <td className="py-3 px-3">
                        <div className="space-y-1 min-w-[140px]">
                          <div className="flex justify-between text-[10px] text-slate-500 dark:text-slate-400 tabular-nums">
                            <span>{formatInr(item.week52Low)}</span>
                            <span>{formatInr(item.week52High)}</span>
                          </div>
                          <div className="relative h-1.5 rounded-full bg-slate-200 dark:bg-slate-700">
                            <div
                              className={`h-full rounded-full ${
                                category === '52w_low'
                                  ? 'bg-rose-500'
                                  : category === '52w_high'
                                    ? 'bg-emerald-500'
                                    : 'accent-bg'
                              }`}
                              style={{ width: `${pos}%` }}
                            />
                            <span
                              className="w-2 h-2 rounded-full bg-white dark:bg-slate-900 border-2 border-slate-900 dark:border-white absolute top-1/2 -translate-y-1/2 -translate-x-1/2"
                              style={{ left: `${pos}%` }}
                            />
                          </div>
                        </div>
                      </td>

                      <td className="py-3 px-3 text-right font-medium tabular-nums text-slate-700 dark:text-slate-300 whitespace-nowrap">
                        {formatIndianCompact(item.volume)}
                      </td>

                      <td className="py-3 px-3 text-right text-slate-500 dark:text-slate-400 tabular-nums whitespace-nowrap hidden md:table-cell">
                        {item.marketCap ? formatIndianCompact(item.marketCap, '₹') : '—'}
                      </td>

                      <td className="py-3 px-4">
                        <div
                          className="flex items-center justify-end gap-1.5"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <button
                            type="button"
                            onClick={() => setSelectedStock(item)}
                            title={`Open ${item.ticker} chart & data`}
                            className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                          >
                            <LineChart className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={added}
                            onClick={() =>
                              onAddSymbol({
                                symbol: bseChartSymbol,
                                label: item.name,
                                region: 'india',
                              })
                            }
                            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-medium ${
                              added
                                ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300 cursor-default'
                                : 'accent-bg text-white'
                            }`}
                          >
                            {added ? <Check className="w-3 h-3" /> : <Plus className="w-3 h-3" />}
                            <span className="hidden sm:inline">{added ? 'Added' : 'Watch'}</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Stock Detail Modal: Live Chart + Full Data on click */}
      <StockDetailModal
        stock={selectedStock}
        theme={theme}
        isOnline={isOnline}
        alreadyAdded={
          selectedStock
            ? existingSet.has(normalizeMarketSymbol(selectedStock.symbol)) ||
              existingSet.has(normalizeMarketSymbol(`BSE:${selectedStock.ticker}`))
            : false
        }
        onClose={() => setSelectedStock(null)}
        onAddSymbol={onAddSymbol}
        onOpenFullChart={onViewChart}
      />
    </div>
  );
};
