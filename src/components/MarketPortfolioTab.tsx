import React, { useMemo, useState } from 'react';
import {
  Briefcase,
  Download,
  Edit3,
  Plus,
  Trash2,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import type { MarketHolding, MarketHoldingType } from '../types/workspace';
import { downloadPortfolioCsv, evaluatePortfolio } from '../lib/marketTools';
import { formatCurrency } from '../lib/finance';
import { getTodayKey } from '../lib/storage';
import { Modal } from './Modal';

export interface MarketHoldingInput {
  id?: string;
  symbol: string;
  name: string;
  type: MarketHoldingType;
  quantity: number;
  avgBuyPrice: number;
  currentPrice: number;
  buyDate: string | null;
  notes: string;
}

interface MarketPortfolioTabProps {
  holdings: MarketHolding[];
  currency: string;
  onSaveHolding: (input: MarketHoldingInput) => void;
  onDeleteHolding: (id: string) => void;
}

const TYPE_LABEL: Record<MarketHoldingType, string> = {
  stock: 'Stock',
  etf: 'ETF',
  mf: 'Mutual Fund',
};

const TYPE_BADGE_CLASS: Record<MarketHoldingType, string> = {
  stock: 'bg-indigo-100 text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-300',
  etf: 'bg-cyan-100 text-cyan-700 dark:bg-cyan-500/20 dark:text-cyan-300',
  mf: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300',
};

export const MarketPortfolioTab: React.FC<MarketPortfolioTabProps> = ({
  holdings,
  currency,
  onSaveHolding,
  onDeleteHolding,
}) => {
  const summary = useMemo(() => evaluatePortfolio(holdings), [holdings]);
  const [typeFilter, setTypeFilter] = useState<'all' | MarketHoldingType>('all');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [symbol, setSymbol] = useState('');
  const [name, setName] = useState('');
  const [type, setType] = useState<MarketHoldingType>('stock');
  const [qty, setQty] = useState('');
  const [buyPrice, setBuyPrice] = useState('');
  const [currentPrice, setCurrentPrice] = useState('');
  const [buyDate, setBuyDate] = useState(getTodayKey());
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string | null>(null);

  const visibleItems = useMemo(
    () =>
      typeFilter === 'all'
        ? summary.items
        : summary.items.filter((i) => i.holding.type === typeFilter),
    [summary.items, typeFilter]
  );

  const openAdd = () => {
    setEditingId(null);
    setSymbol('');
    setName('');
    setType('stock');
    setQty('');
    setBuyPrice('');
    setCurrentPrice('');
    setBuyDate(getTodayKey());
    setNotes('');
    setError(null);
    setModalOpen(true);
  };

  const openEdit = (h: MarketHolding) => {
    setEditingId(h.id);
    setSymbol(h.symbol);
    setName(h.name);
    setType(h.type);
    setQty(String(h.quantity));
    setBuyPrice(String(h.avgBuyPrice));
    setCurrentPrice(String(h.currentPrice));
    setBuyDate(h.buyDate ?? getTodayKey());
    setNotes(h.notes ?? '');
    setError(null);
    setModalOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const cleanSym = symbol.trim().toUpperCase();
    const q = Number(qty);
    const b = Number(buyPrice);
    const c = currentPrice === '' ? b : Number(currentPrice);
    if (!cleanSym) {
      setError('Symbol / Fund name is required.');
      return;
    }
    if (!Number.isFinite(q) || q <= 0) {
      setError('Enter a valid quantity greater than 0.');
      return;
    }
    if (!Number.isFinite(b) || b <= 0) {
      setError('Enter a valid buy price greater than 0.');
      return;
    }
    if (!Number.isFinite(c) || c < 0) {
      setError('Enter a valid current price.');
      return;
    }
    onSaveHolding({
      id: editingId ?? undefined,
      symbol: cleanSym,
      name: name.trim() || cleanSym,
      type,
      quantity: q,
      avgBuyPrice: b,
      currentPrice: c,
      buyDate: buyDate || null,
      notes: notes.trim(),
    });
    setModalOpen(false);
  };

  const isProfit = summary.totalPnl >= 0;

  return (
    <div className="space-y-5">
      {/* Portfolio Summary KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-xs">
          <div className="text-xs text-slate-500 dark:text-slate-400">Total Invested</div>
          <div className="text-2xl font-bold tabular-nums text-slate-900 dark:text-slate-100 mt-1">
            {formatCurrency(summary.totalInvested, currency)}
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">
            {holdings.length} {holdings.length === 1 ? 'holding' : 'holdings'} (View-Only)
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-xs">
          <div className="text-xs text-slate-500 dark:text-slate-400">Current Value</div>
          <div className="text-2xl font-bold tabular-nums text-slate-900 dark:text-slate-100 mt-1">
            {formatCurrency(summary.totalCurrentValue, currency)}
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">
            Update LTP anytime via Edit
          </div>
        </div>

        <div
          className={`rounded-2xl border p-4 shadow-xs ${
            isProfit
              ? 'border-emerald-200/70 dark:border-emerald-500/25 bg-emerald-50/50 dark:bg-emerald-500/[0.08]'
              : 'border-rose-200/70 dark:border-rose-500/25 bg-rose-50/50 dark:bg-rose-500/[0.08]'
          }`}
        >
          <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-300">
            <span>Total P&amp;L</span>
            {isProfit ? (
              <TrendingUp className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            ) : (
              <TrendingDown className="w-4 h-4 text-rose-600 dark:text-rose-400" />
            )}
          </div>
          <div
            className={`text-2xl font-bold tabular-nums mt-1 ${
              isProfit
                ? 'text-emerald-700 dark:text-emerald-300'
                : 'text-rose-700 dark:text-rose-300'
            }`}
          >
            {isProfit ? '+' : ''}
            {formatCurrency(summary.totalPnl, currency)}
          </div>
          <div
            className={`text-xs font-semibold tabular-nums mt-0.5 ${
              isProfit
                ? 'text-emerald-600 dark:text-emerald-400'
                : 'text-rose-600 dark:text-rose-400'
            }`}
          >
            {isProfit ? '+' : ''}
            {summary.totalPnlPercent.toFixed(2)}% overall
          </div>
        </div>
      </div>

      {/* Allocation Strip */}
      {summary.totalCurrentValue > 0 && (
        <div className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-xs space-y-2">
          <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-300">
            <span className="font-semibold">Portfolio Allocation</span>
            <span className="flex flex-wrap items-center gap-3 text-[11px]">
              <span className="inline-flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-full bg-indigo-500" />
                Stocks {Math.round((summary.byType.stock / summary.totalCurrentValue) * 100)}%
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-full bg-cyan-500" />
                ETFs {Math.round((summary.byType.etf / summary.totalCurrentValue) * 100)}%
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
                MF {Math.round((summary.byType.mf / summary.totalCurrentValue) * 100)}%
              </span>
            </span>
          </div>
          <div className="w-full h-2.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden flex">
            <div
              className="h-full bg-indigo-500"
              style={{ width: `${(summary.byType.stock / summary.totalCurrentValue) * 100}%` }}
            />
            <div
              className="h-full bg-cyan-500"
              style={{ width: `${(summary.byType.etf / summary.totalCurrentValue) * 100}%` }}
            />
            <div
              className="h-full bg-emerald-500"
              style={{ width: `${(summary.byType.mf / summary.totalCurrentValue) * 100}%` }}
            />
          </div>
        </div>
      )}

      {/* Holdings Header + Actions */}
      <section className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2 flex-wrap">
            <Briefcase className="w-4 h-4 accent-text" />
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              My Holdings (View-Only Tracker)
            </h2>
            <div className="inline-flex items-center gap-1 p-0.5 rounded-xl bg-slate-100 dark:bg-slate-800 ml-1">
              {(['all', 'stock', 'etf', 'mf'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setTypeFilter(t)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-medium transition-colors ${
                    typeFilter === t
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {t === 'all' ? 'All' : TYPE_LABEL[t]}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => downloadPortfolioCsv(summary)}
              disabled={holdings.length === 0}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-45"
            >
              <Download className="w-3.5 h-3.5" />
              <span>CSV</span>
            </button>
            <button
              type="button"
              onClick={openAdd}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl accent-bg text-white text-xs font-medium"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Holding</span>
            </button>
          </div>
        </div>

        {visibleItems.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-800 py-10 px-4 text-center space-y-2">
            <Briefcase className="w-7 h-7 mx-auto text-slate-400" />
            <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
              No holdings added yet.
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
              Track your stocks, ETFs, and Mutual Funds in one place with automatic invested value, P&amp;L, and allocation (no broker login or trading needed).
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {visibleItems.map(({ holding, invested, currentValue, pnl, pnlPercent }) => {
              const green = pnl >= 0;
              return (
                <div
                  key={holding.id}
                  className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {holding.name}
                      </span>
                      <span className="text-[11px] font-mono text-slate-400">{holding.symbol}</span>
                      <span className={`px-2 py-0.5 rounded-md text-[10px] font-semibold ${TYPE_BADGE_CLASS[holding.type]}`}>
                        {TYPE_LABEL[holding.type]}
                      </span>
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums flex flex-wrap gap-2">
                      <span>Qty: <strong className="text-slate-700 dark:text-slate-200">{holding.quantity}</strong></span>
                      <span>•</span>
                      <span>Avg: {formatCurrency(holding.avgBuyPrice, currency)}</span>
                      <span>•</span>
                      <span>LTP: {formatCurrency(holding.currentPrice, currency)}</span>
                      <span>•</span>
                      <span>Inv: {formatCurrency(invested, currency)}</span>
                    </div>
                    {holding.notes && (
                      <p className="text-[11px] text-slate-400 truncate max-w-xl">{holding.notes}</p>
                    )}
                  </div>

                  <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                    <div className="text-right tabular-nums">
                      <div className="text-sm font-bold text-slate-900 dark:text-slate-100">
                        {formatCurrency(currentValue, currency)}
                      </div>
                      <div
                        className={`text-xs font-semibold ${
                          green
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-rose-600 dark:text-rose-400'
                        }`}
                      >
                        {green ? '+' : ''}
                        {formatCurrency(pnl, currency)} ({green ? '+' : ''}
                        {pnlPercent.toFixed(2)}%)
                      </div>
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => openEdit(holding)}
                        aria-label={`Edit holding ${holding.symbol}`}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteHolding(holding.id)}
                        aria-label={`Delete holding ${holding.symbol}`}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/10"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Add / Edit Holding Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingId ? 'Edit Holding' : 'Add Holding (View-Only)'}
        description="Track quantity, buy average, and current price (LTP) for P&L calculation."
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="h-symbol" className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Symbol / Code
              </label>
              <input
                id="h-symbol"
                type="text"
                required
                value={symbol}
                onChange={(e) => setSymbol(e.target.value)}
                placeholder="e.g., RELIANCE"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/60 text-sm font-mono uppercase accent-ring"
              />
            </div>
            <div>
              <label htmlFor="h-type" className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Type
              </label>
              <select
                id="h-type"
                value={type}
                onChange={(e) => setType(e.target.value as MarketHoldingType)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/60 text-sm accent-ring"
              >
                <option value="stock">Stock</option>
                <option value="etf">ETF</option>
                <option value="mf">Mutual Fund</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="h-name" className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Display Name
              </label>
              <input
                id="h-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Reliance Ind."
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/60 text-sm accent-ring"
              />
            </div>
            <div>
              <label htmlFor="h-date" className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Buy Date
              </label>
              <input
                id="h-date"
                type="date"
                value={buyDate}
                onChange={(e) => setBuyDate(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/60 text-sm accent-ring"
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2.5">
            <div>
              <label htmlFor="h-qty" className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Qty / Units
              </label>
              <input
                id="h-qty"
                type="number"
                step="0.001"
                required
                value={qty}
                onChange={(e) => setQty(e.target.value)}
                placeholder="10"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/60 text-sm font-semibold tabular-nums accent-ring"
              />
            </div>
            <div>
              <label htmlFor="h-buy" className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Avg Buy ({currency})
              </label>
              <input
                id="h-buy"
                type="number"
                step="0.01"
                required
                value={buyPrice}
                onChange={(e) => setBuyPrice(e.target.value)}
                placeholder="2500"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/60 text-sm font-semibold tabular-nums accent-ring"
              />
            </div>
            <div>
              <label htmlFor="h-ltp" className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Current LTP
              </label>
              <input
                id="h-ltp"
                type="number"
                step="0.01"
                value={currentPrice}
                onChange={(e) => setCurrentPrice(e.target.value)}
                placeholder="2750"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/60 text-sm font-semibold tabular-nums accent-ring"
              />
            </div>
          </div>

          <div>
            <label htmlFor="h-notes" className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              Notes (Optional)
            </label>
            <input
              id="h-notes"
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Long term, target, broker name..."
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/60 text-sm accent-ring"
            />
          </div>

          {error && (
            <div className="rounded-xl bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/30 px-3.5 py-2 text-xs text-rose-700 dark:text-rose-300">
              {error}
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-600 dark:text-slate-300"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-xl accent-bg text-white text-sm font-semibold"
            >
              {editingId ? 'Save Changes' : 'Save Holding'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
