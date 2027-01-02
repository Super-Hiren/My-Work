import type { MarketRegion, MarketSymbol, ThemeMode } from '../types/workspace';

export type MarketNewsFeedMode = 'stock' | 'symbol' | 'all' | 'crypto';

export const TRADINGVIEW_WIDGET_SCRIPTS = {
  tickerTape: 'https://s3.tradingview.com/external-embedding/embed-widget-ticker-tape.js',
  marketQuotes: 'https://s3.tradingview.com/external-embedding/embed-widget-market-quotes.js',
  advancedChart: 'https://s3.tradingview.com/external-embedding/embed-widget-advanced-chart.js',
  timeline: 'https://s3.tradingview.com/external-embedding/embed-widget-timeline.js',
  marketOverview: 'https://s3.tradingview.com/external-embedding/embed-widget-market-overview.js',
} as const;

export const MARKET_REGIONS: { id: MarketRegion; label: string; groupTitle: string }[] = [
  { id: 'india', label: 'India', groupTitle: 'India (NSE / BSE)' },
  { id: 'global', label: 'Global', groupTitle: 'Global & US Markets' },
  { id: 'crypto', label: 'Crypto', groupTitle: 'Crypto' },
  { id: 'commodities', label: 'Commodities', groupTitle: 'Commodities & FX' },
];

/**
 * Personal user Watchlist starts empty so ONLY stocks the user explicitly adds appear here.
 * All benchmark indices live separately in DEFAULT_MARKET_INDICES (shown in the "Indices" tab).
 */
export const DEFAULT_MARKET_WATCHLIST: MarketSymbol[] = [];

export const DEFAULT_MARKET_INDICES: MarketSymbol[] = [
  // India Indices (BSE — loads cleanly in TradingView free embeds without red ! errors)
  { symbol: 'BSE:SENSEX', label: 'SENSEX', region: 'india' },
  { symbol: 'BSE:BSE100', label: 'BSE 100', region: 'india' },
  { symbol: 'BSE:BSE200', label: 'BSE 200', region: 'india' },
  { symbol: 'BSE:BSE500', label: 'BSE 500', region: 'india' },
  { symbol: 'BSE:BANK', label: 'BSE BANKEX', region: 'india' },
  { symbol: 'BSE:IT', label: 'BSE IT', region: 'india' },
  { symbol: 'BSE:AUTO', label: 'BSE Auto', region: 'india' },
  { symbol: 'BSE:HC', label: 'BSE Healthcare', region: 'india' },
  { symbol: 'BSE:FMCG', label: 'BSE FMCG', region: 'india' },
  { symbol: 'BSE:METAL', label: 'BSE Metal', region: 'india' },
  { symbol: 'BSE:MIDCAP', label: 'BSE MidCap', region: 'india' },
  { symbol: 'BSE:SMLCAP', label: 'BSE SmallCap', region: 'india' },
  { symbol: 'BSE:POWER', label: 'BSE Power', region: 'india' },
  { symbol: 'BSE:REALTY', label: 'BSE Realty', region: 'india' },
  { symbol: 'BSE:OILGAS', label: 'BSE Oil & Gas', region: 'india' },

  // Global Indices (US, Europe, Asia)
  { symbol: 'FOREXCOM:SPXUSD', label: 'S&P 500 (US)', region: 'global' },
  { symbol: 'FOREXCOM:NSXUSD', label: 'NASDAQ 100 (US)', region: 'global' },
  { symbol: 'FOREXCOM:DJI', label: 'Dow Jones (US)', region: 'global' },
  { symbol: 'TVC:RUT', label: 'Russell 2000 (US)', region: 'global' },
  { symbol: 'FOREXCOM:UKXGBP', label: 'FTSE 100 (UK)', region: 'global' },
  { symbol: 'FOREXCOM:GRXEUR', label: 'DAX (Germany)', region: 'global' },
  { symbol: 'TVC:CAC40', label: 'CAC 40 (France)', region: 'global' },
  { symbol: 'TVC:NI225', label: 'Nikkei 225 (Japan)', region: 'global' },
  { symbol: 'TVC:HSI', label: 'Hang Seng (Hong Kong)', region: 'global' },
  { symbol: 'TVC:SHCOMP', label: 'Shanghai Composite (China)', region: 'global' },
  { symbol: 'TVC:KOSPI', label: 'KOSPI (South Korea)', region: 'global' },
  { symbol: 'TVC:VIX', label: 'VIX (Fear Index)', region: 'global' },

  // Crypto
  { symbol: 'BINANCE:BTCUSDT', label: 'Bitcoin (BTC)', region: 'crypto' },
  { symbol: 'BINANCE:ETHUSDT', label: 'Ethereum (ETH)', region: 'crypto' },
  { symbol: 'BINANCE:SOLUSDT', label: 'Solana (SOL)', region: 'crypto' },
  { symbol: 'BINANCE:BNBUSDT', label: 'BNB', region: 'crypto' },
  { symbol: 'BINANCE:XRPUSDT', label: 'XRP (Ripple)', region: 'crypto' },
  { symbol: 'BINANCE:DOGEUSDT', label: 'Dogecoin (DOGE)', region: 'crypto' },
  { symbol: 'CRYPTOCAP:TOTAL', label: 'Crypto Market Cap', region: 'crypto' },

  // Commodities & Forex
  { symbol: 'OANDA:XAUUSD', label: 'Gold (USD)', region: 'commodities' },
  { symbol: 'TVC:SILVER', label: 'Silver (USD)', region: 'commodities' },
  { symbol: 'TVC:USOIL', label: 'Crude Oil (WTI)', region: 'commodities' },
  { symbol: 'TVC:UKOIL', label: 'Brent Crude Oil', region: 'commodities' },
  { symbol: 'TVC:NGAS', label: 'Natural Gas', region: 'commodities' },
  { symbol: 'COMEX:HG1!', label: 'Copper', region: 'commodities' },
  { symbol: 'FX_IDC:USDINR', label: 'USD / INR', region: 'commodities' },
  { symbol: 'TVC:DXY', label: 'US Dollar Index (DXY)', region: 'commodities' },
  { symbol: 'FX:EURUSD', label: 'EUR / USD', region: 'commodities' },
  { symbol: 'FX:GBPUSD', label: 'GBP / USD', region: 'commodities' },
  { symbol: 'FX:USDJPY', label: 'USD / JPY', region: 'commodities' },
  { symbol: 'TVC:US10Y', label: 'US 10Y Bond Yield', region: 'commodities' },
];

export const TICKER_TAPE_FALLBACK: MarketSymbol[] = [
  { symbol: 'BSE:SENSEX', label: 'SENSEX', region: 'india' },
  { symbol: 'BSE:BSE100', label: 'BSE 100', region: 'india' },
  { symbol: 'BSE:BANK', label: 'BSE BANKEX', region: 'india' },
  { symbol: 'FOREXCOM:SPXUSD', label: 'S&P 500', region: 'global' },
  { symbol: 'FOREXCOM:NSXUSD', label: 'NASDAQ 100', region: 'global' },
  { symbol: 'TVC:NI225', label: 'Nikkei 225', region: 'global' },
  { symbol: 'OANDA:XAUUSD', label: 'Gold', region: 'commodities' },
  { symbol: 'TVC:USOIL', label: 'Crude Oil', region: 'commodities' },
  { symbol: 'FX_IDC:USDINR', label: 'USD/INR', region: 'commodities' },
  { symbol: 'BINANCE:BTCUSDT', label: 'Bitcoin', region: 'crypto' },
];

export const PRESET_MARKET_SYMBOLS: MarketSymbol[] = [
  // Popular Indian (BSE — works cleanly in TradingView embeds)
  { symbol: 'BSE:SENSEX', label: 'SENSEX', region: 'india' },
  { symbol: 'BSE:BSE100', label: 'BSE 100', region: 'india' },
  { symbol: 'BSE:BANK', label: 'BSE BANKEX', region: 'india' },
  { symbol: 'BSE:IT', label: 'BSE IT Index', region: 'india' },
  { symbol: 'BSE:RELIANCE', label: 'Reliance Industries', region: 'india' },
  { symbol: 'BSE:TCS', label: 'TCS', region: 'india' },
  { symbol: 'BSE:HDFCBANK', label: 'HDFC Bank', region: 'india' },
  { symbol: 'BSE:ICICIBANK', label: 'ICICI Bank', region: 'india' },
  { symbol: 'BSE:INFY', label: 'Infosys', region: 'india' },
  { symbol: 'BSE:SBIN', label: 'State Bank of India (SBI)', region: 'india' },
  { symbol: 'BSE:ITC', label: 'ITC', region: 'india' },
  { symbol: 'BSE:WIPRO', label: 'Wipro', region: 'india' },
  { symbol: 'BSE:BHARTIARTL', label: 'Bharti Airtel', region: 'india' },
  { symbol: 'BSE:LT', label: 'Larsen & Toubro (L&T)', region: 'india' },
  { symbol: 'BSE:TATAMOTORS', label: 'Tata Motors', region: 'india' },
  { symbol: 'BSE:TATASTEEL', label: 'Tata Steel', region: 'india' },
  { symbol: 'BSE:MARUTI', label: 'Maruti Suzuki', region: 'india' },
  { symbol: 'BSE:BAJFINANCE', label: 'Bajaj Finance', region: 'india' },
  { symbol: 'BSE:AXISBANK', label: 'Axis Bank', region: 'india' },
  { symbol: 'BSE:KOTAKBANK', label: 'Kotak Mahindra Bank', region: 'india' },
  { symbol: 'BSE:ADANIENT', label: 'Adani Enterprises', region: 'india' },
  { symbol: 'BSE:SUNPHARMA', label: 'Sun Pharma', region: 'india' },
  { symbol: 'BSE:HINDUNILVR', label: 'Hindustan Unilever (HUL)', region: 'india' },
  { symbol: 'BSE:ZOMATO', label: 'Zomato / Eternal', region: 'india' },
  { symbol: 'BSE:CUPID', label: 'Cupid', region: 'india' },

  // Global & US Indices
  { symbol: 'FOREXCOM:SPXUSD', label: 'S&P 500 (US)', region: 'global' },
  { symbol: 'FOREXCOM:NSXUSD', label: 'NASDAQ 100 (US)', region: 'global' },
  { symbol: 'FOREXCOM:DJI', label: 'Dow Jones (US)', region: 'global' },
  { symbol: 'FOREXCOM:UKXGBP', label: 'FTSE 100 (UK)', region: 'global' },
  { symbol: 'FOREXCOM:GRXEUR', label: 'DAX (Germany)', region: 'global' },
  { symbol: 'TVC:NI225', label: 'Nikkei 225 (Japan)', region: 'global' },
  { symbol: 'TVC:HSI', label: 'Hang Seng (Hong Kong)', region: 'global' },
  { symbol: 'TVC:SHCOMP', label: 'Shanghai Composite (China)', region: 'global' },
  { symbol: 'TVC:KOSPI', label: 'KOSPI (South Korea)', region: 'global' },
  { symbol: 'TVC:CAC40', label: 'CAC 40 (France)', region: 'global' },
  { symbol: 'TVC:VIX', label: 'VIX (Fear Index)', region: 'global' },

  // Global Tech Giants
  { symbol: 'NASDAQ:AAPL', label: 'Apple', region: 'global' },
  { symbol: 'NASDAQ:NVDA', label: 'NVIDIA', region: 'global' },
  { symbol: 'NASDAQ:MSFT', label: 'Microsoft', region: 'global' },
  { symbol: 'NASDAQ:GOOGL', label: 'Alphabet (Google)', region: 'global' },
  { symbol: 'NASDAQ:AMZN', label: 'Amazon', region: 'global' },
  { symbol: 'NASDAQ:META', label: 'Meta Platforms', region: 'global' },
  { symbol: 'NASDAQ:TSLA', label: 'Tesla', region: 'global' },
  { symbol: 'NASDAQ:NFLX', label: 'Netflix', region: 'global' },
  { symbol: 'NASDAQ:AMD', label: 'AMD', region: 'global' },
  { symbol: 'NYSE:BRK.B', label: 'Berkshire Hathaway', region: 'global' },

  // Commodities & Forex (Gold, Silver, Crude Oil, Dollar)
  { symbol: 'OANDA:XAUUSD', label: 'Gold (USD)', region: 'commodities' },
  { symbol: 'TVC:SILVER', label: 'Silver (USD)', region: 'commodities' },
  { symbol: 'TVC:USOIL', label: 'Crude Oil (WTI)', region: 'commodities' },
  { symbol: 'TVC:UKOIL', label: 'Brent Crude Oil', region: 'commodities' },
  { symbol: 'TVC:NGAS', label: 'Natural Gas', region: 'commodities' },
  { symbol: 'FX_IDC:USDINR', label: 'USD / INR (Dollar)', region: 'commodities' },
  { symbol: 'TVC:DXY', label: 'US Dollar Index (DXY)', region: 'commodities' },
  { symbol: 'FX:EURUSD', label: 'EUR / USD', region: 'commodities' },
  { symbol: 'FX:GBPUSD', label: 'GBP / USD', region: 'commodities' },
  { symbol: 'FX:USDJPY', label: 'USD / JPY', region: 'commodities' },
  { symbol: 'TVC:US10Y', label: 'US 10Y Bond Yield', region: 'commodities' },

  // Crypto
  { symbol: 'BINANCE:BTCUSDT', label: 'Bitcoin (BTC)', region: 'crypto' },
  { symbol: 'BINANCE:ETHUSDT', label: 'Ethereum (ETH)', region: 'crypto' },
  { symbol: 'BINANCE:SOLUSDT', label: 'Solana (SOL)', region: 'crypto' },
  { symbol: 'BINANCE:XRPUSDT', label: 'XRP (Ripple)', region: 'crypto' },
  { symbol: 'BINANCE:BNBUSDT', label: 'BNB', region: 'crypto' },
  { symbol: 'BINANCE:DOGEUSDT', label: 'Dogecoin (DOGE)', region: 'crypto' },
];

export function searchPresetMarketSymbols(query: string): MarketSymbol[] {
  const q = query.trim().toLowerCase();
  if (!q) return PRESET_MARKET_SYMBOLS.slice(0, 14);
  return PRESET_MARKET_SYMBOLS.filter(
    (item) =>
      item.label.toLowerCase().includes(q) ||
      item.symbol.toLowerCase().includes(q) ||
      item.region.toLowerCase().includes(q)
  ).slice(0, 16);
}

export function buildGlobalMarketOverviewConfig(theme: ThemeMode): Record<string, unknown> {
  return {
    colorTheme: theme,
    dateRange: '12M',
    showChart: true,
    locale: 'en',
    isTransparent: true,
    showSymbolLogo: true,
    showFloatingTooltip: true,
    width: '100%',
    height: 540,
    tabs: [
      {
        title: 'Global Indices',
        symbols: [
          { s: 'FOREXCOM:SPXUSD', d: 'S&P 500 (US)' },
          { s: 'FOREXCOM:NSXUSD', d: 'NASDAQ 100 (US)' },
          { s: 'FOREXCOM:DJI', d: 'Dow Jones (US)' },
          { s: 'FOREXCOM:UKXGBP', d: 'FTSE 100 (UK)' },
          { s: 'FOREXCOM:GRXEUR', d: 'DAX (Germany)' },
          { s: 'TVC:NI225', d: 'Nikkei 225 (Japan)' },
          { s: 'TVC:HSI', d: 'Hang Seng (HK)' },
          { s: 'BSE:SENSEX', d: 'SENSEX (India)' },
        ],
      },
      {
        title: 'Commodities & Oil',
        symbols: [
          { s: 'OANDA:XAUUSD', d: 'Gold' },
          { s: 'TVC:SILVER', d: 'Silver' },
          { s: 'TVC:USOIL', d: 'Crude Oil (WTI)' },
          { s: 'TVC:UKOIL', d: 'Brent Crude' },
          { s: 'TVC:NGAS', d: 'Natural Gas' },
          { s: 'TVC:VIX', d: 'VIX Fear Index' },
        ],
      },
      {
        title: 'Forex & Bonds',
        symbols: [
          { s: 'FX_IDC:USDINR', d: 'USD / INR' },
          { s: 'TVC:DXY', d: 'Dollar Index (DXY)' },
          { s: 'FX:EURUSD', d: 'EUR / USD' },
          { s: 'FX:GBPUSD', d: 'GBP / USD' },
          { s: 'FX:USDJPY', d: 'USD / JPY' },
          { s: 'TVC:US10Y', d: 'US 10Y Yield' },
        ],
      },
      {
        title: 'Crypto',
        symbols: [
          { s: 'BINANCE:BTCUSDT', d: 'Bitcoin' },
          { s: 'BINANCE:ETHUSDT', d: 'Ethereum' },
          { s: 'BINANCE:SOLUSDT', d: 'Solana' },
          { s: 'BINANCE:XRPUSDT', d: 'XRP' },
          { s: 'BINANCE:BNBUSDT', d: 'BNB' },
        ],
      },
    ],
  };
}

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
  const source = symbols.length > 0 ? symbols.slice(0, 12) : TICKER_TAPE_FALLBACK;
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
