import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_MARKET_INDICES,
  DEFAULT_MARKET_WATCHLIST,
  TRADINGVIEW_WIDGET_SCRIPTS,
  buildAdvancedChartConfig,
  buildMarketQuotesConfig,
  buildNewsTimelineConfig,
  buildTickerTapeConfig,
  buildTradingViewSymbolUrl,
  convertWatchlistNseToBse,
  hasNseSymbols,
  inferRegionFromSymbol,
  isValidTradingViewSymbol,
  mergeMarketWatchlists,
  normalizeMarketSymbol,
  sanitizeWatchlist,
} from '../markets';
import { MarketsView } from '../../components/MarketsView';
import { MarketNewsPanel } from '../../components/MarketNewsPanel';
import {
  MARKET_NEWS_CACHE_KEY,
  filterMarketNews,
  formatRelativeNewsTime,
  isSafeHttpUrl,
  type MarketNewsArticle,
} from '../marketNews';
import { buildBackupPayload, mergeWorkspaces, parseBackupFile } from '../backup';
import { createStarterWorkspaceData } from '../storage';
import App from '../../App';

describe('markets helpers', () => {
  it('normalizes, validates, and infers regions for TradingView symbols', () => {
    expect(normalizeMarketSymbol(' nse: reliance ')).toBe('NSE:RELIANCE');
    expect(isValidTradingViewSymbol('NSE:NIFTY')).toBe(true);
    expect(isValidTradingViewSymbol('BSE:SENSEX')).toBe(true);
    expect(isValidTradingViewSymbol('NASDAQ:AAPL')).toBe(true);
    expect(isValidTradingViewSymbol('NSE:NIFTY1!')).toBe(true);
    expect(isValidTradingViewSymbol('<script>alert(1)</script>')).toBe(false);
    expect(isValidTradingViewSymbol('')).toBe(false);

    expect(inferRegionFromSymbol('NSE:TCS')).toBe('india');
    expect(inferRegionFromSymbol('BSE:SENSEX')).toBe('india');
    expect(inferRegionFromSymbol('BINANCE:BTCUSDT')).toBe('crypto');
    expect(inferRegionFromSymbol('OANDA:XAUUSD')).toBe('commodities');
    expect(inferRegionFromSymbol('NASDAQ:NVDA')).toBe('global');

    expect(buildTradingViewSymbolUrl('NSE:RELIANCE')).toBe(
      'https://www.tradingview.com/symbols/NSE-RELIANCE/'
    );
  });

  it('sanitizes and merges watchlists without duplicate symbols', () => {
    const sanitized = sanitizeWatchlist([
      { symbol: 'nse:infy', label: 'Infosys', region: 'india' },
      { symbol: 'NSE:INFY', label: 'Duplicate', region: 'india' },
      { symbol: 'bad symbol <>', label: 'Invalid', region: 'global' },
    ]);
    expect(sanitized).toEqual([{ symbol: 'NSE:INFY', label: 'Infosys', region: 'india' }]);

    const merged = mergeMarketWatchlists(
      [{ symbol: 'NSE:INFY', label: 'Infosys', region: 'india' }],
      [
        { symbol: 'nse:infy', label: 'Dup', region: 'india' },
        { symbol: 'NASDAQ:AAPL', label: 'Apple', region: 'global' },
      ]
    );
    expect(merged).toHaveLength(2);
    expect(merged[1].symbol).toBe('NASDAQ:AAPL');
  });

  it('builds TradingView widget configs with theme, regions, and stock-market news mode', () => {
    const ticker = buildTickerTapeConfig(DEFAULT_MARKET_WATCHLIST, 'dark');
    expect(ticker.colorTheme).toBe('dark');
    expect(Array.isArray(ticker.symbols)).toBe(true);
    expect((ticker.symbols as unknown[]).length).toBeGreaterThan(0);

    expect(DEFAULT_MARKET_WATCHLIST).toEqual([]);
    expect(DEFAULT_MARKET_INDICES.some((s) => s.region === 'india')).toBe(true);
    expect(DEFAULT_MARKET_INDICES.some((s) => s.region === 'global')).toBe(true);
    expect(DEFAULT_MARKET_INDICES.some((s) => s.region === 'crypto')).toBe(true);
    expect(DEFAULT_MARKET_INDICES.some((s) => s.region === 'commodities')).toBe(true);

    const quotes = buildMarketQuotesConfig(DEFAULT_MARKET_INDICES, 'light', 'india');
    const groups = quotes.symbolsGroups as { name: string; symbols: { name: string }[] }[];
    expect(groups).toHaveLength(1);
    expect(groups[0].name).toContain('India');

    const chart = buildAdvancedChartConfig('NSE:TCS', 'dark');
    expect(chart.symbol).toBe('NSE:TCS');
    expect(chart.theme).toBe('dark');

    const stockNews = buildNewsTimelineConfig('dark', 'stock');
    expect(stockNews.feedMode).toBe('market');
    expect(stockNews.market).toBe('stock');

    const symbolNews = buildNewsTimelineConfig('light', 'symbol', 'NASDAQ:AAPL');
    expect(symbolNews.feedMode).toBe('symbol');
    expect(symbolNews.symbol).toBe('NASDAQ:AAPL');
  });

  it('preserves and merges marketWatchlist in JSON backups', () => {
    const starter = createStarterWorkspaceData();
    const custom = {
      ...starter,
      marketWatchlist: [
        ...DEFAULT_MARKET_WATCHLIST,
        { symbol: 'NSE:WIPRO', label: 'Wipro', region: 'india' as const },
      ],
    };

    const payload = buildBackupPayload(custom, null);
    const parsed = parseBackupFile(JSON.stringify(payload));
    expect(parsed.workspace.marketWatchlist?.some((s) => s.symbol === 'NSE:WIPRO')).toBe(true);

    const merged = mergeWorkspaces(starter, parsed.workspace);
    expect(merged.marketWatchlist?.some((s) => s.symbol === 'NSE:WIPRO')).toBe(true);
    expect(
      merged.marketWatchlist?.filter((s) => s.symbol === 'NSE:WIPRO').length
    ).toBe(1);
  });

  it('converts blocked NSE symbols to BSE equivalents while keeping custom BSE tickers', () => {
    const mixed = [
      { symbol: 'BSE:CUPID', label: 'CUPID', region: 'india' as const },
      { symbol: 'NSE:NIFTY', label: 'NIFTY 50', region: 'india' as const },
      { symbol: 'NSE:BANKNIFTY', label: 'BANK NIFTY', region: 'india' as const },
      { symbol: 'NSE:RELIANCE', label: 'Reliance Industries', region: 'india' as const },
      { symbol: 'BSE:RELIANCE', label: 'Reliance Dup', region: 'india' as const },
      { symbol: 'NASDAQ:AAPL', label: 'Apple', region: 'global' as const },
    ];

    expect(hasNseSymbols(mixed)).toBe(true);
    const converted = convertWatchlistNseToBse(mixed);
    expect(hasNseSymbols(converted)).toBe(false);
    expect(converted.map((s) => s.symbol)).toEqual([
      'BSE:CUPID',
      'BSE:BSE100',
      'BSE:BANK',
      'BSE:RELIANCE',
      'NASDAQ:AAPL',
    ]);
  });
});

describe('MarketsView UI & Navigation', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.stubEnv('VITE_SUPABASE_URL', '');
    vi.stubEnv('VITE_SUPABASE_ANON_KEY', '');
    vi.stubEnv('VITE_NEWS_API_BASE_URL', '');
    (globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    Object.defineProperty(navigator, 'onLine', { configurable: true, value: true });
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it('renders TradingView ticker and chart plus in-app stock market news panel', async () => {
    const mockItems: MarketNewsArticle[] = [
      {
        id: 'et_1',
        title: 'Sensex rallies 450 points on banking gains',
        summary: 'Indian equities rose led by HDFC Bank and ICICI Bank.',
        url: 'https://economictimes.indiatimes.com/markets/stocks/news/sample.cms',
        source: 'Economic Times',
        region: 'india',
        publishedAt: new Date().toISOString(),
        imageUrl: null,
        canReadInline: true,
      },
      {
        id: 'cnbc_1',
        title: 'Wall Street climbs ahead of tech earnings',
        summary: 'S&P 500 and Nasdaq futures edged higher.',
        url: 'https://www.cnbc.com/2026/12/22/sample.html',
        source: 'CNBC Investing',
        region: 'global',
        publishedAt: new Date().toISOString(),
        imageUrl: null,
        canReadInline: true,
      },
    ];

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.startsWith('/api/market-news')) {
        return new Response(
          JSON.stringify({
            items: mockItems,
            sources: ['Economic Times', 'CNBC Investing'],
            fetchedAt: new Date().toISOString(),
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (url.startsWith('/api/market-article')) {
        return new Response(
          JSON.stringify({
            title: 'Sensex rallies 450 points on banking gains',
            summary: 'Indian equities rose led by HDFC Bank and ICICI Bank.',
            author: 'ET Bureau',
            publishedAt: new Date().toISOString(),
            imageUrl: null,
            paragraphs: [
              'Indian benchmark indices climbed strongly in Tuesday trade led by private banks.',
              'Market breadth stayed positive with midcap and smallcap stocks also gaining ground.',
            ],
            readTimeMinutes: 1,
            sourceUrl: mockItems[0].url,
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      throw new Error(`Unexpected fetch: ${url}`);
    });

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(
        React.createElement(MarketsView, {
          watchlist: [
            { symbol: 'BSE:SENSEX', label: 'SENSEX', region: 'india' },
            { symbol: 'BSE:RELIANCE', label: 'Reliance Industries', region: 'india' },
          ],
          theme: 'dark',
          onAddSymbol: vi.fn(),
          onRemoveSymbol: vi.fn(),
          onResetWatchlist: vi.fn(),
        })
      );
    });

    const tickerScript = container.querySelector('[data-testid="tv-ticker-tape"] script');
    expect(tickerScript?.getAttribute('src')).toBe(TRADINGVIEW_WIDGET_SCRIPTS.tickerTape);

    const chartScript = container.querySelector('[data-testid="tv-advanced-chart"] script');
    expect(chartScript?.getAttribute('src')).toBe(TRADINGVIEW_WIDGET_SCRIPTS.advancedChart);
    expect(JSON.parse(chartScript?.textContent || '{}').symbol).toBe('BSE:SENSEX');

    // News must NOT use the TradingView iframe redirect widget anymore
    expect(container.querySelector('[data-testid="tv-news-timeline"]')).toBeNull();
    expect(container.textContent).toContain('Sensex rallies 450 points');

    // Click news card to open article inside the in-app Reader modal
    const newsCard = container.querySelector('[data-testid="market-news-card"]') as HTMLButtonElement;
    expect(newsCard).not.toBeNull();
    await act(async () => {
      newsCard.click();
    });

    expect(container.textContent).toContain('Indian benchmark indices climbed strongly');
    expect(container.textContent).toContain('ET Bureau');

    // Switch to full Market News tab and verify region filter + Indian sources
    const closeBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent?.trim() === 'Close'
    );
    await act(async () => {
      closeBtn?.click();
    });

    const newsTabBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent?.trim() === 'Market News'
    );
    await act(async () => {
      newsTabBtn!.click();
    });
    expect(container.textContent).toContain('Indian Stock Market News Sources');
    expect(container.textContent).toContain('Economic Times Markets');

    const globalPill = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent?.trim() === 'Global'
    );
    await act(async () => {
      globalPill!.click();
    });
    expect(container.textContent).toContain('Wall Street climbs ahead of tech earnings');
    expect(container.textContent).not.toContain('Sensex rallies 450 points');

    // Switch to Indices tab and verify India, Global, Crypto, Commodities sections are separate
    const indicesTabBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent?.trim() === 'Indices'
    );
    expect(indicesTabBtn).toBeTruthy();
    await act(async () => {
      indicesTabBtn!.click();
    });
    expect(container.querySelector('[data-testid="indices-section-india"]')).not.toBeNull();
    expect(container.querySelector('[data-testid="indices-section-global"]')).not.toBeNull();
    expect(container.querySelector('[data-testid="indices-section-crypto"]')).not.toBeNull();
    expect(container.querySelector('[data-testid="indices-section-commodities"]')).not.toBeNull();
    expect(container.textContent).toContain('India Indices');
    expect(container.textContent).toContain('Global Indices');
    expect(container.textContent).toContain('Commodities & FX');

    await act(async () => {
      root.unmount();
    });
    container.remove();
  });

  it('filters news helpers safely and serves cached headlines when offline', async () => {
    expect(isSafeHttpUrl('https://economictimes.indiatimes.com/a')).toBe(true);
    expect(isSafeHttpUrl('javascript:alert(1)')).toBe(false);
    expect(formatRelativeNewsTime(new Date(Date.now() - 5 * 60_000).toISOString())).toBe('5m ago');

    const sample: MarketNewsArticle[] = [
      {
        id: '1',
        title: 'Nifty 50 hits record',
        summary: 'Strong IT rally',
        url: 'https://www.livemint.com/market/nifty',
        source: 'LiveMint Markets',
        region: 'india',
        publishedAt: new Date().toISOString(),
        imageUrl: null,
        canReadInline: true,
      },
      {
        id: '2',
        title: 'Nvidia earnings beat',
        summary: 'Chip demand surges',
        url: 'https://www.cnbc.com/nvda',
        source: 'CNBC Investing',
        region: 'global',
        publishedAt: new Date().toISOString(),
        imageUrl: null,
        canReadInline: true,
      },
    ];
    expect(filterMarketNews(sample, { region: 'india', search: 'nifty' })).toHaveLength(1);

    localStorage.setItem(
      MARKET_NEWS_CACHE_KEY,
      JSON.stringify({ items: sample, sources: ['LiveMint Markets'], fetchedAt: new Date().toISOString() })
    );

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(React.createElement(MarketNewsPanel, { isOnline: false }));
    });

    expect(container.textContent).toContain('showing last cached stock market headlines');
    expect(container.textContent).toContain('Nifty 50 hits record');

    await act(async () => {
      root.unmount();
    });
    container.remove();
  });

  it('shows offline fallback when navigator.onLine is false', async () => {
    Object.defineProperty(navigator, 'onLine', { configurable: true, value: false });

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(
        React.createElement(MarketsView, {
          watchlist: DEFAULT_MARKET_WATCHLIST.slice(0, 2),
          theme: 'light',
          onAddSymbol: vi.fn(),
          onRemoveSymbol: vi.fn(),
          onResetWatchlist: vi.fn(),
        })
      );
    });

    expect(container.textContent).toContain('You appear to be offline');
    expect(container.querySelector('script')).toBeNull();

    await act(async () => {
      root.unmount();
    });
    container.remove();
  });

  it('opens Markets tab from sidebar and persists added symbols in localStorage', async () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(React.createElement(App));
    });

    const marketsNavBtn = Array.from(
      container.querySelectorAll<HTMLButtonElement>('nav button')
    ).find((b) => b.textContent?.includes('Markets'));
    expect(marketsNavBtn).toBeTruthy();

    await act(async () => {
      marketsNavBtn!.click();
    });

    expect(container.textContent).toContain('Markets & News');
    expect(container.textContent).toContain('Stock Market News');

    const addBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Add Symbol')
    );
    await act(async () => {
      addBtn!.click();
    });

    const symbolInput = container.querySelector('#market-symbol-input') as HTMLInputElement;
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
    await act(async () => {
      setter?.call(symbolInput, 'NSE:WIPRO');
      symbolInput.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await act(async () => {
      symbolInput.closest('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    });

    expect(container.textContent).toContain('NSE:WIPRO');
    expect(localStorage.getItem('myspace_os_workspace_v1')).toContain('NSE:WIPRO');

    // One-click Switch NSE -> BSE fixes blocked NSE tickers
    const switchBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Switch NSE → BSE')
    );
    expect(switchBtn).toBeTruthy();
    await act(async () => {
      switchBtn!.click();
    });
    expect(container.textContent).toContain('BSE:WIPRO');
    expect(localStorage.getItem('myspace_os_workspace_v1')).toContain('BSE:WIPRO');

    await act(async () => {
      root.unmount();
    });
    container.remove();
  });
});
