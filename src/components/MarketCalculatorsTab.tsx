import React, { useMemo, useState } from 'react';
import { Calculator } from 'lucide-react';
import {
  calculateAverageDown,
  calculateEquityPnl,
  calculateLumpsum,
  calculateSip,
} from '../lib/marketTools';
import { formatCurrency } from '../lib/finance';

type CalcMode = 'sip' | 'lumpsum' | 'average' | 'pnl';

interface MarketCalculatorsTabProps {
  currency: string;
}

export const MarketCalculatorsTab: React.FC<MarketCalculatorsTabProps> = ({ currency }) => {
  const [mode, setMode] = useState<CalcMode>('sip');

  // SIP
  const [sipMonthly, setSipMonthly] = useState('5000');
  const [sipRate, setSipRate] = useState('12');
  const [sipYears, setSipYears] = useState('10');

  // Lumpsum
  const [lumpPrincipal, setLumpPrincipal] = useState('100000');
  const [lumpRate, setLumpRate] = useState('12');
  const [lumpYears, setLumpYears] = useState('10');

  // Average Down
  const [qty1, setQty1] = useState('10');
  const [price1, setPrice1] = useState('500');
  const [qty2, setQty2] = useState('10');
  const [price2, setPrice2] = useState('400');

  // Equity P&L / Brokerage
  const [pnlBuy, setPnlBuy] = useState('430');
  const [pnlSell, setPnlSell] = useState('465');
  const [pnlQty, setPnlQty] = useState('25');
  const [pnlMode, setPnlMode] = useState<'delivery' | 'intraday'>('delivery');

  const sipResult = useMemo(
    () => calculateSip(Number(sipMonthly) || 0, Number(sipRate) || 0, Number(sipYears) || 0),
    [sipMonthly, sipRate, sipYears]
  );

  const lumpResult = useMemo(
    () => calculateLumpsum(Number(lumpPrincipal) || 0, Number(lumpRate) || 0, Number(lumpYears) || 0),
    [lumpPrincipal, lumpRate, lumpYears]
  );

  const avgResult = useMemo(
    () =>
      calculateAverageDown(
        Number(qty1) || 0,
        Number(price1) || 0,
        Number(qty2) || 0,
        Number(price2) || 0
      ),
    [qty1, price1, qty2, price2]
  );

  const pnlResult = useMemo(
    () =>
      calculateEquityPnl({
        buyPrice: Number(pnlBuy) || 0,
        sellPrice: Number(pnlSell) || 0,
        quantity: Number(pnlQty) || 0,
        mode: pnlMode,
      }),
    [pnlBuy, pnlSell, pnlQty, pnlMode]
  );

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Calculator className="w-4 h-4 accent-text" />
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Stock Market Calculators
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                SIP, Lumpsum, Average-Down, and Indian Equity P&amp;L with estimated STT/GST charges.
              </p>
            </div>
          </div>

          <div className="inline-flex flex-wrap gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800">
            {(
              [
                { id: 'sip', label: 'SIP' },
                { id: 'lumpsum', label: 'Lumpsum' },
                { id: 'average', label: 'Avg Down' },
                { id: 'pnl', label: 'P&L & Charges' },
              ] as { id: CalcMode; label: string }[]
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setMode(opt.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                  mode === opt.id
                    ? 'accent-bg text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* SIP CALCULATOR */}
        {mode === 'sip' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Monthly Investment ({currency})
                </label>
                <input
                  type="number"
                  aria-label="Monthly SIP amount"
                  value={sipMonthly}
                  onChange={(e) => setSipMonthly(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/60 text-sm font-semibold tabular-nums accent-ring"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Expected Return (% p.a.)
                  </label>
                  <input
                    type="number"
                    step="0.5"
                    aria-label="SIP expected return"
                    value={sipRate}
                    onChange={(e) => setSipRate(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/60 text-sm font-semibold tabular-nums accent-ring"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Time Period (Years)
                  </label>
                  <input
                    type="number"
                    aria-label="SIP years"
                    value={sipYears}
                    onChange={(e) => setSipYears(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/60 text-sm font-semibold tabular-nums accent-ring"
                  />
                </div>
              </div>
            </div>

            <div className="rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200/80 dark:border-slate-700/80 p-5 space-y-4">
              <div className="grid grid-cols-3 gap-3 tabular-nums">
                <div>
                  <div className="text-[11px] text-slate-500">Invested</div>
                  <div className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100 mt-0.5">
                    {formatCurrency(sipResult.invested, currency)}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-slate-500">Est. Returns</div>
                  <div className="text-sm sm:text-base font-bold text-emerald-600 dark:text-emerald-400 mt-0.5">
                    {formatCurrency(sipResult.returns, currency)}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-slate-500">Total Value</div>
                  <div className="text-sm sm:text-base font-bold accent-text mt-0.5">
                    {formatCurrency(sipResult.totalValue, currency)}
                  </div>
                </div>
              </div>
              {sipResult.totalValue > 0 && (
                <div className="space-y-1">
                  <div className="w-full h-3 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden flex">
                    <div
                      className="h-full bg-indigo-500"
                      style={{ width: `${(sipResult.invested / sipResult.totalValue) * 100}%` }}
                    />
                    <div
                      className="h-full bg-emerald-500"
                      style={{ width: `${(sipResult.returns / sipResult.totalValue) * 100}%` }}
                    />
                  </div>
                  <div className="flex justify-between text-[11px] text-slate-500">
                    <span>Invested ({Math.round((sipResult.invested / sipResult.totalValue) * 100)}%)</span>
                    <span>Wealth Gain ({Math.round((sipResult.returns / sipResult.totalValue) * 100)}%)</span>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* LUMPSUM CALCULATOR */}
        {mode === 'lumpsum' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  One-Time Investment ({currency})
                </label>
                <input
                  type="number"
                  value={lumpPrincipal}
                  onChange={(e) => setLumpPrincipal(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/60 text-sm font-semibold tabular-nums accent-ring"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Return (% p.a.)
                  </label>
                  <input
                    type="number"
                    step="0.5"
                    value={lumpRate}
                    onChange={(e) => setLumpRate(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/60 text-sm font-semibold tabular-nums accent-ring"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Years
                  </label>
                  <input
                    type="number"
                    value={lumpYears}
                    onChange={(e) => setLumpYears(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/60 text-sm font-semibold tabular-nums accent-ring"
                  />
                </div>
              </div>
            </div>

            <div className="rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200/80 dark:border-slate-700/80 p-5 flex items-center">
              <div className="grid grid-cols-3 gap-3 w-full tabular-nums">
                <div>
                  <div className="text-[11px] text-slate-500">Invested</div>
                  <div className="text-sm sm:text-base font-bold mt-0.5">
                    {formatCurrency(lumpResult.invested, currency)}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-slate-500">Est. Gain</div>
                  <div className="text-sm sm:text-base font-bold text-emerald-600 dark:text-emerald-400 mt-0.5">
                    {formatCurrency(lumpResult.returns, currency)}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-slate-500">Total Value</div>
                  <div className="text-sm sm:text-base font-bold accent-text mt-0.5">
                    {formatCurrency(lumpResult.totalValue, currency)}
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* AVERAGE DOWN CALCULATOR */}
        {mode === 'average' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  1st Buy Qty
                </label>
                <input
                  type="number"
                  aria-label="First buy quantity"
                  value={qty1}
                  onChange={(e) => setQty1(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/60 text-sm font-semibold tabular-nums accent-ring"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  1st Buy Price ({currency})
                </label>
                <input
                  type="number"
                  step="0.01"
                  aria-label="First buy price"
                  value={price1}
                  onChange={(e) => setPrice1(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/60 text-sm font-semibold tabular-nums accent-ring"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  2nd Buy Qty
                </label>
                <input
                  type="number"
                  aria-label="Second buy quantity"
                  value={qty2}
                  onChange={(e) => setQty2(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/60 text-sm font-semibold tabular-nums accent-ring"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  2nd Buy Price ({currency})
                </label>
                <input
                  type="number"
                  step="0.01"
                  aria-label="Second buy price"
                  value={price2}
                  onChange={(e) => setPrice2(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/60 text-sm font-semibold tabular-nums accent-ring"
                />
              </div>
            </div>

            <div className="rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200/80 dark:border-slate-700/80 p-5 flex items-center">
              <div className="grid grid-cols-3 gap-3 w-full tabular-nums">
                <div>
                  <div className="text-[11px] text-slate-500">Total Qty</div>
                  <div className="text-base font-bold mt-0.5">{avgResult.totalQty}</div>
                </div>
                <div>
                  <div className="text-[11px] text-slate-500">New Avg Price</div>
                  <div className="text-base font-bold text-emerald-600 dark:text-emerald-400 mt-0.5">
                    {formatCurrency(avgResult.avgPrice, currency)}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-slate-500">Total Invested</div>
                  <div className="text-base font-bold accent-text mt-0.5">
                    {formatCurrency(avgResult.totalInvested, currency)}
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* P&L & CHARGES CALCULATOR */}
        {mode === 'pnl' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="space-y-3">
              <div className="inline-flex gap-1 p-0.5 rounded-xl bg-slate-100 dark:bg-slate-800">
                <button
                  type="button"
                  onClick={() => setPnlMode('delivery')}
                  className={`px-3 py-1 rounded-lg text-xs font-medium ${
                    pnlMode === 'delivery' ? 'bg-white dark:bg-slate-900 shadow-xs' : 'text-slate-500'
                  }`}
                >
                  Delivery (CNC)
                </button>
                <button
                  type="button"
                  onClick={() => setPnlMode('intraday')}
                  className={`px-3 py-1 rounded-lg text-xs font-medium ${
                    pnlMode === 'intraday' ? 'bg-white dark:bg-slate-900 shadow-xs' : 'text-slate-500'
                  }`}
                >
                  Intraday (MIS)
                </button>
              </div>
              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Buy ({currency})
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    value={pnlBuy}
                    onChange={(e) => setPnlBuy(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/60 text-sm font-semibold tabular-nums accent-ring"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Sell ({currency})
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    value={pnlSell}
                    onChange={(e) => setPnlSell(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/60 text-sm font-semibold tabular-nums accent-ring"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Qty
                  </label>
                  <input
                    type="number"
                    value={pnlQty}
                    onChange={(e) => setPnlQty(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/60 text-sm font-semibold tabular-nums accent-ring"
                  />
                </div>
              </div>
            </div>

            <div className="rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200/80 dark:border-slate-700/80 p-5 space-y-2.5 tabular-nums text-xs sm:text-sm">
              <div className="flex justify-between">
                <span className="text-slate-500">Gross P&amp;L</span>
                <span className="font-semibold">{formatCurrency(pnlResult.grossPnl, currency)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Est. Charges (STT, GST, Stamp, etc.)</span>
                <span className="font-semibold text-amber-600 dark:text-amber-400">
                  -{formatCurrency(pnlResult.totalCharges, currency)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Breakeven Price</span>
                <span className="font-semibold">{formatCurrency(pnlResult.breakeven, currency)}</span>
              </div>
              <div className="flex justify-between pt-2 border-t border-slate-200 dark:border-slate-700 text-base font-bold">
                <span>Net P&amp;L</span>
                <span className={pnlResult.netPnl >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}>
                  {pnlResult.netPnl >= 0 ? '+' : ''}
                  {formatCurrency(pnlResult.netPnl, currency)} ({pnlResult.roiPercent.toFixed(2)}%)
                </span>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
