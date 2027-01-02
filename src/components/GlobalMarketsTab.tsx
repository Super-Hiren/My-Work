import React, { useMemo, useState } from 'react';
import { Globe, LineChart, Plus, Search, WifiOff, RefreshCw, Check } from 'lucide-react';
import type { MarketSymbol, ThemeMode } from '../types/workspace';
import {
  PRESET_MARKET_SYMBOLS,
  TRADINGVIEW_WIDGET_SCRIPTS,
  buildGlobalMarketOverviewConfig,
  normalizeMarketSymbol,
} from '../lib/markets';
import { TradingViewWidget } from './TradingViewWidget';

interface GlobalMarketsTabProps {
  theme: ThemeMode;
  isOnline: boolean;
  refreshNonce: number;
  watchlist: MarketSymbol[];
  onRetry: () => void;
  onViewChart: (symbol: string) => void;
  onAddSymbol: (item: MarketSymbol) => void;
}

const GROUP_SECTIONS: { id: 'indices' | 'tech' | 'commodities' | 'crypto' | 'india'; title: string; symbols: string[] }[] = [
  {
    id: 'indices',
    title: 'Global Indices (US, Europe & Asia)',
    symbols: [
      'FOREXCOM:SPXUSD',
      'FOREXCOM:NSXUSD',
      'FOREXCOM:DJI',
      'FOREXCOM:UKXGBP',
      'FOREXCOM:GRXEUR',
      'TVC:NI225',
      'TVC:HSI',
      'TVC:SHCOMP',
      'TVC:KOSPI',
      'TVC:CAC40',
      'TVC:VIX',
    ],
  },
  {
    id: 'commodities',
    title: 'Gold, Silver, Crude Oil & Forex',
    symbols: [
      'OANDA:XAUUSD',
      'TVC:SILVER',
      'TVC:USOIL',
      'TVC:UKOIL',
      'TVC:NGAS',
      'FX_IDC:USDINR',
      'TVC:DXY',
      'FX:EURUSD',
      'FX:GBPUSD',
      'FX:USDJPY',
      'TVC:US10Y',
    ],
  },
  {
    id: 'tech',
    title: 'US Tech Giants',
    symbols: [
      'NASDAQ:AAPL',
      'NASDAQ:NVDA',
      'NASDAQ:MSFT',
      'NASDAQ:GOOGL',
      'NASDAQ:AMZN',
      'NASDAQ:META',
      'NASDAQ:TSLA',
      'NASDAQ:NFLX',
      'NASDAQ:AMD',
      'NYSE:BRK.B',
    ],
  },
  {
    id: 'crypto',
    title: 'Crypto',
    symbols: [
      'BINANCE:BTCUSDT',
      'BINANCE:ETHUSDT',
      'BINANCE:SOLUSDT',
      'BINANCE:XRPUSDT',
      'BINANCE:BNBUSDT',
      'BINANCE:DOGEUSDT',
    ],
  },
  {
    id: 'india',
    title: 'Popular Indian (BSE — No Code Needed)',
    symbols: PRESET_MARKET_SYMBOLS.filter((p) => p.region === 'india').map((p) => p.symbol),
  },
];

export const GlobalMarketsTab: React.FC<GlobalMarketsTabProps> = ({
  theme,
  isOnline,
  refreshNonce,
  watchlist,
  onRetry,
  onViewChart,
  onAddSymbol,
}) => {
  const [searchQuery, setSearchQuery] = useState('');

  const presetMap = useMemo(
    () => new Map(PRESET_MARKET_SYMBOLS.map((item) => [item.symbol, item])),
    []
  );

  const existingSet = useMemo(
    () => new Set(watchlist.map((item) => normalizeMarketSymbol(item.symbol))),
    [watchlist]
  );

  const overviewConfig = useMemo(
    () => buildGlobalMarketOverviewConfig(theme),
    [theme, refreshNonce]
  );

  const q = searchQuery.trim().toLowerCase();

  return (
    <div className="space-y-6">
      {/* Live Global Overview Widget — ZERO ticker codes needed */}
      <section className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3.5 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <Globe className="w-4 h-4 accent-text" />
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Live Global Market Pulse
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                US, Europe, Asia, Gold, Crude Oil, USD/INR, Dollar Index &amp; Crypto — no symbol codes needed.
              </p>
            </div>
          </div>
        </div>

        {isOnline ? (
          <TradingViewWidget
            scriptSrc={TRADINGVIEW_WIDGET_SCRIPTS.marketOverview}
            config={overviewConfig}
            height={540}
            attributionLabel="Global market overview"
            testId="tv-global-overview"
          />
        ) : (
          <div className="h-[300px] flex flex-col items-center justify-center gap-3 p-6 text-center bg-slate-50/70 dark:bg-slate-800/30">
            <WifiOff className="w-7 h-7 text-slate-400" />
            <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
              Global markets require internet connection.
            </p>
            <button
              type="button"
              onClick={onRetry}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Retry</span>
            </button>
          </div>
        )}
      </section>

      {/* One-Click Browse & Add Catalog (Search by Simple Name — No Code Memorizing!) */}
      <section className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Browse Popular Markets (1-Click Chart &amp; Watchlist)
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Search by simple name like &ldquo;Gold&rdquo;, &ldquo;Oil&rdquo;, &ldquo;Dollar&rdquo;, &ldquo;Tata&rdquo;, or &ldquo;Apple&rdquo; — no need to remember codes!
            </p>
          </div>
          <div className="relative sm:w-64">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search Gold, Reliance, Apple..."
              aria-label="Search popular markets"
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/60 text-xs sm:text-sm accent-ring"
            />
          </div>
        </div>

        <div className="space-y-5">
          {GROUP_SECTIONS.map((section) => {
            const items = section.symbols
              .map((sym) => presetMap.get(sym))
              .filter((item): item is MarketSymbol => Boolean(item))
              .filter(
                (item) =>
                  !q ||
                  item.label.toLowerCase().includes(q) ||
                  item.symbol.toLowerCase().includes(q) ||
                  section.title.toLowerCase().includes(q)
              );

            if (items.length === 0) return null;

            return (
              <div key={section.id} className="space-y-2.5">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  {section.title}
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  {items.map((item) => {
                    const added = existingSet.has(normalizeMarketSymbol(item.symbol));
                    return (
                      <div
                        key={item.symbol}
                        className="flex items-center justify-between gap-2 p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30"
                      >
                        <button
                          type="button"
                          onClick={() => onViewChart(item.symbol)}
                          className="min-w-0 flex-1 text-left group"
                        >
                          <div className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-100 truncate group-hover:accent-text">
                            {item.label}
                          </div>
                          <div className="text-[11px] font-mono text-slate-400 truncate">
                            {item.symbol}
                          </div>
                        </button>

                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => onViewChart(item.symbol)}
                            title="Open live chart"
                            className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-800"
                          >
                            <LineChart className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={added}
                            onClick={() => onAddSymbol(item)}
                            title={added ? 'Already in Watchlist' : 'Add to Watchlist'}
                            className={`inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-[11px] font-medium transition-colors ${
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
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
};
