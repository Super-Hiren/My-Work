import type { MarketHolding } from '../types/workspace';
import { getTodayKey } from './storage';

export interface MarketSessionStatus {
  indiaOpen: boolean;
  indiaLabel: string;
  usOpen: boolean;
  usLabel: string;
  istTimeLabel: string;
}

/**
 * Computes approximate IST market hours for India (BSE/NSE 09:15–15:30 Mon–Fri)
 * and US (NASDAQ/NYSE 19:00–01:30 IST Tue–Sat morning wrap).
 */
export function getMarketSessionStatus(now: Date = new Date()): MarketSessionStatus {
  const istMs = now.getTime() + 5.5 * 60 * 60 * 1000;
  const ist = new Date(istMs);
  const day = ist.getUTCDay(); // 0=Sun..6=Sat
  const mins = ist.getUTCHours() * 60 + ist.getUTCMinutes();
  const isWeekday = day >= 1 && day <= 5;

  const indiaOpen = isWeekday && mins >= 9 * 60 + 15 && mins < 15 * 60 + 30;
  const indiaLabel = indiaOpen
    ? 'Open (9:15–3:30 IST)'
    : isWeekday && mins < 9 * 60 + 15
      ? 'Pre-Open'
      : 'Closed';

  const usEveningOpen = isWeekday && mins >= 19 * 60;
  const usAfterMidnightOpen = day >= 2 && day <= 6 && mins < 1 * 60 + 30;
  const usOpen = usEveningOpen || usAfterMidnightOpen;
  const usLabel = usOpen ? 'Open (Live)' : 'Closed';

  const hh = ist.getUTCHours();
  const mm = String(ist.getUTCMinutes()).padStart(2, '0');
  const period = hh >= 12 ? 'PM' : 'AM';
  const h12 = hh % 12 === 0 ? 12 : hh % 12;

  return {
    indiaOpen,
    indiaLabel,
    usOpen,
    usLabel,
    istTimeLabel: `${h12}:${mm} ${period} IST`,
  };
}

// --- Portfolio Calculations ---

export interface HoldingEvaluation {
  holding: MarketHolding;
  invested: number;
  currentValue: number;
  pnl: number;
  pnlPercent: number;
}

export interface PortfolioSummary {
  totalInvested: number;
  totalCurrentValue: number;
  totalPnl: number;
  totalPnlPercent: number;
  byType: { stock: number; etf: number; mf: number };
  items: HoldingEvaluation[];
}

export function evaluatePortfolio(holdings: MarketHolding[]): PortfolioSummary {
  let totalInvested = 0;
  let totalCurrentValue = 0;
  const byType = { stock: 0, etf: 0, mf: 0 };

  const items: HoldingEvaluation[] = holdings.map((h) => {
    const qty = Number.isFinite(h.quantity) ? Math.max(0, h.quantity) : 0;
    const buy = Number.isFinite(h.avgBuyPrice) ? Math.max(0, h.avgBuyPrice) : 0;
    const cur = Number.isFinite(h.currentPrice) ? Math.max(0, h.currentPrice) : buy;
    const invested = qty * buy;
    const currentValue = qty * cur;
    const pnl = currentValue - invested;
    const pnlPercent = invested > 0 ? (pnl / invested) * 100 : 0;

    totalInvested += invested;
    totalCurrentValue += currentValue;
    byType[h.type] = (byType[h.type] ?? 0) + currentValue;

    return {
      holding: h,
      invested,
      currentValue,
      pnl,
      pnlPercent,
    };
  });

  const totalPnl = totalCurrentValue - totalInvested;
  const totalPnlPercent = totalInvested > 0 ? (totalPnl / totalInvested) * 100 : 0;

  return {
    totalInvested,
    totalCurrentValue,
    totalPnl,
    totalPnlPercent,
    byType,
    items,
  };
}

export function holdingsToCsv(summary: PortfolioSummary): string {
  const esc = (v: string) => (/[",\r\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
  const headers = ['Symbol', 'Name', 'Type', 'Qty', 'Avg Buy Price', 'Current Price', 'Invested', 'Current Value', 'P&L', 'P&L %', 'Notes'];
  const rows = summary.items.map((item) =>
    [
      esc(item.holding.symbol),
      esc(item.holding.name),
      esc(item.holding.type.toUpperCase()),
      esc(String(item.holding.quantity)),
      esc(String(item.holding.avgBuyPrice)),
      esc(String(item.holding.currentPrice)),
      esc(item.invested.toFixed(2)),
      esc(item.currentValue.toFixed(2)),
      esc(item.pnl.toFixed(2)),
      esc(`${item.pnlPercent.toFixed(2)}%`),
      esc(item.holding.notes ?? ''),
    ].join(',')
  );
  return [headers.join(','), ...rows].join('\n');
}

export function downloadPortfolioCsv(summary: PortfolioSummary): void {
  const csv = holdingsToCsv(summary);
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `myspace-portfolio-${getTodayKey()}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

// --- Stock Market Calculators ---

export function calculateSip(monthlyAmount: number, annualReturnPct: number, years: number) {
  const p = Math.max(0, monthlyAmount);
  const n = Math.max(0, Math.round(years * 12));
  const r = Math.max(0, annualReturnPct) / 100 / 12;
  const invested = p * n;
  const futureValue =
    n === 0 ? 0 : r === 0 ? invested : p * ((Math.pow(1 + r, n) - 1) / r) * (1 + r);
  const returns = futureValue - invested;
  return {
    invested: Math.round(invested),
    returns: Math.round(returns),
    totalValue: Math.round(futureValue),
  };
}

export function calculateLumpsum(principal: number, annualReturnPct: number, years: number) {
  const p = Math.max(0, principal);
  const t = Math.max(0, years);
  const r = Math.max(0, annualReturnPct) / 100;
  const totalValue = p * Math.pow(1 + r, t);
  return {
    invested: Math.round(p),
    returns: Math.round(totalValue - p),
    totalValue: Math.round(totalValue),
  };
}

export function calculateAverageDown(
  qty1: number,
  price1: number,
  qty2: number,
  price2: number
) {
  const q1 = Math.max(0, qty1);
  const p1 = Math.max(0, price1);
  const q2 = Math.max(0, qty2);
  const p2 = Math.max(0, price2);
  const totalQty = q1 + q2;
  const totalInvested = q1 * p1 + q2 * p2;
  const avgPrice = totalQty > 0 ? totalInvested / totalQty : 0;
  return {
    totalQty,
    totalInvested,
    avgPrice,
  };
}

/**
 * Estimates Indian equity P&L with approximate statutory charges (STT, exchange, SEBI, stamp duty, GST).
 * Brokerage is assumed ₹0 (delivery) / min(0.03%, ₹20) per leg (intraday) as a standard discount-broker estimate.
 */
export function calculateEquityPnl(params: {
  buyPrice: number;
  sellPrice: number;
  quantity: number;
  mode: 'delivery' | 'intraday';
}) {
  const buy = Math.max(0, params.buyPrice);
  const sell = Math.max(0, params.sellPrice);
  const qty = Math.max(0, params.quantity);
  const buyValue = buy * qty;
  const sellValue = sell * qty;
  const turnover = buyValue + sellValue;
  const grossPnl = sellValue - buyValue;

  const brokerage =
    params.mode === 'delivery'
      ? 0
      : Math.min(20, buyValue * 0.0003) + Math.min(20, sellValue * 0.0003);
  const stt = params.mode === 'delivery' ? turnover * 0.001 : sellValue * 0.00025;
  const exchangeTxn = turnover * 0.0000345;
  const sebiCharges = turnover * 0.000001;
  const stampDuty = buyValue * (params.mode === 'delivery' ? 0.00015 : 0.00003);
  const gst = (brokerage + exchangeTxn + sebiCharges) * 0.18;
  const totalCharges = brokerage + stt + exchangeTxn + sebiCharges + stampDuty + gst;
  const netPnl = grossPnl - totalCharges;
  const breakeven = qty > 0 ? buy + totalCharges / qty : 0;
  const roiPercent = buyValue > 0 ? (netPnl / buyValue) * 100 : 0;

  return {
    buyValue,
    sellValue,
    grossPnl,
    totalCharges,
    netPnl,
    breakeven,
    roiPercent,
  };
}

export const RESEARCH_HUB_LINKS: { label: string; description: string; url: string }[] = [
  {
    label: 'Screener.in',
    description: 'Fundamentals, PE, ROCE, balance sheets & ratios',
    url: 'https://www.screener.in/',
  },
  {
    label: 'NSE India',
    description: 'Option chain, NIFTY 50, bulk deals & circulars',
    url: 'https://www.nseindia.com/',
  },
  {
    label: 'BSE India',
    description: 'Corporate announcements, results & Sensex data',
    url: 'https://www.bseindia.com/',
  },
  {
    label: 'Tickertape',
    description: 'Market Mood Index (MMI) & stock forecasts',
    url: 'https://www.tickertape.in/',
  },
  {
    label: 'Trendlyne',
    description: 'DVM scores, shareholding & insider trades',
    url: 'https://trendlyne.com/',
  },
  {
    label: 'Tijori Finance',
    description: 'Revenue mix, segments & business metrics',
    url: 'https://www.tijorifinance.com/',
  },
];
