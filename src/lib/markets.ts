import type { MarketRegion, MarketSymbol, ThemeMode } from '../types/workspace';

export type MarketNewsFeedMode = 'stock' | 'symbol' | 'all' | 'crypto';

export const TRADINGVIEW_WIDGET_SCRIPTS = {
  tickerTape: 'https://s3.tradingview.com/external-embedding/embed-widget-ticker-tape.js',
  marketQuotes: 'https://s3.tradingview.com/external-embedding/embed-widget-market-quotes.js',
  advancedChart: 'https://s3.tradingview.com/external-embedding/embed-widget-advanced-chart.js',
  timeline: 'https://s3.tradingview.com/external-embedding/embed-widget-timeline.js',
} as const;

export const MARKET_REGIONS: { id: MarketRegion; label: string; groupTitle: string }[] = [
  { id: 'india', label: 'India', groupTitle: 'India (NSE / BSE)' },
  { id: 'global', label: 'Global', groupTitle: 'Global & US Markets' },
  { id: 'crypto', label: 'Crypto', groupTitle: 'Crypto' },
  { id: 'commodities', label: 'Commodities', groupTitle: 'Commodities & FX' },
];

export const DEFAULT_MARKET_WATCHLIST: MarketSymbol[] = [
  { symbol: 'BSE:SENSEX', label: 'SENSEX', region: 'india' },
  { symbol: 'BSE:BSE100', label: 'BSE 100', region: 'india' },
  { symbol: 'BSE:BANK', label: 'BSE BANKEX', region: 'india' },
  { symbol: 'BSE:RELIANCE', label: 'Reliance Industries', region: 'india' },
  { symbol: 'BSE:TCS', label: 'TCS', region: 'india' },
  { symbol: 'BSE:HDFCBANK', label: 'HDFC Bank', region: 'india' },
  { symbol: 'BSE:INFY', label: 'Infosys', region: 'india' },
  { symbol: 'FOREXCOM:SPXUSD', label: 'S&P 500', region: 'global' },
  { symbol: 'FOREXCOM:NSXUSD', label: 'NASDAQ 100', region: 'global' },
  { symbol: 'NASDAQ:AAPL', label: 'Apple', region: 'global' },
  { symbol: 'NASDAQ:NVDA', label: 'NVIDIA', region: 'global' },
  { symbol: 'NASDAQ:MSFT', label: 'Microsoft', region: 'global' },
  { symbol: 'NASDAQ:TSLA', label: 'Tesla', region: 'global' },
  { symbol: 'BINANCE:BTCUSDT', label: 'Bitcoin', region: 'crypto' },
  { symbol: 'BINANCE:ETHUSDT', label: 'Ethereum', region: 'crypto' },
  { symbol: 'OANDA:XAUUSD', label: 'Gold', region: 'commodities' },
];

export const PRESET_MARKET_SYMBOLS: MarketSymbol[] = [
  { symbol: 'BSE:ICICIBANK', label: 'ICICI Bank', region: 'india' },
  { symbol: 'BSE:SBIN', label: 'State Bank of India', region: 'india' },
  { symbol: 'BSE:ITC', label: 'ITC', region: 'india' },
  { symbol: 'BSE:WIPRO', label: 'Wipro', region: 'india' },
  { symbol: 'BSE:BHARTIARTL', label: 'Bharti Airtel', region: 'india' },
  { symbol: 'BSE:LT', label: 'Larsen & Toubro', region: 'india' },
  { symbol: 'BSE:IT', label: 'BSE IT Index', region: 'india' },
  { symbol: 'NASDAQ:GOOGL', label: 'Alphabet (Google)', region: 'global' },
  { symbol: 'NASDAQ:AMZN', label: 'Amazon', region: 'global' },
  { symbol: 'NASDAQ:META', label: 'Meta Platforms', region: 'global' },
  { symbol: 'FOREXCOM:DJI', label: 'Dow Jones', region: 'global' },
  { symbol: 'BINANCE:SOLUSDT', label: 'Solana', region: 'crypto' },
  { symbol: 'TVC:SILVER', label: 'Silver', region: 'commodities' },
  { symbol: 'FX_IDC:USDINR', label: 'USD / INR', region: 'commodities' },
];

export const INDIA_MARKET_NEWS_LINKS: { label: string; description: string; url: string }[] = [
  {
    label: 'Economic Times Markets',
    description: 'NSE, BSE, Nifty & Indian equity news',
    url: 'https://economictimes.indiatimes.com/markets',
  },
  {
    label: 'Moneycontrol Markets',
    description: 'Live market commentary & earnings',
    url: 'https://www.moneycontrol.com/news/business/markets/',
  },
  {
    label: 'LiveMint Markets',
    description: 'Indian stock market & macro updates',
    url: 'https://www.livemint.com/market/stock-market-news',
  },
  {
    label: 'TradingView India News',
    description: 'Stock headlines & analyst updates',
    url: 'https://in.tradingview.com/news/',
  },
];

export function normalizeMarketSymbol(raw: string): string {
  return raw.trim().toUpperCase().replace(/\s+/g, '');
}

export function isValidTradingViewSymbol(symbol: string): boolean {
  const normalized = normalizeMarketSymbol(symbol);
  if (!normalized || normalized.length > 32) return false;
  return /^[A-Z0-9._!-]+(?::[A-Z0-9._!-]+)?$/.test(normalized);
}

export function inferRegionFromSymbol(symbol: string): MarketRegion {
  const upper = normalizeMarketSymbol(symbol);
  if (upper.startsWith('NSE:') || upper.startsWith('BSE:')) return 'india';
  if (
    upper.startsWith('BINANCE:') ||
    upper.startsWith('COINBASE:') ||
    upper.startsWith('BITSTAMP:') ||
    upper.startsWith('CRYPTO:')
  ) {
    return 'crypto';
  }
  if (
    upper.startsWith('OANDA:') ||
    upper.startsWith('TVC:') ||
    upper.startsWith('COMEX:') ||
    upper.startsWith('NYMEX:') ||
    upper.startsWith('FX_IDC:')
  ) {
    return 'commodities';
  }
  return 'global';
}

export function deriveSymbolLabel(symbol: string): string {
  const normalized = normalizeMarketSymbol(symbol);
  const parts = normalized.split(':');
  return parts.length > 1 ? parts[1] : normalized;
}

export function buildTradingViewSymbolUrl(symbol: string): string {
  const normalized = normalizeMarketSymbol(symbol);
  const slug = normalized.replace(/:/g, '-');
  return `https://www.tradingview.com/symbols/${encodeURIComponent(slug)}/`;
}

export function getEffectiveWatchlist(watchlist: MarketSymbol[] | undefined): MarketSymbol[] {
  return Array.isArray(watchlist) ? watchlist : DEFAULT_MARKET_WATCHLIST;
}

export function sanitizeWatchlist(raw: unknown): MarketSymbol[] {
  if (!Array.isArray(raw)) return [...DEFAULT_MARKET_WATCHLIST];
  const seen = new Set<string>();
  const result: MarketSymbol[] = [];

  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const candidate = item as Partial<MarketSymbol>;
    if (typeof candidate.symbol !== 'string') continue;
    const symbol = normalizeMarketSymbol(candidate.symbol);
    if (!isValidTradingViewSymbol(symbol) || seen.has(symbol)) continue;
    seen.add(symbol);

    const region: MarketRegion =
      candidate.region === 'india' ||
      candidate.region === 'global' ||
      candidate.region === 'crypto' ||
      candidate.region === 'commodities'
        ? candidate.region
        : inferRegionFromSymbol(symbol);

    const label =
      typeof candidate.label === 'string' && candidate.label.trim()
        ? candidate.label.trim()
        : deriveSymbolLabel(symbol);

    result.push({ symbol, label, region });
  }

  return result;
}

export function mergeMarketWatchlists(
  existing: MarketSymbol[] | undefined,
  incoming: MarketSymbol[] | undefined
): MarketSymbol[] {
  const base = getEffectiveWatchlist(existing);
  const add = Array.isArray(incoming) ? incoming : [];
  const seen = new Set(base.map((item) => normalizeMarketSymbol(item.symbol)));
  const merged = [...base];

  for (const item of add) {
    if (!item || typeof item.symbol !== 'string') continue;
    const sym = normalizeMarketSymbol(item.symbol);
    if (!isValidTradingViewSymbol(sym) || seen.has(sym)) continue;
    seen.add(sym);
    merged.push({ ...item, symbol: sym });
  }

  return merged;
}

export function buildTickerTapeConfig(
  symbols: MarketSymbol[],
  theme: ThemeMode
): Record<string, unknown> {
  const source = symbols.length > 0 ? symbols.slice(0, 12) : DEFAULT_MARKET_WATCHLIST.slice(0, 8);
  return {
    symbols: source.map((s) => ({
      proName: s.symbol,
      title: s.label,
    })),
    showSymbolLogo: true,
    isTransparent: true,
    displayMode: 'adaptive',
    colorTheme: theme,
    locale: 'en',
  };
}

export function buildMarketQuotesConfig(
  symbols: MarketSymbol[],
  theme: ThemeMode,
  regionFilter: 'all' | MarketRegion = 'all'
): Record<string, unknown> {
  const filtered =
    regionFilter === 'all' ? symbols : symbols.filter((s) => s.region === regionFilter);

  const symbolsGroups = MARKET_REGIONS.map((regionMeta) => ({
    name: regionMeta.groupTitle,
    symbols: filtered
      .filter((s) => s.region === regionMeta.id)
      .map((s) => ({ name: s.symbol, displayName: s.label })),
  })).filter((group) => group.symbols.length > 0);

  return {
    width: '100%',
    height: '100%',
    symbolsGroups,
    showSymbolLogo: true,
    isTransparent: true,
    colorTheme: theme,
    locale: 'en',
  };
}

const NSE_INDEX_TO_BSE_FALLBACK: Record<string, { symbol: string; label: string }> = {
  'NSE:NIFTY': { symbol: 'BSE:BSE100', label: 'BSE 100' },
  'NSE:BANKNIFTY': { symbol: 'BSE:BANK', label: 'BSE BANKEX' },
  'NSE:CNXIT': { symbol: 'BSE:IT', label: 'BSE IT Index' },
};

/**
 * TradingView blocks NSE symbols in free embedded widgets (red ! error),
 * whereas BSE equivalents load prices (EOD "E"). Converts NSE entries safely.
 */
export function convertWatchlistNseToBse(watchlist: MarketSymbol[]): MarketSymbol[] {
  const seen = new Set<string>();
  const converted: MarketSymbol[] = [];

  for (const item of watchlist) {
    const normalized = normalizeMarketSymbol(item.symbol);
    let nextItem: MarketSymbol = { ...item, symbol: normalized };

    if (normalized.startsWith('NSE:')) {
      const mapped = NSE_INDEX_TO_BSE_FALLBACK[normalized];
      if (mapped) {
        nextItem = { ...item, symbol: mapped.symbol, label: mapped.label, region: 'india' };
      } else {
        const ticker = normalized.slice(4);
        nextItem = { ...item, symbol: `BSE:${ticker}`, region: 'india' };
      }
    }

    if (seen.has(nextItem.symbol)) continue;
    seen.add(nextItem.symbol);
    converted.push(nextItem);
  }

  return converted;
}

export function hasNseSymbols(watchlist: MarketSymbol[]): boolean {
  return watchlist.some((item) => normalizeMarketSymbol(item.symbol).startsWith('NSE:'));
}

export function buildAdvancedChartConfig(
  symbol: string,
  theme: ThemeMode
): Record<string, unknown> {
  return {
    autosize: true,
    symbol: normalizeMarketSymbol(symbol) || 'BSE:SENSEX',
    interval: 'D',
    timezone: 'Asia/Kolkata',
    theme,
    style: '1',
    locale: 'en',
    allow_symbol_change: true,
    hide_top_toolbar: false,
    hide_side_toolbar: true,
    withdateranges: true,
    save_image: false,
    calendar: false,
    support_host: 'https://www.tradingview.com',
  };
}

export function buildNewsTimelineConfig(
  theme: ThemeMode,
  mode: MarketNewsFeedMode,
  activeSymbol?: string
): Record<string, unknown> {
  const base: Record<string, unknown> = {
    isTransparent: true,
    displayMode: 'regular',
    width: '100%',
    height: '100%',
    colorTheme: theme,
    locale: 'en',
  };

  if (mode === 'symbol' && activeSymbol && isValidTradingViewSymbol(activeSymbol)) {
    return {
      ...base,
      feedMode: 'symbol',
      symbol: normalizeMarketSymbol(activeSymbol),
    };
  }
  if (mode === 'crypto') {
    return {
      ...base,
      feedMode: 'market',
      market: 'crypto',
    };
  }
  if (mode === 'all') {
    return {
      ...base,
      feedMode: 'all_symbols',
    };
  }
  return {
    ...base,
    feedMode: 'market',
    market: 'stock',
  };
}
