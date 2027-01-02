import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  calculateAverageDown,
  calculateEquityPnl,
  calculateLumpsum,
  calculateSip,
  evaluatePortfolio,
  getMarketSessionStatus,
  holdingsToCsv,
} from '../marketTools';
import { MarketPortfolioTab } from '../../components/MarketPortfolioTab';
import { MarketCalculatorsTab } from '../../components/MarketCalculatorsTab';
import { LiveStockSearchBox } from '../../components/LiveStockSearchBox';
import {
  StockQuoteSnapshotCard,
  formatQuoteVolume,
} from '../../components/StockQuoteSnapshotCard';
import { MarketScannerTab } from '../../components/MarketScannerTab';
import { EconomicCalendarPanel } from '../../components/EconomicCalendarPanel';
import {
  fetchEconomicCalendar,
  fetchMarketScanner,
  fetchStockQuote,
  searchStocksLive,
} from '../marketNews';
import { buildGlobalMarketOverviewConfig, searchPresetMarketSymbols } from '../markets';
import type { MarketHolding } from '../../types/workspace';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

describe('Market session hours & tools helpers', () => {
  it('computes India (BSE/NSE) and US market status accurately in IST', () => {
    // 2026-12-28 is Monday. 05:30 UTC = 11:00 AM IST (India Open, US Closed)
    const monMorning = new Date(Date.UTC(2026, 11, 28, 5, 30, 0));
    const s1 = getMarketSessionStatus(monMorning);
    expect(s1.indiaOpen).toBe(true);
    expect(s1.usOpen).toBe(false);

    // 2026-12-28 15:00 UTC = 8:30 PM IST (India Closed, US Open)
    const monEvening = new Date(Date.UTC(2026, 11, 28, 15, 0, 0));
    const s2 = getMarketSessionStatus(monEvening);
    expect(s2.indiaOpen).toBe(false);
    expect(s2.usOpen).toBe(true);

    // 2026-12-27 is Sunday -> both closed
    const sunday = new Date(Date.UTC(2026, 11, 27, 6, 0, 0));
    const s3 = getMarketSessionStatus(sunday);
    expect(s3.indiaOpen).toBe(false);
    expect(s3.usOpen).toBe(false);
  });

  it('evaluates portfolio P&L, allocation, and exports CSV cleanly', () => {
    const holdings: MarketHolding[] = [
      {
        id: 'h1',
        symbol: 'RELIANCE',
        name: 'Reliance Industries',
        type: 'stock',
        quantity: 10,
        avgBuyPrice: 2500,
        currentPrice: 2800,
        createdAt: '2026-12-01T00:00:00Z',
        updatedAt: '2026-12-01T00:00:00Z',
      },
      {
        id: 'h2',
        symbol: 'NIFTYBEES',
        name: 'Nifty 50 ETF',
        type: 'etf',
        quantity: 100,
        avgBuyPrice: 250,
        currentPrice: 240,
        createdAt: '2026-12-01T00:00:00Z',
        updatedAt: '2026-12-01T00:00:00Z',
      },
    ];

    const summary = evaluatePortfolio(holdings);
    expect(summary.totalInvested).toBe(50000);
    expect(summary.totalCurrentValue).toBe(52000);
    expect(summary.totalPnl).toBe(2000);
    expect(summary.totalPnlPercent).toBeCloseTo(4, 2);
    expect(summary.byType.stock).toBe(28000);
    expect(summary.byType.etf).toBe(24000);

    const csv = holdingsToCsv(summary);
    expect(csv).toContain('RELIANCE');
    expect(csv).toContain('NIFTYBEES');
  });

  it('searches popular global & Indian markets by plain name without needing ticker codes', () => {
    expect(searchPresetMarketSymbols('gold').some((s) => s.symbol === 'OANDA:XAUUSD')).toBe(true);
    expect(searchPresetMarketSymbols('oil').some((s) => s.symbol === 'TVC:USOIL')).toBe(true);
    expect(searchPresetMarketSymbols('tata').some((s) => s.symbol === 'BSE:TATAMOTORS')).toBe(true);
    expect(searchPresetMarketSymbols('nikkei').some((s) => s.symbol === 'TVC:NI225')).toBe(true);

    const overview = buildGlobalMarketOverviewConfig('dark');
    expect(Array.isArray(overview.tabs)).toBe(true);
    expect((overview.tabs as unknown[]).length).toBe(4);
  });

  it('computes SIP, Lumpsum, Average Down, and Equity P&L with charges accurately', () => {
    const sip = calculateSip(5000, 12, 10);
    expect(sip.invested).toBe(600000);
    expect(sip.totalValue).toBeGreaterThan(1100000);

    const lump = calculateLumpsum(100000, 12, 10);
    expect(lump.invested).toBe(100000);
    expect(lump.totalValue).toBe(310585);

    const avg = calculateAverageDown(10, 500, 10, 400);
    expect(avg.totalQty).toBe(20);
    expect(avg.avgPrice).toBe(450);
    expect(avg.totalInvested).toBe(9000);

    const pnl = calculateEquityPnl({
      buyPrice: 100,
      sellPrice: 120,
      quantity: 100,
      mode: 'delivery',
    });
    expect(pnl.grossPnl).toBe(2000);
    expect(pnl.totalCharges).toBeGreaterThan(0);
    expect(pnl.netPnl).toBeLessThan(2000);
    expect(pnl.breakeven).toBeGreaterThan(100);
  });
});

describe('Market Hub UI tabs', () => {
  let container: HTMLDivElement;
  let root: ReturnType<typeof createRoot>;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => {
      root.unmount();
    });
    container.remove();
    vi.unstubAllEnvs();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('searches live Indian (BSE & NSE) stocks via /api/stock-search, filters by exchange, and handles Add + Chart actions', async () => {
    vi.stubEnv('VITE_NEWS_API_BASE_URL', '');
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async () =>
      new Response(
        JSON.stringify({
          items: [
            {
              symbol: 'BSE:SUZLON',
              label: 'Suzlon Energy Limited',
              region: 'india',
              exchange: 'BSE',
            },
            {
              symbol: 'NSE:SUZLON',
              label: 'Suzlon Energy Limited',
              region: 'india',
              exchange: 'NSE',
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    );

    const directResults = await searchStocksLive('suzlon');
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/stock-search?q=suzlon',
      expect.objectContaining({ headers: { Accept: 'application/json' } })
    );
    expect(directResults).toEqual([
      {
        symbol: 'BSE:SUZLON',
        label: 'Suzlon Energy Limited',
        region: 'india',
        exchange: 'BSE',
      },
      {
        symbol: 'NSE:SUZLON',
        label: 'Suzlon Energy Limited',
        region: 'india',
        exchange: 'NSE',
      },
    ]);

    vi.useFakeTimers();
    const onAddSymbol = vi.fn();
    const onViewChart = vi.fn();

    await act(async () => {
      root.render(
        React.createElement(LiveStockSearchBox, {
          watchlist: [],
          isOnline: true,
          compact: true,
          onAddSymbol,
          onViewChart,
        })
      );
    });

    const input = container.querySelector('input[type="text"]') as HTMLInputElement;
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
    await act(async () => {
      setter?.call(input, 'suzlon');
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await act(async () => {
      vi.advanceTimersByTime(320);
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(container.textContent).toContain('Suzlon Energy Limited');
    expect(container.textContent).toContain('BSE:SUZLON');
    expect(container.textContent).toContain('NSE:SUZLON');

    // Filter to NSE only
    const nsePill = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent?.trim() === 'NSE'
    );
    await act(async () => {
      nsePill!.click();
    });
    expect(container.textContent).toContain('NSE:SUZLON');
    expect(container.textContent).not.toContain('BSE:SUZLON');

    // Switch back to All and click Add + Open chart
    const allPill = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent?.trim() === 'All'
    );
    await act(async () => {
      allPill!.click();
    });

    const addBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Add')
    );
    expect(addBtn).toBeTruthy();
    await act(async () => {
      addBtn!.click();
    });
    expect(onAddSymbol).toHaveBeenCalledWith({
      symbol: 'BSE:SUZLON',
      label: 'Suzlon Energy Limited',
      region: 'india',
    });

    const chartBtn = container.querySelector('button[title="Open chart"]') as HTMLButtonElement;
    expect(chartBtn).toBeTruthy();
    await act(async () => {
      chartBtn.click();
    });
    expect(onViewChart).toHaveBeenCalledWith('BSE:SUZLON');
  });

  it('fetches and renders Dhan-style live price, 52W High/Low, Day Range, and Indian volume stats', async () => {
    vi.stubEnv('VITE_NEWS_API_BASE_URL', '');
    expect(formatQuoteVolume(28600082, 'INR')).toBe('2.86 Cr');
    expect(formatQuoteVolume(501969, 'INR')).toBe('5.02 L');
    expect(formatQuoteVolume(26226685, 'USD')).toBe('26.23 M');

    vi.spyOn(globalThis, 'fetch').mockImplementation(async () =>
      new Response(
        JSON.stringify({
          symbol: 'BSE:SUZLON',
          yahooSymbol: 'SUZLON.BO',
          price: 31.07,
          previousClose: 30.8,
          open: 30.9,
          change: 0.27,
          changePercent: 0.88,
          dayHigh: 31.29,
          dayLow: 30.51,
          week52High: 60.45,
          week52Low: 29.95,
          volume: 28600082,
          currency: 'INR',
          exchange: 'BSE',
          marketTime: '2027-01-02T10:00:00.000Z',
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    );

    const direct = await fetchStockQuote('BSE:SUZLON');
    expect(direct.week52High).toBe(60.45);
    expect(direct.week52Low).toBe(29.95);

    await act(async () => {
      root.render(
        React.createElement(StockQuoteSnapshotCard, {
          symbol: 'BSE:SUZLON',
          isOnline: true,
        })
      );
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(container.textContent).toContain('31.07');
    expect(container.textContent).toContain('2.86 Cr');
    expect(container.textContent).toContain('60.45');
    expect(container.textContent).toContain('29.95');
    expect(container.textContent).toContain('Day Low');
    expect(container.textContent).toContain('52W High');
  });

  it('loads 52W High, 52W Low, Gainers, Losers & Volume lists in MarketScannerTab', async () => {
    vi.stubEnv('VITE_NEWS_API_BASE_URL', '');
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      return new Response(
        JSON.stringify({
          category: url.includes('52w_low') ? '52w_low' : '52w_high',
          exchange: url.includes('exchange=BSE') ? 'BSE' : 'NSE',
          totalCount: 28,
          items: [
            {
              symbol: url.includes('exchange=BSE') ? 'BSE:ETERNAL' : 'NSE:ETERNAL',
              ticker: 'ETERNAL',
              name: 'Eternal Limited',
              exchange: url.includes('exchange=BSE') ? 'BSE' : 'NSE',
              price: 417.95,
              change: 0.95,
              changePercent: 0.23,
              volume: 13831718,
              week52High: 419.5,
              week52Low: 212.6,
              marketCap: 4000000000000,
            },
          ],
          fetchedAt: '2027-01-02T10:00:00.000Z',
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    });

    const direct = await fetchMarketScanner('52w_high', 'NSE');
    expect(direct.items[0].ticker).toBe('ETERNAL');
    expect(direct.items[0].week52High).toBe(419.5);

    const onAddSymbol = vi.fn();
    const onViewChart = vi.fn();
    await act(async () => {
      root.render(
        React.createElement(MarketScannerTab, {
          watchlist: [],
          isOnline: true,
          onAddSymbol,
          onViewChart,
        })
      );
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(container.textContent).toContain('Eternal Limited');
    expect(container.textContent).toContain('1.38 Cr');
    expect(container.textContent).toContain('419.50');

    // Switch to BSE exchange toggle
    const bseBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent?.trim() === 'BSE'
    )!;
    await act(async () => {
      bseBtn.click();
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining('exchange=BSE'),
      expect.anything()
    );
  });

  it('shows Groww-style Sectors grid and drills into sector stocks on click', async () => {
    vi.stubEnv('VITE_NEWS_API_BASE_URL', '');
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('category=sectors')) {
        return new Response(
          JSON.stringify({
            category: 'sectors',
            exchange: 'NSE',
            totalCount: 142,
            sectors: [
              {
                id: 'Finance',
                label: 'Banking & Finance',
                icon: 'bank',
                count: 106,
                avgChangePercent: 0.45,
                gainers: 62,
                losers: 44,
                topStock: 'HDFCBANK',
              },
              {
                id: 'Technology Services',
                label: 'IT & Software',
                icon: 'cpu',
                count: 36,
                avgChangePercent: -0.25,
                gainers: 15,
                losers: 21,
                topStock: 'TCS',
              },
            ],
            items: [],
            fetchedAt: '2027-01-02T10:00:00.000Z',
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      return new Response(
        JSON.stringify({
          category: 'sector',
          exchange: 'NSE',
          totalCount: 106,
          items: [
            {
              symbol: 'NSE:HDFCBANK',
              ticker: 'HDFCBANK',
              name: 'HDFC Bank Limited',
              exchange: 'NSE',
              price: 1750,
              change: 15,
              changePercent: 0.86,
              volume: 9500000,
              week52High: 1850,
              week52Low: 1450,
              marketCap: 13000000000000,
            },
          ],
          fetchedAt: '2027-01-02T10:00:00.000Z',
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    });

    await act(async () => {
      root.render(
        React.createElement(MarketScannerTab, {
          watchlist: [],
          isOnline: true,
          onAddSymbol: vi.fn(),
          onViewChart: vi.fn(),
        })
      );
      await Promise.resolve();
      await Promise.resolve();
    });

    const sectorsBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent?.trim() === 'Sectors'
    )!;
    await act(async () => {
      sectorsBtn.click();
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(container.textContent).toContain('Banking & Finance');
    expect(container.textContent).toContain('IT & Software');
    expect(container.textContent).toContain('HDFCBANK');

    const bankCard = container.querySelector('[data-testid="sector-card-Finance"]') as HTMLButtonElement;
    await act(async () => {
      bankCard.click();
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(container.textContent).toContain('HDFC Bank Limited');
    expect(container.textContent).toContain('All Sectors');

    // Clicking a stock row opens StockDetailModal with live Chart & full data
    const stockRow = container.querySelector('tbody tr') as HTMLTableRowElement;
    await act(async () => {
      stockRow.click();
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(container.querySelector('[data-testid="stock-detail-modal"]')).not.toBeNull();
    expect(container.querySelector('[data-testid="stock-detail-chart"]')).not.toBeNull();
    expect(container.textContent).toContain('Market Cap');
    expect(container.textContent).toContain('Screener');
  });

  it('renders upcoming US & India economic events with IST date/time and high-impact filter', async () => {
    vi.stubEnv('VITE_NEWS_API_BASE_URL', '');
    vi.spyOn(globalThis, 'fetch').mockImplementation(async () =>
      new Response(
        JSON.stringify({
          countries: 'US,IN',
          events: [
            {
              id: 'ev1',
              title: 'Non Farm Payrolls',
              country: 'US',
              category: 'Labour',
              date: '2027-01-08T13:30:00.000Z', // 7:00 PM IST
              importance: 1,
              actual: null,
              forecast: '67',
              previous: '-6',
              unit: 'K',
            },
            {
              id: 'ev2',
              title: 'India GDP Fiscal Year',
              country: 'IN',
              category: 'GDP',
              date: '2027-01-07T12:00:00.000Z', // 5:30 PM IST
              importance: 1,
              actual: null,
              forecast: null,
              previous: '7.7',
              unit: '%',
            },
          ],
          fetchedAt: '2027-01-02T10:00:00.000Z',
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    );

    const direct = await fetchEconomicCalendar('US,IN');
    expect(direct.events).toHaveLength(2);

    await act(async () => {
      root.render(React.createElement(EconomicCalendarPanel, { isOnline: true }));
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(container.textContent).toContain('Non Farm Payrolls');
    expect(container.textContent).toContain('India GDP Fiscal Year');
    expect(container.textContent).toContain('IST');
    expect(container.textContent).toContain('7:00');
  });

  it('renders Portfolio summary and opens calculators tab cleanly', () => {
    act(() => {
      root.render(
        React.createElement(MarketPortfolioTab, {
          holdings: [
            {
              id: 'h1',
              symbol: 'TCS',
              name: 'TCS',
              type: 'stock',
              quantity: 5,
              avgBuyPrice: 3500,
              currentPrice: 3900,
              createdAt: '2026-12-01T00:00:00Z',
              updatedAt: '2026-12-01T00:00:00Z',
            },
          ],
          currency: '₹',
          onSaveHolding: () => {},
          onDeleteHolding: () => {},
        })
      );
    });

    expect(container.textContent).toContain('TCS');
    expect(container.textContent).toContain('19,500');
    expect(container.textContent).toContain('+₹2,000');

    act(() => {
      root.render(React.createElement(MarketCalculatorsTab, { currency: '₹' }));
    });
    expect(container.textContent).toContain('SIP');
    expect(container.textContent).toContain('Avg Down');
    expect(container.textContent).toContain('P&L & Charges');
  });
});
