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
import { searchStocksLive } from '../marketNews';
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

  it('searches live Indian (BSE) stocks via /api/stock-search and handles Add + Chart actions', async () => {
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
      vi.advanceTimersByTime(350);
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(container.textContent).toContain('Suzlon Energy Limited');
    expect(container.textContent).toContain('BSE:SUZLON');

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
