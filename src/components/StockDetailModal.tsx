import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  Check,
  ExternalLink,
  LineChart,
  Loader2,
  Plus,
  TrendingDown,
  TrendingUp,
  WifiOff,
} from 'lucide-react';
import type { MarketSymbol, ThemeMode } from '../types/workspace';
import {
  TRADINGVIEW_WIDGET_SCRIPTS,
  buildAdvancedChartConfig,
  buildTradingViewSymbolUrl,
} from '../lib/markets';
import {
  fetchStockQuote,
  type MarketScannerItem,
  type StockQuoteSnapshot,
} from '../lib/marketNews';
import { Modal } from './Modal';
import { TradingViewWidget } from './TradingViewWidget';

interface StockDetailModalProps {
  stock: MarketScannerItem | null;
  theme: ThemeMode;
  isOnline: boolean;
  alreadyAdded: boolean;
  onClose: () => void;
  onAddSymbol: (item: MarketSymbol) => void;
  onOpenFullChart: (symbol: string) => void;
}

function formatInr(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  return `₹${value.toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function formatIndianCompact(value: number | null | undefined, prefix = ''): string {
  if (value === null || value === undefined || !Number.isFinite(value) || value <= 0) return '—';
  if (value >= 1_00_00_000) return `${prefix}${(value / 1_00_00_000).toFixed(2)} Cr`;
  if (value >= 1_00_000) return `${prefix}${(value / 1_00_000).toFixed(2)} L`;
  if (value >= 1_000) return `${prefix}${(value / 1_000).toFixed(1)} K`;
  return `${prefix}${value.toLocaleString('en-IN')}`;
}

function rangePercent(low: number | null, high: number | null, current: number): number {
  if (low === null || high === null || high <= low) return 50;
  return Math.max(0, Math.min(100, ((current - low) / (high - low)) * 100));
}

export const StockDetailModal: React.FC<StockDetailModalProps> = ({
  stock,
  theme,
  isOnline,
  alreadyAdded,
  onClose,
  onAddSymbol,
  onOpenFullChart,
}) => {
  const [liveQuote, setLiveQuote] = useState<StockQuoteSnapshot | null>(null);
  const [loadingQuote, setLoadingQuote] = useState(false);

  const bseSymbol = stock ? `BSE:${stock.ticker}` : '';

  useEffect(() => {
    if (!stock || !isOnline) {
      setLiveQuote(null);
      setLoadingQuote(false);
      return;
    }

    const controller = new AbortController();
    let cancelled = false;
    setLoadingQuote(true);
    setLiveQuote(null);

    fetchStockQuote(stock.symbol, controller.signal)
      .then((data) => {
        if (!cancelled) setLiveQuote(data);
      })
      .catch(() => {
        // Keep instant scanner row values if quote enrichment fails
      })
      .finally(() => {
        if (!cancelled) setLoadingQuote(false);
      });

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [stock?.symbol, isOnline]);

  const chartConfig = useMemo(
    () => (bseSymbol ? buildAdvancedChartConfig(bseSymbol, theme) : {}),
    [bseSymbol, theme]
  );

  if (!stock) return null;

  const price = liveQuote?.price ?? stock.price;
  const change = liveQuote?.change ?? stock.change;
  const changePercent = liveQuote?.changePercent ?? stock.changePercent;
  const open = liveQuote?.open ?? null;
  const prevClose = liveQuote?.previousClose ?? null;
  const dayLow = liveQuote?.dayLow ?? null;
  const dayHigh = liveQuote?.dayHigh ?? null;
  const week52Low = liveQuote?.week52Low ?? stock.week52Low;
  const week52High = liveQuote?.week52High ?? stock.week52High;
  const volume = liveQuote?.volume ?? stock.volume;
  const marketCap = stock.marketCap;
  const isUp = (changePercent ?? change ?? 0) >= 0;
  const dayPos = rangePercent(dayLow, dayHigh, price);
  const w52Pos = rangePercent(week52Low, week52High, price);
  const from52HighPct =
    week52High && week52High > 0
      ? (((price - week52High) / week52High) * 100).toFixed(1)
      : null;

  const researchLinks = [
    {
      label: 'TradingView',
      url: buildTradingViewSymbolUrl(stock.symbol),
    },
    {
      label: 'Screener',
      url: `https://www.screener.in/company/${encodeURIComponent(stock.ticker)}/consolidated/`,
    },
    {
      label: 'NSE Quote',
      url: `https://www.nseindia.com/get-quotes/equity?symbol=${encodeURIComponent(stock.ticker)}`,
    },
    {
      label: 'BSE Search',
      url: `https://www.bseindia.com/stock-share-price/search/${encodeURIComponent(stock.ticker)}/`,
    },
  ];

  return (
    <Modal
      open={Boolean(stock)}
      onClose={onClose}
      title={stock.name}
      description={`${stock.exchange}:${stock.ticker} • Live Chart & Key Data (View-Only)`}
      maxWidthClass="max-w-3xl"
    >
      <div
        data-testid="stock-detail-modal"
        className="max-h-[76vh] overflow-y-auto pr-1 space-y-4"
      >
        {/* Price Header + Quick Actions */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-baseline flex-wrap gap-2.5">
            <span className="text-2xl sm:text-3xl font-bold tabular-nums text-slate-900 dark:text-slate-100">
              {formatInr(price)}
            </span>
            {changePercent !== null && (
              <span
                className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold tabular-nums ${
                  isUp
                    ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300'
                    : 'bg-rose-100 text-rose-700 dark:bg-rose-500/20 dark:text-rose-300'
                }`}
              >
                {isUp ? (
                  <TrendingUp className="w-3.5 h-3.5" />
                ) : (
                  <TrendingDown className="w-3.5 h-3.5" />
                )}
                <span>
                  {change !== null ? `${isUp ? '+' : ''}${change.toFixed(2)} ` : ''}
                  ({isUp ? '+' : ''}
                  {changePercent.toFixed(2)}%)
                </span>
              </span>
            )}
            {loadingQuote && <Loader2 className="w-3.5 h-3.5 animate-spin text-slate-400" />}
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={alreadyAdded}
              onClick={() =>
                onAddSymbol({
                  symbol: bseSymbol,
                  label: stock.name,
                  region: 'india',
                })
              }
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold ${
                alreadyAdded
                  ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300 cursor-default'
                  : 'accent-bg text-white'
              }`}
            >
              {alreadyAdded ? <Check className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
              <span>{alreadyAdded ? 'In Watchlist' : 'Add to Watchlist'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                onOpenFullChart(bseSymbol);
                onClose();
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <LineChart className="w-3.5 h-3.5" />
              <span>Full Chart</span>
            </button>
          </div>
        </div>

        {/* Interactive Chart */}
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden bg-slate-50/50 dark:bg-slate-950/40">
          {isOnline ? (
            <TradingViewWidget
              scriptSrc={TRADINGVIEW_WIDGET_SCRIPTS.advancedChart}
              config={chartConfig}
              height={320}
              attributionLabel={bseSymbol}
              attributionUrl={buildTradingViewSymbolUrl(bseSymbol)}
              testId="stock-detail-chart"
            />
          ) : (
            <div className="h-[240px] flex flex-col items-center justify-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <WifiOff className="w-6 h-6 text-slate-400" />
              <span>Chart unavailable offline</span>
            </div>
          )}
        </div>

        {/* Key Stock Data Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5 text-xs">
          <div className="rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/70 dark:border-slate-800 px-3 py-2.5">
            <div className="text-[10px] uppercase tracking-wider text-slate-400">Open</div>
            <div className="font-semibold text-slate-900 dark:text-slate-100 tabular-nums mt-0.5">
              {formatInr(open)}
            </div>
          </div>
          <div className="rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/70 dark:border-slate-800 px-3 py-2.5">
            <div className="text-[10px] uppercase tracking-wider text-slate-400">Prev Close</div>
            <div className="font-semibold text-slate-900 dark:text-slate-100 tabular-nums mt-0.5">
              {formatInr(prevClose)}
            </div>
          </div>
          <div className="rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/70 dark:border-slate-800 px-3 py-2.5">
            <div className="flex items-center gap-1 text-[10px] uppercase tracking-wider text-slate-400">
              <Activity className="w-3 h-3 text-sky-500" />
              <span>Volume</span>
            </div>
            <div className="font-semibold text-slate-900 dark:text-slate-100 tabular-nums mt-0.5">
              {formatIndianCompact(volume)}
            </div>
          </div>
          <div className="rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/70 dark:border-slate-800 px-3 py-2.5">
            <div className="text-[10px] uppercase tracking-wider text-slate-400">Market Cap</div>
            <div className="font-semibold text-slate-900 dark:text-slate-100 tabular-nums mt-0.5">
              {marketCap ? formatIndianCompact(marketCap, '₹') : '—'}
            </div>
          </div>
          <div className="rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/70 dark:border-slate-800 px-3 py-2.5">
            <div className="text-[10px] uppercase tracking-wider text-slate-400">From 52W High</div>
            <div className="font-semibold text-slate-900 dark:text-slate-100 tabular-nums mt-0.5">
              {from52HighPct !== null ? `${from52HighPct}%` : '—'}
            </div>
          </div>
        </div>

        {/* Day & 52-Week Range Bars */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-[11px]">
          <div className="rounded-xl bg-slate-50/70 dark:bg-slate-800/30 border border-slate-200/70 dark:border-slate-800 p-3 space-y-1.5">
            <div className="flex justify-between text-slate-500 dark:text-slate-400 tabular-nums">
              <span>
                Day Low: <strong className="text-slate-800 dark:text-slate-200">{formatInr(dayLow)}</strong>
              </span>
              <span>
                Day High: <strong className="text-slate-800 dark:text-slate-200">{formatInr(dayHigh)}</strong>
              </span>
            </div>
            <div className="relative h-1.5 rounded-full bg-slate-200 dark:bg-slate-700">
              <div
                className={`h-full rounded-full ${isUp ? 'bg-emerald-500' : 'bg-rose-500'}`}
                style={{ width: `${dayPos}%` }}
              />
              <span
                className="w-2.5 h-2.5 rounded-full bg-white dark:bg-slate-900 border-2 border-slate-900 dark:border-white absolute top-1/2 -translate-y-1/2 -translate-x-1/2"
                style={{ left: `${dayPos}%` }}
              />
            </div>
          </div>

          <div className="rounded-xl bg-slate-50/70 dark:bg-slate-800/30 border border-slate-200/70 dark:border-slate-800 p-3 space-y-1.5">
            <div className="flex justify-between text-slate-500 dark:text-slate-400 tabular-nums">
              <span>
                52W Low: <strong className="text-slate-800 dark:text-slate-200">{formatInr(week52Low)}</strong>
              </span>
              <span>
                52W High: <strong className="text-slate-800 dark:text-slate-200">{formatInr(week52High)}</strong>
              </span>
            </div>
            <div className="relative h-1.5 rounded-full bg-slate-200 dark:bg-slate-700">
              <div className="h-full rounded-full accent-bg" style={{ width: `${w52Pos}%` }} />
              <span
                className="w-2.5 h-2.5 rounded-full bg-white dark:bg-slate-900 border-2 border-slate-900 dark:border-white absolute top-1/2 -translate-y-1/2 -translate-x-1/2"
                style={{ left: `${w52Pos}%` }}
              />
            </div>
          </div>
        </div>

        {/* Quick Fundamental / Research Links */}
        <div className="flex flex-wrap items-center gap-2 pt-1">
          {researchLinks.map((lnk) => (
            <a
              key={lnk.label}
              href={lnk.url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <span>{lnk.label}</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          ))}
        </div>
      </div>
    </Modal>
  );
};
