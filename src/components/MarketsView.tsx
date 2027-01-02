import React, { useEffect, useMemo, useState } from 'react';
import {
  Briefcase,
  Calculator,
  Clock,
  ExternalLink,
  Flame,
  Globe,
  LineChart,
  Newspaper,
  Plus,
  RefreshCw,
  RotateCcw,
  Target,
  Trash2,
  TrendingUp,
  WifiOff,
  List,
  Info,
} from 'lucide-react';
import type {
  MarketHolding,
  MarketJournalItem,
  MarketRegion,
  MarketSymbol,
  ThemeMode,
} from '../types/workspace';
import {
  DEFAULT_MARKET_INDICES,
  INDIA_MARKET_NEWS_LINKS,
  MARKET_REGIONS,
  TRADINGVIEW_WIDGET_SCRIPTS,
  buildAdvancedChartConfig,
  buildMarketQuotesConfig,
  buildTickerTapeConfig,
  buildTradingViewSymbolUrl,
  deriveSymbolLabel,
  hasNseSymbols,
  inferRegionFromSymbol,
  isValidTradingViewSymbol,
  normalizeMarketSymbol,
} from '../lib/markets';
import { TradingViewWidget } from './TradingViewWidget';
import { MarketNewsPanel } from './MarketNewsPanel';
import { GlobalMarketsTab } from './GlobalMarketsTab';
import { MarketPortfolioTab, type MarketHoldingInput } from './MarketPortfolioTab';
import { MarketCalculatorsTab } from './MarketCalculatorsTab';
import { MarketJournalTab, type MarketJournalInput } from './MarketJournalTab';
import { LiveStockSearchBox } from './LiveStockSearchBox';
import { MarketScannerTab } from './MarketScannerTab';
import { EconomicCalendarPanel } from './EconomicCalendarPanel';
import { getMarketSessionStatus } from '../lib/marketTools';
import { Modal } from './Modal';

export type MarketsTab =
  | 'overview'
  | 'global'
  | 'watchlist'
  | 'scanner'
  | 'news'
  | 'portfolio'
  | 'tools'
  | 'journal';

interface MarketsViewProps {
  watchlist: MarketSymbol[];
  theme: ThemeMode;
  currency?: string;
  holdings?: MarketHolding[];
  journal?: MarketJournalItem[];
  initialTab?: MarketsTab;
  onConsumeInitialTab?: () => void;
  onAddSymbol: (item: MarketSymbol) => void;
  onRemoveSymbol: (symbol: string) => void;
  onResetWatchlist: () => void;
  onConvertNseToBse?: () => void;
  onSaveHolding?: (input: MarketHoldingInput) => void;
  onDeleteHolding?: (id: string) => void;
  onAddJournalItem?: (input: MarketJournalInput) => void;
  onToggleJournalItem?: (id: string) => void;
  onDeleteJournalItem?: (id: string) => void;
}

const REGION_BADGE_CLASS: Record<MarketRegion, string> = {
  india: 'bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300',
  global: 'bg-indigo-100 text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-300',
  crypto: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300',
  commodities: 'bg-cyan-100 text-cyan-700 dark:bg-cyan-500/20 dark:text-cyan-300',
};

export const MarketsView: React.FC<MarketsViewProps> = ({
  watchlist,
  theme,
  currency = '₹',
  holdings = [],
  journal = [],
  initialTab,
  onConsumeInitialTab,
  onAddSymbol,
  onRemoveSymbol,
  onResetWatchlist,
  onConvertNseToBse,
  onSaveHolding,
  onDeleteHolding,
  onAddJournalItem,
  onToggleJournalItem,
  onDeleteJournalItem,
}) => {
  const [activeTab, setActiveTab] = useState<MarketsTab>(initialTab ?? 'overview');
  const [marketStatus, setMarketStatus] = useState(() => getMarketSessionStatus());

  useEffect(() => {
    const id = window.setInterval(() => setMarketStatus(getMarketSessionStatus()), 60_000);
    return () => window.clearInterval(id);
  }, []);
  const [regionFilter, setRegionFilter] = useState<'all' | MarketRegion>('all');
  const [selectedSymbol, setSelectedSymbol] = useState<string>(
    watchlist[0]?.symbol ?? 'BSE:SENSEX'
  );
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [refreshNonce, setRefreshNonce] = useState(0);

  // Add Symbol Modal
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [symbolInput, setSymbolInput] = useState('');
  const [labelInput, setLabelInput] = useState('');
  const [regionInput, setRegionInput] = useState<MarketRegion>('india');
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (initialTab) {
      setActiveTab(initialTab);
      onConsumeInitialTab?.();
    }
  }, [initialTab, onConsumeInitialTab]);

  // Keep selectedSymbol valid when watchlist changes
  useEffect(() => {
    if (watchlist.length === 0) return;
    if (!watchlist.some((item) => item.symbol === selectedSymbol)) {
      setSelectedSymbol(watchlist[0].symbol);
    }
  }, [watchlist, selectedSymbol]);

  // Track connectivity so offline mode shows a clear fallback state
  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  const filteredWatchlist = useMemo(
    () =>
      regionFilter === 'all'
        ? watchlist
        : watchlist.filter((item) => item.region === regionFilter),
    [watchlist, regionFilter]
  );

  const activeWatchlistEntry = useMemo(
    () => watchlist.find((item) => item.symbol === selectedSymbol),
    [watchlist, selectedSymbol]
  );

  const existingSymbolSet = useMemo(
    () => new Set(watchlist.map((item) => normalizeMarketSymbol(item.symbol))),
    [watchlist]
  );

  const containsNseSymbols = useMemo(() => hasNseSymbols(watchlist), [watchlist]);

  const tickerTapeConfig = useMemo(
    () => buildTickerTapeConfig(watchlist, theme),
    [watchlist, theme, refreshNonce]
  );

  // Build separate TradingView quotes tables for each Indices category (India, Global, Crypto, Commodities)
  const indexRegions = useMemo(
    () =>
      regionFilter === 'all'
        ? MARKET_REGIONS
        : MARKET_REGIONS.filter((r) => r.id === regionFilter),
    [regionFilter]
  );

  const indicesConfigs = useMemo(() => {
    const out: Record<MarketRegion, { count: number; config: Record<string, unknown> }> = {
      india: { count: 0, config: {} },
      global: { count: 0, config: {} },
      crypto: { count: 0, config: {} },
      commodities: { count: 0, config: {} },
    };
    for (const regionMeta of MARKET_REGIONS) {
      const items = DEFAULT_MARKET_INDICES.filter((s) => s.region === regionMeta.id);
      out[regionMeta.id] = {
        count: items.length,
        config: buildMarketQuotesConfig(items, theme, regionMeta.id),
      };
    }
    return out;
  }, [theme, refreshNonce]);

  const advancedChartConfig = useMemo(
    () => buildAdvancedChartConfig(selectedSymbol, theme),
    [selectedSymbol, theme, refreshNonce]
  );

  const openAddModal = () => {
    setSymbolInput('');
    setLabelInput('');
    setRegionInput('india');
    setFormError(null);
    setAddModalOpen(true);
  };

  const handleAddSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const normalized = normalizeMarketSymbol(symbolInput);
    if (!isValidTradingViewSymbol(normalized)) {
      setFormError('Enter a valid TradingView symbol (e.g. NSE:INFY, BSE:TCS, NASDAQ:GOOGL).');
      return;
    }
    if (existingSymbolSet.has(normalized)) {
      setFormError(`${normalized} is already in your watchlist.`);
      return;
    }
    const label = labelInput.trim() || deriveSymbolLabel(normalized);
    onAddSymbol({ symbol: normalized, label, region: regionInput });
    setSelectedSymbol(normalized);
    setAddModalOpen(false);
  };

  const handleSelectSymbolForChart = (symbol: string) => {
    setSelectedSymbol(symbol);
    setActiveTab('overview');
  };

  const renderOfflineFallback = (heightClass: string, title: string) => (
    <div
      className={`${heightClass} flex flex-col items-center justify-center gap-3 p-6 text-center bg-slate-50/70 dark:bg-slate-800/30 rounded-xl`}
    >
      <WifiOff className="w-7 h-7 text-slate-400" />
      <div className="space-y-1">
        <p className="text-sm font-medium text-slate-700 dark:text-slate-200">{title}</p>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Connect to the internet to load live market prices and stock news.
        </p>
      </div>
      <button
        type="button"
        onClick={() => {
          setIsOnline(typeof navigator !== 'undefined' ? navigator.onLine : true);
          setRefreshNonce((n) => n + 1);
        }}
        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
      >
        <RefreshCw className="w-3.5 h-3.5" />
        <span>Retry</span>
      </button>
    </div>
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <h1 className="text-xl sm:text-2xl font-semibold text-slate-900 dark:text-slate-100">
              Markets &amp; News
            </h1>
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300">
              <TrendingUp className="w-3 h-3" />
              View-Only
            </span>
          </div>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            Live Global &amp; Indian stock market charts, watchlist, and stock market news. No trading actions.
          </p>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setRefreshNonce((n) => n + 1)}
            title="Reload live widgets"
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <RefreshCw className="w-4 h-4" />
            <span className="hidden sm:inline">Refresh</span>
          </button>
          <button
            type="button"
            onClick={openAddModal}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl accent-bg text-white text-xs sm:text-sm font-medium"
          >
            <Plus className="w-4 h-4" />
            <span>Add Symbol</span>
          </button>
        </div>
      </div>

      {/* NSE Embed Restriction Notice */}
      {containsNseSymbols && (
        <div className="rounded-2xl border border-amber-200 dark:border-amber-500/30 bg-amber-50/90 dark:bg-amber-500/10 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs sm:text-sm text-amber-900 dark:text-amber-200">
          <div className="flex items-start gap-2.5">
            <Info className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
            <span>
              TradingView blocks <strong>NSE:</strong> tickers (red <strong>!</strong>) inside embedded widgets due to exchange licensing. Switch them to <strong>BSE:</strong> equivalents (like <code>BSE:SENSEX</code>, <code>BSE:RELIANCE</code>) to load data.
            </span>
          </div>
          {onConvertNseToBse && (
            <button
              type="button"
              onClick={onConvertNseToBse}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-medium shrink-0 self-end sm:self-auto"
            >
              <span>Switch NSE → BSE</span>
            </button>
          )}
        </div>
      )}

      {/* Offline Notice */}
      {!isOnline && (
        <div className="rounded-2xl border border-amber-200 dark:border-amber-500/30 bg-amber-50/90 dark:bg-amber-500/10 px-4 py-3 flex items-center gap-2.5 text-xs sm:text-sm text-amber-900 dark:text-amber-200">
          <WifiOff className="w-4 h-4 shrink-0 text-amber-600 dark:text-amber-400" />
          <span>
            You appear to be offline. Live TradingView charts, quotes, and stock market news require an internet connection.
          </span>
        </div>
      )}

      {/* Live India & US Market Session Status Strip */}
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300">
          <Clock className="w-3.5 h-3.5 accent-text" />
          <span className="font-medium tabular-nums">{marketStatus.istTimeLabel}</span>
        </span>
        <span
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full font-medium border ${
            marketStatus.indiaOpen
              ? 'bg-emerald-50 border-emerald-200 text-emerald-700 dark:bg-emerald-500/15 dark:border-emerald-500/30 dark:text-emerald-300'
              : 'bg-slate-100 border-slate-200 text-slate-600 dark:bg-slate-800 dark:border-slate-700 dark:text-slate-400'
          }`}
        >
          <span
            className={`w-2 h-2 rounded-full ${
              marketStatus.indiaOpen ? 'bg-emerald-500 animate-pulse' : 'bg-slate-400'
            }`}
          />
          <span>India (BSE/NSE): {marketStatus.indiaLabel}</span>
        </span>
        <span
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full font-medium border ${
            marketStatus.usOpen
              ? 'bg-emerald-50 border-emerald-200 text-emerald-700 dark:bg-emerald-500/15 dark:border-emerald-500/30 dark:text-emerald-300'
              : 'bg-slate-100 border-slate-200 text-slate-600 dark:bg-slate-800 dark:border-slate-700 dark:text-slate-400'
          }`}
        >
          <span
            className={`w-2 h-2 rounded-full ${
              marketStatus.usOpen ? 'bg-emerald-500 animate-pulse' : 'bg-slate-400'
            }`}
          />
          <span>US (NASDAQ/NYSE): {marketStatus.usLabel}</span>
        </span>
      </div>

      {/* Live Ticker Tape */}
      <section className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden shadow-xs">
        {isOnline ? (
          <TradingViewWidget
            scriptSrc={TRADINGVIEW_WIDGET_SCRIPTS.tickerTape}
            config={tickerTapeConfig}
            height={78}
            attributionLabel="Ticker tape"
            testId="tv-ticker-tape"
          />
        ) : (
          renderOfflineFallback('h-[78px]', 'Ticker tape unavailable offline')
        )}
      </section>

      {/* Sub-Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-slate-200/70 dark:bg-slate-800/80">
          {(
            [
              { id: 'overview', label: 'Overview & Chart', icon: LineChart },
              { id: 'global', label: 'Global Markets', icon: Globe },
              { id: 'watchlist', label: 'Indices', icon: List },
              { id: 'scanner', label: 'Movers & Sectors', icon: Flame },
              { id: 'news', label: 'Market News', icon: Newspaper },
              { id: 'portfolio', label: 'Portfolio', icon: Briefcase },
              { id: 'tools', label: 'Calculators', icon: Calculator },
              { id: 'journal', label: 'Targets & Study', icon: Target },
            ] as { id: MarketsTab; label: string; icon: React.ComponentType<{ className?: string }> }[]
          ).map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs sm:text-sm font-medium transition-colors ${
                  active
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Region Filter Chips (for Overview & Watchlist) */}
        {(activeTab === 'overview' || activeTab === 'watchlist') && (
          <div className="flex flex-wrap gap-1.5">
            {(['all', ...MARKET_REGIONS.map((r) => r.id)] as ('all' | MarketRegion)[]).map(
              (region) => (
                <button
                  key={region}
                  type="button"
                  onClick={() => setRegionFilter(region)}
                  className={`px-3 py-1 rounded-full text-xs font-medium capitalize transition-colors ${
                    regionFilter === region
                      ? 'accent-bg text-white'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                  }`}
                >
                  {region === 'all'
                    ? activeTab === 'watchlist'
                      ? `All (${DEFAULT_MARKET_INDICES.length})`
                      : `All (${watchlist.length})`
                    : MARKET_REGIONS.find((r) => r.id === region)?.label ?? region}
                </button>
              )
            )}
          </div>
        )}
      </div>

      {/* TAB 1: Overview & Chart + Stock Market News */}
      {activeTab === 'overview' && (
        <div className="space-y-6">
          {/* Quick Live Stock Search (Indian BSE/NSE & Global — no ticker code needed) */}
          <LiveStockSearchBox
            compact
            isOnline={isOnline}
            watchlist={watchlist}
            onAddSymbol={(item) => {
              onAddSymbol(item);
              setSelectedSymbol(item.symbol);
            }}
            onViewChart={handleSelectSymbolForChart}
          />

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Watchlist Sidebar */}
            <section className="lg:col-span-4 rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-xs flex flex-col max-h-[540px]">
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
                <div className="flex items-center gap-2">
                  <Globe className="w-4 h-4 accent-text" />
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Watchlist
                  </h2>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">
                    {filteredWatchlist.length} {filteredWatchlist.length === 1 ? 'stock' : 'stocks'}
                  </span>
                  {watchlist.length > 0 && (
                    <button
                      type="button"
                      onClick={onResetWatchlist}
                      title="Clear all stocks from watchlist"
                      className="text-[11px] font-medium text-slate-400 hover:text-rose-600 dark:hover:text-rose-400"
                    >
                      Clear
                    </button>
                  )}
                </div>
              </div>

              <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/80 mt-1">
                {filteredWatchlist.length === 0 ? (
                  <div className="py-10 px-3 text-center text-xs text-slate-500 dark:text-slate-400 space-y-1">
                    <p className="font-medium text-slate-700 dark:text-slate-300">
                      Your Watchlist is empty
                    </p>
                    <p>
                      Search any Indian or Global stock above to add it here. All benchmark indices live in the <strong>Indices</strong> tab.
                    </p>
                  </div>
                ) : (
                  filteredWatchlist.map((item) => {
                    const active = item.symbol === selectedSymbol;
                    return (
                      <div
                        key={item.symbol}
                        className={`flex items-center justify-between gap-2 py-2.5 px-2 rounded-xl transition-colors ${
                          active
                            ? 'accent-soft-bg'
                            : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => setSelectedSymbol(item.symbol)}
                          className="flex-1 min-w-0 text-left"
                        >
                          <div
                            className={`text-xs sm:text-sm font-semibold truncate ${
                              active
                                ? 'accent-text'
                                : 'text-slate-900 dark:text-slate-100'
                            }`}
                          >
                            {item.label}
                          </div>
                          <div className="flex items-center gap-1.5 mt-0.5">
                            <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate">
                              {item.symbol}
                            </span>
                            <span
                              className={`text-[10px] font-medium px-1.5 py-0.5 rounded capitalize shrink-0 ${REGION_BADGE_CLASS[item.region]}`}
                            >
                              {item.region}
                            </span>
                          </div>
                        </button>
                        <button
                          type="button"
                          onClick={() => onRemoveSymbol(item.symbol)}
                          title={`Remove ${item.symbol}`}
                          aria-label={`Remove ${item.symbol}`}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/10 shrink-0"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    );
                  })
                )}
              </div>
            </section>

            {/* Interactive Chart */}
            <section className="lg:col-span-8 rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden shadow-xs flex flex-col">
              <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-b border-slate-100 dark:border-slate-800">
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                    {activeWatchlistEntry?.label ?? selectedSymbol}
                  </div>
                  <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                    {selectedSymbol}
                  </div>
                </div>
                <a
                  href={buildTradingViewSymbolUrl(selectedSymbol)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 shrink-0"
                >
                  <span>Open on TradingView</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>

              {isOnline ? (
                <TradingViewWidget
                  scriptSrc={TRADINGVIEW_WIDGET_SCRIPTS.advancedChart}
                  config={advancedChartConfig}
                  height={460}
                  attributionLabel="Track all markets"
                  attributionUrl={buildTradingViewSymbolUrl(selectedSymbol)}
                  testId="tv-advanced-chart"
                />
              ) : (
                renderOfflineFallback('h-[460px]', 'Live chart unavailable offline')
              )}

              <div className="px-4 py-2 border-t border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/30 flex items-start gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                <Info className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                <span>
                  Indian stocks use <strong>BSE:</strong> feeds because TradingView blocks <strong>NSE:</strong> in embedded widgets. The purple <strong>E</strong> badge indicates End-of-Day data; US/Global, Crypto, and Gold stream live.
                </span>
              </div>
            </section>
          </div>

          {/* Inline Stock Market News Section (opens articles right inside MySpace OS) */}
          <MarketNewsPanel
            isOnline={isOnline}
            compact
            refreshSignal={refreshNonce}
            onViewAll={() => setActiveTab('news')}
          />
        </div>
      )}

      {/* TAB 1B: Live Global Markets Pulse (Zero code memorizing!) */}
      {activeTab === 'global' && (
        <GlobalMarketsTab
          theme={theme}
          isOnline={isOnline}
          refreshNonce={refreshNonce}
          watchlist={watchlist}
          onRetry={() => {
            setIsOnline(typeof navigator !== 'undefined' ? navigator.onLine : true);
            setRefreshNonce((n) => n + 1);
          }}
          onViewChart={handleSelectSymbolForChart}
          onAddSymbol={(item) => {
            onAddSymbol(item);
            setSelectedSymbol(item.symbol);
          }}
        />
      )}

      {/* TAB 2: Market Indices (Separate India, Global, Crypto & Commodities tables) + User Watchlist */}
      {activeTab === 'watchlist' && (
        <div className="space-y-6">
          <div className={regionFilter === 'all' ? 'grid grid-cols-1 xl:grid-cols-2 gap-6' : 'space-y-6'}>
            {indexRegions.map((regionMeta) => {
              const info = indicesConfigs[regionMeta.id];
              const tableHeight = regionFilter === 'all' ? 420 : 560;
              return (
                <section
                  key={regionMeta.id}
                  data-testid={`indices-section-${regionMeta.id}`}
                  className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden shadow-xs"
                >
                  <div className="flex items-center justify-between gap-2 px-5 py-3.5 border-b border-slate-100 dark:border-slate-800">
                    <div className="flex items-center gap-2">
                      <span
                        className={`text-[10px] font-semibold px-2 py-0.5 rounded-full uppercase ${REGION_BADGE_CLASS[regionMeta.id]}`}
                      >
                        {regionMeta.label}
                      </span>
                      <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {regionMeta.id === 'india'
                          ? 'India Indices'
                          : regionMeta.id === 'global'
                            ? 'Global Indices'
                            : regionMeta.id === 'crypto'
                              ? 'Crypto'
                              : 'Commodities & FX'}
                      </h2>
                    </div>
                    <span className="text-[11px] text-slate-500 dark:text-slate-400">
                      {info.count} indices
                    </span>
                  </div>
                  {isOnline ? (
                    <TradingViewWidget
                      scriptSrc={TRADINGVIEW_WIDGET_SCRIPTS.marketQuotes}
                      config={info.config}
                      height={tableHeight}
                      attributionLabel={`${regionMeta.label} indices`}
                      testId={`tv-market-quotes-${regionMeta.id}`}
                    />
                  ) : (
                    renderOfflineFallback('h-[260px]', `${regionMeta.label} indices unavailable offline`)
                  )}
                </section>
              );
            })}
          </div>

          {/* User's Saved Watchlist Stocks (only what the user explicitly added) */}
          <section className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                My Watchlist ({watchlist.length})
              </h3>
              {watchlist.length > 0 && (
                <button
                  type="button"
                  onClick={onResetWatchlist}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Clear Watchlist</span>
                </button>
              )}
            </div>
            {watchlist.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400 py-4 text-center">
                No stocks added yet. Click <strong>Add Symbol</strong> or search from Overview to build your personal watchlist.
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {watchlist.map((item) => (
                  <div
                    key={item.symbol}
                    className="flex items-center justify-between gap-2 p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/30"
                  >
                    <button
                      type="button"
                      onClick={() => handleSelectSymbolForChart(item.symbol)}
                      className="min-w-0 flex-1 text-left"
                    >
                      <div className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                        {item.label}
                      </div>
                      <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate">
                        {item.symbol}
                      </div>
                    </button>
                    <div className="flex items-center gap-1 shrink-0">
                      <span
                        className={`text-[10px] font-medium px-1.5 py-0.5 rounded capitalize ${REGION_BADGE_CLASS[item.region]}`}
                      >
                        {item.region}
                      </span>
                      <button
                        type="button"
                        onClick={() => onRemoveSymbol(item.symbol)}
                        aria-label={`Remove ${item.symbol}`}
                        className="p-1 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/10"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* TAB 2B: Dhan-style 52W High / Low, Gainers, Losers & High Volume Scanner */}
      {activeTab === 'scanner' && (
        <MarketScannerTab
          watchlist={watchlist}
          theme={theme}
          isOnline={isOnline}
          refreshNonce={refreshNonce}
          onAddSymbol={(item) => {
            onAddSymbol(item);
            setSelectedSymbol(item.symbol);
          }}
          onViewChart={handleSelectSymbolForChart}
        />
      )}

      {/* TAB 3: Dedicated Stock Market News (In-App Reader) + US & India Economic Calendar */}
      {activeTab === 'news' && (
        <div className="space-y-6">
          <EconomicCalendarPanel
            isOnline={isOnline}
            refreshSignal={refreshNonce}
          />

          <MarketNewsPanel
            isOnline={isOnline}
            refreshSignal={refreshNonce}
          />

          {/* Direct Indian Market News Quick Links */}
          <section className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs space-y-3">
            <div className="flex items-center gap-2">
              <Globe className="w-4 h-4 accent-text" />
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Indian Stock Market News Sources
              </h3>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {INDIA_MARKET_NEWS_LINKS.map((src) => (
                <a
                  key={src.url}
                  href={src.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="group p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/30 hover:border-slate-300 dark:hover:border-slate-700 transition-colors flex flex-col justify-between gap-2"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-100 group-hover:accent-text">
                        {src.label}
                      </span>
                      <ExternalLink className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                      {src.description}
                    </p>
                  </div>
                </a>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* TAB 4: Portfolio Holdings (View-Only P&L Tracker) */}
      {activeTab === 'portfolio' && (
        <MarketPortfolioTab
          holdings={holdings}
          currency={currency}
          onSaveHolding={onSaveHolding ?? (() => {})}
          onDeleteHolding={onDeleteHolding ?? (() => {})}
        />
      )}

      {/* TAB 5: Stock Market Calculators (SIP / Lumpsum / Avg Down / P&L) */}
      {activeTab === 'tools' && <MarketCalculatorsTab currency={currency} />}

      {/* TAB 6: Price Targets, Results & Research Hub */}
      {activeTab === 'journal' && (
        <MarketJournalTab
          items={journal}
          currency={currency}
          onAddItem={onAddJournalItem ?? (() => {})}
          onToggleItem={onToggleJournalItem ?? (() => {})}
          onDeleteItem={onDeleteJournalItem ?? (() => {})}
        />
      )}

      {/* Add Symbol Modal */}
      <Modal
        open={addModalOpen}
        onClose={() => setAddModalOpen(false)}
        title="Add Market Symbol"
        description="Add any Indian (prefer BSE: for embeds, e.g. BSE:RELIANCE), Global, Crypto, or Commodity ticker."
        maxWidthClass="max-w-lg"
      >
        <form onSubmit={handleAddSubmit} className="space-y-4">
          {/* Live Indian (BSE/NSE) & Global stock search (NO need to remember ticker codes!) */}
          <div className="space-y-2 pb-2 border-b border-slate-100 dark:border-slate-800">
            <div className="text-xs font-semibold text-slate-700 dark:text-slate-200">
              Live Search — Any Indian (BSE/NSE) or Global Stock
            </div>
            <LiveStockSearchBox
              autoFocus
              isOnline={isOnline}
              watchlist={watchlist}
              onAddSymbol={(item) => {
                onAddSymbol(item);
                setSelectedSymbol(item.symbol);
              }}
              onViewChart={(symbol) => {
                handleSelectSymbolForChart(symbol);
                setAddModalOpen(false);
              }}
            />
          </div>

          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Or Add Custom Symbol Code
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="market-symbol-input"
                className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1"
              >
                TradingView Symbol
              </label>
              <input
                id="market-symbol-input"
                type="text"
                required
                value={symbolInput}
                onChange={(e) => {
                  const val = e.target.value;
                  setSymbolInput(val);
                  setRegionInput(inferRegionFromSymbol(val));
                  setFormError(null);
                }}
                placeholder="e.g., BSE:WIPRO or NASDAQ:GOOGL"
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/60 text-sm font-mono uppercase accent-ring"
              />
            </div>

            <div>
              <label
                htmlFor="market-label-input"
                className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1"
              >
                Display Name (Optional)
              </label>
              <input
                id="market-label-input"
                type="text"
                value={labelInput}
                onChange={(e) => setLabelInput(e.target.value)}
                placeholder="e.g., Wipro"
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/60 text-sm accent-ring"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="market-region-select"
              className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1"
            >
              Market Category
            </label>
            <select
              id="market-region-select"
              value={regionInput}
              onChange={(e) => setRegionInput(e.target.value as MarketRegion)}
              className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/60 text-sm accent-ring"
            >
              {MARKET_REGIONS.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.groupTitle}
                </option>
              ))}
            </select>
          </div>

          {formError && (
            <div className="rounded-xl bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/30 px-3.5 py-2 text-xs text-rose-700 dark:text-rose-300">
              {formError}
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setAddModalOpen(false)}
              className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-600 dark:text-slate-300"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-xl accent-bg text-white text-sm font-medium"
            >
              Add to Watchlist
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
