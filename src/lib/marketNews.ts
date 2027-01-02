export type MarketNewsRegion = 'all' | 'india' | 'global';

export interface MarketNewsArticle {
  id: string;
  title: string;
  summary: string;
  url: string;
  source: string;
  region: 'india' | 'global';
  publishedAt: string; // ISO string
  imageUrl: string | null;
  canReadInline: boolean;
}

export interface MarketNewsFeedResponse {
  items: MarketNewsArticle[];
  sources: string[];
  fetchedAt: string;
}

export interface MarketArticleContent {
  title: string | null;
  summary: string | null;
  author: string | null;
  publishedAt: string | null;
  imageUrl: string | null;
  paragraphs: string[];
  readTimeMinutes: number;
  sourceUrl: string;
}

export const MARKET_NEWS_CACHE_KEY = 'myspace_os_market_news_cache_v1';

function getNewsApiBaseUrl(): string {
  // In local Vite dev server, use same-origin proxy (marketNewsPlugin.mjs) so new API routes work instantly without CORS or waiting for Netlify deploy.
  if (import.meta.env?.DEV) {
    return '';
  }
  const configured = (import.meta.env?.VITE_NEWS_API_BASE_URL as string | undefined)?.trim();
  if (configured && /^https?:\/\//i.test(configured)) {
    return configured.replace(/\/+$/, '');
  }
  return '';
}

async function parseJsonOrThrow<T>(response: Response, fallbackLabel: string): Promise<T> {
  if (!response.ok) {
    throw new Error(`${fallbackLabel} (HTTP ${response.status}).`);
  }
  const contentType = response.headers.get('content-type') || '';
  if (!contentType.includes('application/json')) {
    throw new Error(`${fallbackLabel} — API route not deployed yet. Push & deploy to Netlify.`);
  }
  return (await response.json()) as T;
}

export function isSafeHttpUrl(url: string | null | undefined): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function formatRelativeNewsTime(isoString: string, nowMs: number = Date.now()): string {
  const timeMs = Date.parse(isoString);
  if (Number.isNaN(timeMs)) return '';
  const diffMin = Math.max(0, Math.floor((nowMs - timeMs) / 60_000));
  if (diffMin < 1) return 'Just now';
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return `${diffHours}h ago`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays === 1) return 'Yesterday';
  if (diffDays < 7) return `${diffDays}d ago`;
  return new Date(timeMs).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export function filterMarketNews(
  items: MarketNewsArticle[],
  options: { region: MarketNewsRegion; search: string }
): MarketNewsArticle[] {
  const q = options.search.trim().toLowerCase();
  return items.filter((item) => {
    if (options.region !== 'all' && item.region !== options.region) return false;
    if (!q) return true;
    return (
      item.title.toLowerCase().includes(q) ||
      item.summary.toLowerCase().includes(q) ||
      item.source.toLowerCase().includes(q)
    );
  });
}

export function loadCachedMarketNews(): MarketNewsFeedResponse | null {
  try {
    const raw = localStorage.getItem(MARKET_NEWS_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<MarketNewsFeedResponse>;
    if (!Array.isArray(parsed.items)) return null;
    return {
      items: parsed.items.filter(
        (item): item is MarketNewsArticle =>
          Boolean(item && typeof item.title === 'string' && isSafeHttpUrl(item.url))
      ),
      sources: Array.isArray(parsed.sources) ? parsed.sources : [],
      fetchedAt: typeof parsed.fetchedAt === 'string' ? parsed.fetchedAt : new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

export function saveCachedMarketNews(payload: MarketNewsFeedResponse): void {
  try {
    localStorage.setItem(MARKET_NEWS_CACHE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage quota issues for news cache
  }
}

export async function fetchMarketNewsFeed(
  region: MarketNewsRegion = 'all',
  signal?: AbortSignal
): Promise<MarketNewsFeedResponse> {
  const base = getNewsApiBaseUrl();
  const response = await fetch(`${base}/api/market-news?region=${encodeURIComponent(region)}`, {
    signal,
    headers: { Accept: 'application/json' },
  });
  if (!response.ok) {
    let message = `Unable to load market news (HTTP ${response.status}).`;
    try {
      const errBody = (await response.json()) as { error?: string };
      if (errBody?.error) message = errBody.error;
    } catch {
      // Keep fallback message
    }
    throw new Error(message);
  }
  const data = (await response.json()) as MarketNewsFeedResponse;
  if (!data || !Array.isArray(data.items)) {
    throw new Error('Unexpected news response format.');
  }
  return data;
}

export async function fetchMarketArticleInline(
  url: string,
  signal?: AbortSignal
): Promise<MarketArticleContent> {
  const base = getNewsApiBaseUrl();
  const response = await fetch(`${base}/api/market-article?url=${encodeURIComponent(url)}`, {
    signal,
    headers: { Accept: 'application/json' },
  });
  if (!response.ok) {
    let message = `Could not load full article inline (HTTP ${response.status}).`;
    try {
      const errBody = (await response.json()) as { error?: string };
      if (errBody?.error) message = errBody.error;
    } catch {
      // Keep fallback message
    }
    throw new Error(message);
  }
  return (await response.json()) as MarketArticleContent;
}

export interface LiveStockSearchResult {
  symbol: string;
  label: string;
  region: 'india' | 'global' | 'crypto' | 'commodities';
  exchange: string;
}

export async function searchStocksLive(
  query: string,
  signal?: AbortSignal
): Promise<LiveStockSearchResult[]> {
  const clean = query.trim();
  if (clean.length < 2) return [];
  const base = getNewsApiBaseUrl();
  const response = await fetch(`${base}/api/stock-search?q=${encodeURIComponent(clean)}`, {
    signal,
    headers: { Accept: 'application/json' },
  });
  const data = await parseJsonOrThrow<{ items?: LiveStockSearchResult[] }>(
    response,
    'Stock search unavailable'
  );
  return Array.isArray(data.items) ? data.items : [];
}

export interface StockQuoteSnapshot {
  symbol: string;
  yahooSymbol: string;
  price: number;
  previousClose: number | null;
  open: number | null;
  change: number | null;
  changePercent: number | null;
  dayHigh: number | null;
  dayLow: number | null;
  week52High: number | null;
  week52Low: number | null;
  volume: number | null;
  currency: string;
  exchange: string;
  marketTime: string | null;
}

export async function fetchStockQuote(
  symbol: string,
  signal?: AbortSignal
): Promise<StockQuoteSnapshot> {
  const clean = symbol.trim().toUpperCase();
  if (!clean) throw new Error('Symbol is required.');
  const base = getNewsApiBaseUrl();
  const response = await fetch(`${base}/api/stock-quote?symbol=${encodeURIComponent(clean)}`, {
    signal,
    headers: { Accept: 'application/json' },
  });
  return parseJsonOrThrow<StockQuoteSnapshot>(response, 'Quote unavailable');
}

export type MarketScannerCategory =
  | '52w_high'
  | '52w_low'
  | 'gainers'
  | 'losers'
  | 'volume'
  | 'sectors'
  | 'sector';
export type MarketScannerExchange = 'NSE' | 'BSE';

export interface MarketSectorSummary {
  id: string;
  label: string;
  icon: string;
  count: number;
  avgChangePercent: number;
  gainers: number;
  losers: number;
  topStock: string | null;
}

export interface MarketScannerItem {
  symbol: string;
  ticker: string;
  name: string;
  exchange: string;
  price: number;
  change: number | null;
  changePercent: number | null;
  volume: number | null;
  week52High: number | null;
  week52Low: number | null;
  marketCap: number | null;
}

export interface MarketScannerResponse {
  category: MarketScannerCategory;
  exchange: MarketScannerExchange;
  totalCount: number;
  sectors?: MarketSectorSummary[];
  items: MarketScannerItem[];
  fetchedAt: string;
}

export async function fetchMarketScanner(
  category: MarketScannerCategory,
  exchange: MarketScannerExchange,
  signal?: AbortSignal,
  options?: { sector?: string; forceRefresh?: boolean }
): Promise<MarketScannerResponse> {
  const base = getNewsApiBaseUrl();
  const params = new URLSearchParams({ category, exchange });
  if (options?.sector) params.set('sector', options.sector);
  if (options?.forceRefresh) params.set('refresh', '1');
  const response = await fetch(`${base}/api/market-scanner?${params.toString()}`, {
    signal,
    headers: { Accept: 'application/json' },
  });
  return parseJsonOrThrow<MarketScannerResponse>(response, 'Scanner unavailable');
}

export interface EconomicEvent {
  id: string;
  title: string;
  country: string; // 'US' | 'IN'
  category: string;
  date: string; // ISO UTC
  importance: number; // 1 = High, 0 = Medium, -1 = Low
  actual: string | null;
  forecast: string | null;
  previous: string | null;
  unit: string;
}

export interface EconomicCalendarResponse {
  countries: string;
  events: EconomicEvent[];
  fetchedAt: string;
}

export async function fetchEconomicCalendar(
  countries: 'US,IN' | 'US' | 'IN' = 'US,IN',
  signal?: AbortSignal,
  forceRefresh: boolean = false
): Promise<EconomicCalendarResponse> {
  const base = getNewsApiBaseUrl();
  const params = new URLSearchParams({ countries });
  if (forceRefresh) params.set('refresh', '1');
  const response = await fetch(`${base}/api/economic-calendar?${params.toString()}`, {
    signal,
    headers: { Accept: 'application/json' },
  });
  return parseJsonOrThrow<EconomicCalendarResponse>(response, 'Economic calendar unavailable');
}
