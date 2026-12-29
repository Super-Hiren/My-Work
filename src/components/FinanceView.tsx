import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDownRight,
  ArrowUpRight,
  Banknote,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Download,
  Edit3,
  Landmark,
  PieChart,
  PiggyBank,
  Plus,
  Search,
  Trash2,
  TrendingUp,
  Wallet,
  X,
} from 'lucide-react';
import type {
  FinanceOpeningBalances,
  FinanceTransaction,
  PaymentMode,
  TransactionType,
} from '../types/workspace';
import {
  EXPENSE_CATEGORIES,
  INCOME_CATEGORIES,
  calculateIncomeVsExpenseSeries,
  calculateSpendingByCategoryForList,
  calculateSummaryFromList,
  calculateWalletBalances,
  downloadTransactionsCsv,
  filterTransactionsByDateRange,
  formatCurrency,
  formatMonthLabel,
  getMonthKey,
  getMonthlyTransactions,
  getTransactionNotes,
  getTransactionPaymentMode,
  getTransactionTitle,
  normalizeOpeningBalances,
  shiftMonthKey,
} from '../lib/finance';
import { getTodayKey } from '../lib/storage';
import { Modal } from './Modal';

export type TransactionInput = {
  id?: string;
  title: string;
  amount: number;
  type: TransactionType;
  paymentMode: PaymentMode;
  category: string;
  date: string;
  notes: string;
};

type DateFilterMode = 'all' | 'month' | 'custom';

interface FinanceViewProps {
  transactions: FinanceTransaction[];
  currency: string;
  openingBalances?: FinanceOpeningBalances;
  autoOpenNewTransaction: boolean;
  onConsumeAutoOpenNewTransaction: () => void;
  onSaveTransaction: (tx: TransactionInput) => void;
  onDeleteTransaction: (txId: string) => void;
  onChangeCurrency: (currency: string) => void;
  onSaveOpeningBalances?: (balances: FinanceOpeningBalances) => void;
}

const CURRENCY_OPTIONS = ['$', '₹', '€', '£'];

function formatCompactAmount(value: number, currencySymbol: string): string {
  if (value >= 1_000_000) return `${currencySymbol}${(value / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  if (value >= 1_000) return `${currencySymbol}${(value / 1_000).toFixed(1).replace(/\.0$/, '')}k`;
  return `${currencySymbol}${Math.round(value)}`;
}

export const FinanceView: React.FC<FinanceViewProps> = ({
  transactions,
  currency,
  openingBalances,
  autoOpenNewTransaction,
  onConsumeAutoOpenNewTransaction,
  onSaveTransaction,
  onDeleteTransaction,
  onChangeCurrency,
  onSaveOpeningBalances,
}) => {
  const currentMonthKey = getMonthKey();
  const todayKey = getTodayKey();

  // Default is 'all' so changing calendar date/month NEVER resets the page to 0!
  const [dateFilterMode, setDateFilterMode] = useState<DateFilterMode>('all');
  const [selectedMonth, setSelectedMonth] = useState<string>(currentMonthKey);
  const [fromDate, setFromDate] = useState<string>('');
  const [toDate, setToDate] = useState<string>('');

  const [typeFilter, setTypeFilter] = useState<'all' | TransactionType>('all');
  const [accountFilter, setAccountFilter] = useState<'all' | PaymentMode>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Transaction modal state
  const [txModalOpen, setTxModalOpen] = useState(false);
  const [editingTxId, setEditingTxId] = useState<string | null>(null);
  const [txType, setTxType] = useState<TransactionType>('expense');
  const [txPaymentMode, setTxPaymentMode] = useState<PaymentMode>('online');
  const [txTitle, setTxTitle] = useState('');
  const [txAmount, setTxAmount] = useState('');
  const [txCategory, setTxCategory] = useState('Food');
  const [txDate, setTxDate] = useState(todayKey);
  const [txNotes, setTxNotes] = useState('');
  const [txError, setTxError] = useState<string | null>(null);

  // Opening balances modal state
  const [balancesModalOpen, setBalancesModalOpen] = useState(false);
  const [openingOnlineInput, setOpeningOnlineInput] = useState('');
  const [openingCashInput, setOpeningCashInput] = useState('');
  const [balancesError, setBalancesError] = useState<string | null>(null);

  // Delete confirmation state
  const [confirmDeleteTx, setConfirmDeleteTx] = useState<FinanceTransaction | null>(null);

  const normalizedOpening = useMemo(
    () => normalizeOpeningBalances(openingBalances),
    [openingBalances]
  );

  // Live cumulative wallet balances across ALL dates (never drops to 0 when date changes)
  const walletBalances = useMemo(
    () => calculateWalletBalances(transactions, normalizedOpening),
    [transactions, normalizedOpening]
  );

  // Period-scoped transactions based on active date filter ('all' by default!)
  const periodTransactions = useMemo(() => {
    if (dateFilterMode === 'month') {
      return getMonthlyTransactions(transactions, selectedMonth);
    }
    if (dateFilterMode === 'custom') {
      return filterTransactionsByDateRange(transactions, fromDate, toDate);
    }
    return filterTransactionsByDateRange(transactions, '', '');
  }, [transactions, dateFilterMode, selectedMonth, fromDate, toDate]);

  const periodSummary = useMemo(
    () => calculateSummaryFromList(periodTransactions),
    [periodTransactions]
  );

  const periodLabel = useMemo(() => {
    if (dateFilterMode === 'month') return formatMonthLabel(selectedMonth);
    if (dateFilterMode === 'custom') {
      if (fromDate && toDate) return `${fromDate} → ${toDate}`;
      if (fromDate) return `From ${fromDate}`;
      if (toDate) return `Until ${toDate}`;
      return 'Custom Date Range';
    }
    return 'All Time';
  }, [dateFilterMode, selectedMonth, fromDate, toDate]);

  const availableCategories = useMemo(() => {
    const set = new Set<string>();
    periodTransactions.forEach((tx) => {
      if (tx.category) set.add(tx.category);
    });
    return Array.from(set).sort();
  }, [periodTransactions]);

  const filteredTransactions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return periodTransactions.filter((tx) => {
      if (typeFilter !== 'all' && tx.type !== typeFilter) return false;
      if (accountFilter !== 'all' && getTransactionPaymentMode(tx) !== accountFilter) return false;
      if (categoryFilter !== 'all' && tx.category !== categoryFilter) return false;
      if (!q) return true;
      const modeText = getTransactionPaymentMode(tx) === 'cash' ? 'cash' : 'online bank upi';
      return (
        getTransactionTitle(tx).toLowerCase().includes(q) ||
        tx.category.toLowerCase().includes(q) ||
        modeText.includes(q) ||
        getTransactionNotes(tx).toLowerCase().includes(q)
      );
    });
  }, [periodTransactions, typeFilter, accountFilter, categoryFilter, searchQuery]);

  const spendingSlices = useMemo(
    () => calculateSpendingByCategoryForList(periodTransactions),
    [periodTransactions]
  );

  const chartAnchorMonth = dateFilterMode === 'month' ? selectedMonth : currentMonthKey;
  const comparisonSeries = useMemo(
    () => calculateIncomeVsExpenseSeries(transactions, chartAnchorMonth, 6),
    [transactions, chartAnchorMonth]
  );
  const hasComparisonData = useMemo(
    () => comparisonSeries.some((pt) => pt.income > 0 || pt.expense > 0),
    [comparisonSeries]
  );

  const maxComparisonValue = useMemo(() => {
    const maxVal = comparisonSeries.reduce(
      (acc, pt) => Math.max(acc, pt.income, pt.expense),
      0
    );
    return maxVal > 0 ? maxVal : 100;
  }, [comparisonSeries]);

  const quickAmountChips = useMemo(
    () => (currency === '₹' ? [100, 500, 1000, 5000] : [10, 50, 100, 500]),
    [currency]
  );

  const openNewTransactionModal = (
    presetType: TransactionType = 'expense',
    presetMode: PaymentMode = 'online'
  ) => {
    setEditingTxId(null);
    setTxType(presetType);
    setTxPaymentMode(presetMode);
    setTxTitle('');
    setTxAmount('');
    setTxCategory(presetType === 'income' ? INCOME_CATEGORIES[0] : EXPENSE_CATEGORIES[0]);
    setTxDate(
      dateFilterMode === 'month' && selectedMonth !== currentMonthKey
        ? `${selectedMonth}-01`
        : todayKey
    );
    setTxNotes('');
    setTxError(null);
    setTxModalOpen(true);
  };

  const openEditTransactionModal = (tx: FinanceTransaction) => {
    setEditingTxId(tx.id);
    setTxType(tx.type);
    setTxPaymentMode(getTransactionPaymentMode(tx));
    setTxTitle(getTransactionTitle(tx));
    setTxAmount(String(tx.amount));
    setTxCategory(tx.category);
    setTxDate(tx.date);
    setTxNotes(getTransactionNotes(tx));
    setTxError(null);
    setTxModalOpen(true);
  };

  const openBalancesModal = () => {
    setOpeningOnlineInput(String(normalizedOpening.online));
    setOpeningCashInput(String(normalizedOpening.cash));
    setBalancesError(null);
    setBalancesModalOpen(true);
  };

  useEffect(() => {
    if (autoOpenNewTransaction) {
      openNewTransactionModal('expense', 'online');
      onConsumeAutoOpenNewTransaction();
    }
  }, [autoOpenNewTransaction]);

  const handleTransactionSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setTxError(null);
    const title = txTitle.trim();
    const amount = Number(txAmount);
    if (!title) {
      setTxError('Transaction title is required.');
      return;
    }
    if (!Number.isFinite(amount) || amount <= 0) {
      setTxError('Enter a valid amount greater than 0.');
      return;
    }
    if (!txDate) {
      setTxError('Date is required.');
      return;
    }

    onSaveTransaction({
      id: editingTxId ?? undefined,
      title,
      amount,
      type: txType,
      paymentMode: txPaymentMode,
      category: txCategory.trim() || 'Other',
      date: txDate,
      notes: txNotes.trim(),
    });
    setTxModalOpen(false);
  };

  const handleBalancesSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setBalancesError(null);
    const online = Number(openingOnlineInput === '' ? 0 : openingOnlineInput);
    const cash = Number(openingCashInput === '' ? 0 : openingCashInput);
    if (!Number.isFinite(online) || !Number.isFinite(cash)) {
      setBalancesError('Enter valid numeric opening balances.');
      return;
    }
    onSaveOpeningBalances?.({ online, cash });
    setBalancesModalOpen(false);
  };

  const baseCategoryChoices = txType === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;
  const categoryChoices =
    txCategory && !baseCategoryChoices.includes(txCategory)
      ? [txCategory, ...baseCategoryChoices]
      : baseCategoryChoices;

  // Donut SVG geometry
  const donutRadius = 46;
  const donutCircumference = 2 * Math.PI * donutRadius;
  let cumulativeDashOffset = 0;

  const clampedSavingsRate = Math.max(0, Math.min(100, periodSummary.savingsRate));

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
              Finance Tracker
            </h1>
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-medium accent-soft-bg accent-text">
              {periodLabel}
            </span>
          </div>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Track Bank / Online &amp; Cash balances plus all transactions — totals stay live across dates.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={currency}
            onChange={(e) => onChangeCurrency(e.target.value)}
            aria-label="Currency symbol"
            className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200 accent-ring"
          >
            {CURRENCY_OPTIONS.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => downloadTransactionsCsv(filteredTransactions, `myspace-finance-${dateFilterMode === 'month' ? selectedMonth : 'all'}`)}
            disabled={filteredTransactions.length === 0}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-45 transition-colors"
          >
            <Download className="w-4 h-4" />
            <span>Export CSV</span>
          </button>

          <button
            type="button"
            onClick={() => openNewTransactionModal('expense', 'online')}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl accent-bg text-white text-xs sm:text-sm font-medium shadow-xs transition-colors"
          >
            <Plus className="w-4 h-4" />
            <span>Add Transaction</span>
          </button>
        </div>
      </div>

      {/* LIVE WALLET BALANCES (Always cumulative — NEVER drops to 0 when date changes!) */}
      <section
        className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 shadow-xs space-y-3"
        aria-label="Live wallet balances"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Wallet className="w-4 h-4 accent-text" />
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Available Balance (Always Live)
            </h2>
            <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase tracking-wide bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300">
              All Dates
            </span>
          </div>

          {onSaveOpeningBalances && (
            <button
              type="button"
              onClick={openBalancesModal}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors"
            >
              <Edit3 className="w-3.5 h-3.5" />
              <span>Set Opening Balance</span>
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
          {/* Total Available */}
          <div className="rounded-xl border border-indigo-200/70 dark:border-indigo-500/25 bg-gradient-to-br from-indigo-50/70 via-white to-white dark:from-indigo-500/[0.1] dark:via-slate-900 dark:to-slate-900 p-4 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-xs font-medium text-slate-600 dark:text-slate-300">
                Total Available (Bank + Cash)
              </div>
              <div
                className={`text-2xl font-bold tracking-tight tabular-nums mt-1 truncate ${
                  walletBalances.totalBalance >= 0
                    ? 'text-slate-900 dark:text-slate-50'
                    : 'text-rose-600 dark:text-rose-400'
                }`}
              >
                {formatCurrency(walletBalances.totalBalance, currency)}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                {transactions.length} total {transactions.length === 1 ? 'transaction' : 'transactions'}
              </div>
            </div>
            <span className="w-10 h-10 rounded-xl accent-soft-bg accent-text flex items-center justify-center shrink-0">
              <Wallet className="w-5 h-5" />
            </span>
          </div>

          {/* Bank / Online Balance */}
          <div className="rounded-xl border border-sky-200/70 dark:border-sky-500/25 bg-gradient-to-br from-sky-50/70 via-white to-white dark:from-sky-500/[0.08] dark:via-slate-900 dark:to-slate-900 p-4 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-xs font-medium text-slate-600 dark:text-slate-300">
                Online / Bank Account
              </div>
              <div
                className={`text-2xl font-bold tracking-tight tabular-nums mt-1 truncate ${
                  walletBalances.onlineBalance >= 0
                    ? 'text-sky-700 dark:text-sky-300'
                    : 'text-rose-600 dark:text-rose-400'
                }`}
              >
                {formatCurrency(walletBalances.onlineBalance, currency)}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                Opening: {formatCurrency(walletBalances.openingOnline, currency)}
              </div>
            </div>
            <span className="w-10 h-10 rounded-xl bg-sky-100/90 dark:bg-sky-500/20 text-sky-600 dark:text-sky-400 flex items-center justify-center shrink-0">
              <Landmark className="w-5 h-5" />
            </span>
          </div>

          {/* Cash Balance */}
          <div className="rounded-xl border border-emerald-200/70 dark:border-emerald-500/25 bg-gradient-to-br from-emerald-50/70 via-white to-white dark:from-emerald-500/[0.08] dark:via-slate-900 dark:to-slate-900 p-4 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-xs font-medium text-slate-600 dark:text-slate-300">
                Cash in Hand
              </div>
              <div
                className={`text-2xl font-bold tracking-tight tabular-nums mt-1 truncate ${
                  walletBalances.cashBalance >= 0
                    ? 'text-emerald-700 dark:text-emerald-300'
                    : 'text-rose-600 dark:text-rose-400'
                }`}
              >
                {formatCurrency(walletBalances.cashBalance, currency)}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                Opening: {formatCurrency(walletBalances.openingCash, currency)}
              </div>
            </div>
            <span className="w-10 h-10 rounded-xl bg-emerald-100/90 dark:bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
              <Banknote className="w-5 h-5" />
            </span>
          </div>
        </div>
      </section>

      {/* Date Filter & Quick-Entry Toolbar */}
      <div className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-3 flex flex-col lg:flex-row lg:items-center justify-between gap-3 shadow-xs">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400 mr-0.5">
            <Calendar className="w-3.5 h-3.5" />
            <span>Filter:</span>
          </span>

          <div className="inline-flex items-center gap-0.5 p-0.5 rounded-xl bg-slate-100 dark:bg-slate-800">
            {(
              [
                { id: 'all', label: 'All Time' },
                { id: 'month', label: 'By Month' },
                { id: 'custom', label: 'Date Range' },
              ] as { id: DateFilterMode; label: string }[]
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setDateFilterMode(opt.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                  dateFilterMode === opt.id
                    ? 'accent-bg text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {dateFilterMode === 'month' && (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setSelectedMonth(shiftMonthKey(selectedMonth, -1))}
                aria-label="Previous month"
                className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <span className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-100 min-w-[122px] text-center">
                {formatMonthLabel(selectedMonth)}
              </span>
              <button
                type="button"
                onClick={() => setSelectedMonth(shiftMonthKey(selectedMonth, 1))}
                aria-label="Next month"
                className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
              {selectedMonth !== currentMonthKey && (
                <button
                  type="button"
                  onClick={() => setSelectedMonth(currentMonthKey)}
                  className="px-2 py-1 rounded-lg accent-soft-bg accent-text text-[11px] font-medium"
                >
                  This Month
                </button>
              )}
            </div>
          )}

          {dateFilterMode === 'custom' && (
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="date"
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
                aria-label="From date"
                className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-800 dark:text-slate-100 accent-ring"
              />
              <span className="text-xs text-slate-400">to</span>
              <input
                type="date"
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
                aria-label="To date"
                className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-800 dark:text-slate-100 accent-ring"
              />
              {(fromDate || toDate) && (
                <button
                  type="button"
                  onClick={() => {
                    setFromDate('');
                    setToDate('');
                  }}
                  aria-label="Clear dates"
                  className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => openNewTransactionModal('income', 'online')}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-500/15 dark:hover:bg-emerald-500/25 text-emerald-700 dark:text-emerald-300 text-xs font-medium transition-colors"
          >
            <ArrowUpRight className="w-3.5 h-3.5" />
            <span>Quick Income</span>
          </button>
          <button
            type="button"
            onClick={() => openNewTransactionModal('expense', 'online')}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 dark:bg-rose-500/15 dark:hover:bg-rose-500/25 text-rose-700 dark:text-rose-300 text-xs font-medium transition-colors"
          >
            <ArrowDownRight className="w-3.5 h-3.5" />
            <span>Quick Expense</span>
          </button>
        </div>
      </div>

      {/* 4 Balanced Period KPI Cards */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl border border-emerald-200/70 dark:border-emerald-500/20 bg-gradient-to-br from-emerald-50/50 via-white to-white dark:from-emerald-500/[0.06] dark:via-slate-900 dark:to-slate-900 p-4 flex flex-col justify-between gap-2 shadow-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
              Total Income
            </span>
            <span className="w-8 h-8 rounded-xl bg-emerald-100/90 dark:bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
              <ArrowUpRight className="w-4 h-4" />
            </span>
          </div>
          <div className="text-2xl font-bold tracking-tight tabular-nums text-emerald-600 dark:text-emerald-400 truncate">
            {formatCurrency(periodSummary.totalIncome, currency)}
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
            Bank {formatCurrency(periodSummary.onlineIncome, currency)} • Cash{' '}
            {formatCurrency(periodSummary.cashIncome, currency)}
          </div>
        </div>

        <div className="rounded-2xl border border-rose-200/70 dark:border-rose-500/20 bg-gradient-to-br from-rose-50/50 via-white to-white dark:from-rose-500/[0.06] dark:via-slate-900 dark:to-slate-900 p-4 flex flex-col justify-between gap-2 shadow-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
              Total Expenses
            </span>
            <span className="w-8 h-8 rounded-xl bg-rose-100/90 dark:bg-rose-500/20 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
              <ArrowDownRight className="w-4 h-4" />
            </span>
          </div>
          <div className="text-2xl font-bold tracking-tight tabular-nums text-rose-600 dark:text-rose-400 truncate">
            {formatCurrency(periodSummary.totalExpenses, currency)}
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
            Bank {formatCurrency(periodSummary.onlineExpenses, currency)} • Cash{' '}
            {formatCurrency(periodSummary.cashExpenses, currency)}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-gradient-to-br from-indigo-50/40 via-white to-white dark:from-indigo-500/[0.06] dark:via-slate-900 dark:to-slate-900 p-4 flex flex-col justify-between gap-2 shadow-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
              Net Flow ({periodLabel})
            </span>
            <span className="w-8 h-8 rounded-xl accent-soft-bg accent-text flex items-center justify-center shrink-0">
              <Wallet className="w-4 h-4" />
            </span>
          </div>
          <div
            className={`text-2xl font-bold tracking-tight tabular-nums truncate ${
              periodSummary.balance >= 0
                ? 'text-slate-900 dark:text-slate-100'
                : 'text-rose-600 dark:text-rose-400'
            }`}
          >
            {formatCurrency(periodSummary.balance, currency)}
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400">
            {periodTransactions.length === 0
              ? 'Income − Expenses'
              : periodSummary.balance >= 0
                ? 'Positive cashflow'
                : 'Expenses exceed income'}
          </div>
        </div>

        <div className="rounded-2xl border border-amber-200/70 dark:border-amber-500/20 bg-gradient-to-br from-amber-50/50 via-white to-white dark:from-amber-500/[0.06] dark:via-slate-900 dark:to-slate-900 p-4 flex flex-col justify-between gap-2 shadow-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-600 dark:text-slate-300">Savings</span>
            <span className="w-8 h-8 rounded-xl bg-amber-100/90 dark:bg-amber-500/20 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
              <PiggyBank className="w-4 h-4" />
            </span>
          </div>
          <div className="text-2xl font-bold tracking-tight tabular-nums text-slate-900 dark:text-slate-100 truncate">
            {formatCurrency(periodSummary.savings, currency)}
          </div>
          <div className="space-y-1">
            <div className="text-[11px] text-slate-500 dark:text-slate-400">
              {periodSummary.savingsRate}% savings rate
            </div>
            <div className="w-full h-1 rounded-full bg-amber-100 dark:bg-slate-800 overflow-hidden">
              <div
                className="h-full rounded-full bg-amber-500 transition-all"
                style={{ width: `${clampedSavingsRate}%` }}
              />
            </div>
          </div>
        </div>
      </section>

      {/* Charts Row: Income vs Expenses + Spending Categories */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <section className="lg:col-span-7 rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs flex flex-col gap-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="w-7 h-7 rounded-lg accent-soft-bg accent-text flex items-center justify-center shrink-0">
                <TrendingUp className="w-3.5 h-3.5" />
              </span>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Income vs Expenses (6 Months)
              </h2>
            </div>
            <div className="flex items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-xs bg-emerald-500" /> Income
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-xs bg-rose-500" /> Expenses
              </span>
            </div>
          </div>

          <div className="relative w-full overflow-x-auto flex-1 flex items-center">
            <svg
              viewBox="0 0 440 176"
              className="w-full h-48 min-w-[320px]"
              role="img"
              aria-label="Income versus expenses bar chart"
            >
              <defs>
                <linearGradient id="finIncGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#34d399" />
                  <stop offset="100%" stopColor="#059669" />
                </linearGradient>
                <linearGradient id="finExpGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#fb7185" />
                  <stop offset="100%" stopColor="#e11d48" />
                </linearGradient>
              </defs>

              {hasComparisonData && (
                <>
                  <text x="42" y="24" textAnchor="end" fontSize="9.5" className="fill-current text-slate-400">
                    {formatCompactAmount(maxComparisonValue, currency)}
                  </text>
                  <text x="42" y="82" textAnchor="end" fontSize="9.5" className="fill-current text-slate-400">
                    {formatCompactAmount(maxComparisonValue / 2, currency)}
                  </text>
                  <text x="42" y="140" textAnchor="end" fontSize="9.5" className="fill-current text-slate-400">
                    {currency}0
                  </text>
                </>
              )}

              <line x1={hasComparisonData ? 48 : 20} y1="20" x2="424" y2="20" stroke="currentColor" className="text-slate-100 dark:text-slate-800" strokeDasharray="3 3" />
              <line x1={hasComparisonData ? 48 : 20} y1="78" x2="424" y2="78" stroke="currentColor" className="text-slate-100 dark:text-slate-800" strokeDasharray="3 3" />
              <line x1={hasComparisonData ? 48 : 20} y1="136" x2="424" y2="136" stroke="currentColor" className="text-slate-200 dark:text-slate-700" />

              {comparisonSeries.map((pt, idx) => {
                const startX = hasComparisonData ? 48 : 20;
                const plotWidth = 424 - startX;
                const groupWidth = plotWidth / comparisonSeries.length;
                const centerX = startX + idx * groupWidth + groupWidth / 2;
                const barWidth = 15;
                const maxBarHeight = 112;
                const incHeight = Math.max(pt.income > 0 ? 4 : 0, (pt.income / maxComparisonValue) * maxBarHeight);
                const expHeight = Math.max(pt.expense > 0 ? 4 : 0, (pt.expense / maxComparisonValue) * maxBarHeight);
                const isSelected = pt.monthKey === chartAnchorMonth;

                return (
                  <g key={pt.monthKey}>
                    {isSelected && (
                      <rect
                        x={centerX - 24}
                        y={144}
                        width={48}
                        height={20}
                        rx="6"
                        className="fill-slate-100 dark:fill-slate-800"
                      />
                    )}
                    <rect
                      x={centerX - barWidth - 2}
                      y={136 - incHeight}
                      width={barWidth}
                      height={incHeight}
                      rx="4"
                      fill="url(#finIncGrad)"
                      className="transition-all hover:opacity-85"
                    >
                      <title>{`${pt.label} Income: ${formatCurrency(pt.income, currency)}`}</title>
                    </rect>
                    <rect
                      x={centerX + 2}
                      y={136 - expHeight}
                      width={barWidth}
                      height={expHeight}
                      rx="4"
                      fill="url(#finExpGrad)"
                      className="transition-all hover:opacity-85"
                    >
                      <title>{`${pt.label} Expenses: ${formatCurrency(pt.expense, currency)}`}</title>
                    </rect>
                    <text
                      x={centerX}
                      y="158"
                      textAnchor="middle"
                      fontSize="11"
                      className={`fill-current ${
                        isSelected
                          ? 'text-slate-900 dark:text-slate-100 font-semibold'
                          : 'text-slate-400'
                      }`}
                    >
                      {pt.label}
                    </text>
                  </g>
                );
              })}
            </svg>

            {!hasComparisonData && (
              <div className="absolute inset-x-0 top-6 flex flex-col items-center justify-center text-center pointer-events-none px-4">
                <div className="rounded-xl bg-white/90 dark:bg-slate-900/90 border border-slate-200/80 dark:border-slate-800 px-4 py-2.5 shadow-xs backdrop-blur-[2px]">
                  <p className="text-xs font-medium text-slate-700 dark:text-slate-200">
                    No cashflow history yet
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    Add income or expenses to compare monthly bars.
                  </p>
                </div>
              </div>
            )}
          </div>
        </section>

        {/* Spending Categories Chart */}
        <section className="lg:col-span-5 rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs flex flex-col gap-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="w-7 h-7 rounded-lg bg-rose-50 dark:bg-rose-500/15 text-rose-500 flex items-center justify-center shrink-0">
                <PieChart className="w-3.5 h-3.5" />
              </span>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Spending Categories
              </h2>
            </div>
            <span className="text-[11px] text-slate-400">{periodLabel}</span>
          </div>

          {spendingSlices.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 dark:border-slate-800 py-6 px-4 text-center gap-3">
              <div className="relative w-20 h-20 flex items-center justify-center">
                <svg viewBox="0 0 80 80" className="w-20 h-20 -rotate-90">
                  <circle
                    cx="40"
                    cy="40"
                    r="30"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="9"
                    className="text-slate-100 dark:text-slate-800"
                    strokeDasharray="6 4"
                  />
                </svg>
                <PieChart className="w-5 h-5 text-slate-400 absolute" />
              </div>
              <div>
                <p className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  No expenses in {periodLabel}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  Your category breakdown chart will appear here.
                </p>
              </div>
              <button
                type="button"
                onClick={() => openNewTransactionModal('expense', 'online')}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 dark:bg-rose-500/15 dark:hover:bg-rose-500/25 text-rose-700 dark:text-rose-300 text-xs font-medium transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Expense</span>
              </button>
            </div>
          ) : (
            <div className="flex flex-col sm:flex-row lg:flex-col xl:flex-row items-center gap-5 my-auto">
              <div className="relative w-32 h-32 shrink-0">
                <svg
                  viewBox="0 0 120 120"
                  className="w-32 h-32 -rotate-90"
                  role="img"
                  aria-label="Spending categories donut chart"
                >
                  <circle
                    cx="60"
                    cy="60"
                    r={donutRadius}
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="14"
                    className="text-slate-100 dark:text-slate-800"
                  />
                  {spendingSlices.map((slice) => {
                    const segLength =
                      periodSummary.totalExpenses > 0
                        ? (slice.amount / periodSummary.totalExpenses) * donutCircumference
                        : 0;
                    const offset = -cumulativeDashOffset;
                    cumulativeDashOffset += segLength;
                    return (
                      <circle
                        key={slice.category}
                        cx="60"
                        cy="60"
                        r={donutRadius}
                        fill="none"
                        stroke={slice.color}
                        strokeWidth="14"
                        strokeDasharray={`${segLength} ${donutCircumference}`}
                        strokeDashoffset={offset}
                      >
                        <title>{`${slice.category}: ${formatCurrency(slice.amount, currency)} (${slice.percent}%)`}</title>
                      </circle>
                    );
                  })}
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-2">
                  <span className="text-[10px] text-slate-400 uppercase tracking-wider">Spent</span>
                  <span className="text-xs font-bold tabular-nums text-slate-900 dark:text-slate-100 truncate max-w-full">
                    {formatCurrency(periodSummary.totalExpenses, currency)}
                  </span>
                </div>
              </div>

              <div className="flex-1 w-full space-y-2.5 max-h-44 overflow-y-auto pr-1">
                {spendingSlices.map((slice) => (
                  <div key={slice.category} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="flex items-center gap-2 text-slate-700 dark:text-slate-200 font-medium truncate">
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: slice.color }}
                        />
                        <span className="truncate">{slice.category}</span>
                      </span>
                      <span className="text-slate-600 dark:text-slate-300 tabular-nums shrink-0 ml-2">
                        {formatCurrency(slice.amount, currency)}{' '}
                        <span className="text-slate-400">({slice.percent}%)</span>
                      </span>
                    </div>
                    <div className="w-full h-1 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all"
                        style={{ width: `${slice.percent}%`, backgroundColor: slice.color }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Transaction History (Default: ALL transactions across all dates!) */}
      <section className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs space-y-4">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="w-7 h-7 rounded-lg accent-soft-bg accent-text flex items-center justify-center shrink-0">
              <Wallet className="w-3.5 h-3.5" />
            </span>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Transaction History ({filteredTransactions.length})
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 sm:flex-initial sm:w-52">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search transactions..."
                className="w-full pl-9 pr-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/50 text-xs sm:text-sm text-slate-900 dark:text-slate-100 accent-ring"
              />
            </div>

            <div className="inline-flex items-center gap-0.5 p-0.5 rounded-xl bg-slate-100 dark:bg-slate-800">
              {(['all', 'income', 'expense'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setTypeFilter(t)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-medium capitalize transition-colors ${
                    typeFilter === t
                      ? 'accent-bg text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-slate-100'
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>

            <div className="inline-flex items-center gap-0.5 p-0.5 rounded-xl bg-slate-100 dark:bg-slate-800">
              {(
                [
                  { id: 'all', label: 'All Accounts' },
                  { id: 'online', label: 'Online' },
                  { id: 'cash', label: 'Cash' },
                ] as { id: 'all' | PaymentMode; label: string }[]
              ).map((acc) => (
                <button
                  key={acc.id}
                  type="button"
                  onClick={() => setAccountFilter(acc.id)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-colors ${
                    accountFilter === acc.id
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-slate-100'
                  }`}
                >
                  {acc.label}
                </button>
              ))}
            </div>

            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              aria-label="Filter by category"
              className="px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/50 text-xs text-slate-700 dark:text-slate-200 accent-ring"
            >
              <option value="all">All Categories</option>
              {availableCategories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>
        </div>

        {filteredTransactions.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-800 py-8 px-4 text-center">
            <div className="w-11 h-11 rounded-2xl accent-soft-bg accent-text flex items-center justify-center mx-auto mb-3">
              <Wallet className="w-5 h-5" />
            </div>
            <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
              No transactions found for {periodLabel}.
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 mb-4">
              Record your Bank / Online and Cash transactions to keep your live balance accurate.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => openNewTransactionModal('income', 'online')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-medium transition-colors"
              >
                <ArrowUpRight className="w-3.5 h-3.5" />
                <span>Add Income</span>
              </button>
              <button
                type="button"
                onClick={() => openNewTransactionModal('expense', 'online')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl accent-bg text-white text-xs font-medium transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Expense</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
            {filteredTransactions.map((tx) => {
              const title = getTransactionTitle(tx);
              const notes = getTransactionNotes(tx);
              const isIncome = tx.type === 'income';
              const mode = getTransactionPaymentMode(tx);
              const isCash = mode === 'cash';

              return (
                <div
                  key={tx.id}
                  className="py-3 px-2 -mx-2 rounded-xl hover:bg-slate-50/70 dark:hover:bg-slate-800/30 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                        isIncome
                          ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                          : 'bg-rose-50 dark:bg-rose-500/15 text-rose-600 dark:text-rose-400'
                      }`}
                    >
                      {isIncome ? (
                        <ArrowUpRight className="w-4 h-4" />
                      ) : (
                        <ArrowDownRight className="w-4 h-4" />
                      )}
                    </span>
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {title}
                        </span>
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold ${
                            isCash
                              ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300'
                              : 'bg-sky-100 text-sky-700 dark:bg-sky-500/20 dark:text-sky-300'
                          }`}
                        >
                          {isCash ? <Banknote className="w-3 h-3" /> : <Landmark className="w-3 h-3" />}
                          {isCash ? 'Cash' : 'Online / Bank'}
                        </span>
                        <span className="px-2 py-0.5 rounded-md text-[11px] font-medium bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                          {tx.category}
                        </span>
                        <span className="text-[11px] text-slate-400">{tx.date}</span>
                      </div>
                      {notes && (
                        <p className="text-xs text-slate-500 dark:text-slate-400 truncate max-w-xl">
                          {notes}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0 pl-12 sm:pl-0">
                    <span
                      className={`text-sm font-bold tabular-nums ${
                        isIncome
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-rose-600 dark:text-rose-400'
                      }`}
                    >
                      {isIncome ? '+' : '-'}
                      {formatCurrency(tx.amount, currency)}
                    </span>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => openEditTransactionModal(tx)}
                        title="Edit transaction"
                        className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteTx(tx)}
                        title="Delete transaction"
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

      {/* Add / Edit Transaction Modal */}
      <Modal
        open={txModalOpen}
        onClose={() => setTxModalOpen(false)}
        title={editingTxId ? 'Edit Transaction' : 'Add Transaction'}
        description="Log a Bank / Online or Cash income or expense entry."
        maxWidthClass="max-w-lg"
      >
        <form onSubmit={handleTransactionSubmit} className="space-y-4">
          {/* Type Switcher */}
          <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-slate-100 dark:bg-slate-800">
            <button
              type="button"
              onClick={() => {
                setTxType('expense');
                setTxCategory(EXPENSE_CATEGORIES[0]);
              }}
              className={`inline-flex items-center justify-center gap-1.5 py-2.5 rounded-lg text-xs sm:text-sm font-semibold transition-all ${
                txType === 'expense'
                  ? 'bg-rose-500 text-white shadow-xs'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              <ArrowDownRight className="w-4 h-4" />
              <span>Expense</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setTxType('income');
                setTxCategory(INCOME_CATEGORIES[0]);
              }}
              className={`inline-flex items-center justify-center gap-1.5 py-2.5 rounded-lg text-xs sm:text-sm font-semibold transition-all ${
                txType === 'income'
                  ? 'bg-emerald-600 text-white shadow-xs'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              <ArrowUpRight className="w-4 h-4" />
              <span>Income</span>
            </button>
          </div>

          {/* Account / Payment Mode Switcher */}
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
              Account / Mode
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setTxPaymentMode('online')}
                className={`inline-flex items-center justify-center gap-2 py-2 px-3 rounded-xl border text-xs sm:text-sm font-medium transition-colors ${
                  txPaymentMode === 'online'
                    ? 'border-sky-500 bg-sky-50 text-sky-700 dark:bg-sky-500/20 dark:text-sky-300'
                    : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                <Landmark className="w-4 h-4" />
                <span>Online / Bank</span>
              </button>
              <button
                type="button"
                onClick={() => setTxPaymentMode('cash')}
                className={`inline-flex items-center justify-center gap-2 py-2 px-3 rounded-xl border text-xs sm:text-sm font-medium transition-colors ${
                  txPaymentMode === 'cash'
                    ? 'border-emerald-500 bg-emerald-50 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300'
                    : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                <Banknote className="w-4 h-4" />
                <span>Cash</span>
              </button>
            </div>
          </div>

          {/* Prominent Amount Input + Quick Amount Chips */}
          <div className="space-y-2">
            <label
              htmlFor="tx-amount"
              className="block text-xs font-medium text-slate-600 dark:text-slate-300"
            >
              Amount ({currency})
            </label>
            <div className="relative">
              <span className="absolute left-4 top-1/2 -translate-y-1/2 text-lg font-bold text-slate-400 pointer-events-none">
                {currency}
              </span>
              <input
                id="tx-amount"
                type="number"
                step="0.01"
                min="0.01"
                required
                value={txAmount}
                onChange={(e) => setTxAmount(e.target.value)}
                placeholder="0.00"
                className="w-full pl-10 pr-4 py-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/60 text-xl font-bold tabular-nums text-slate-900 dark:text-slate-100 accent-ring"
              />
            </div>
            <div className="flex flex-wrap gap-1.5">
              {quickAmountChips.map((chip) => (
                <button
                  key={chip}
                  type="button"
                  onClick={() => {
                    const current = Number(txAmount);
                    const next = Number.isFinite(current) && current > 0 ? current + chip : chip;
                    setTxAmount(String(next));
                  }}
                  className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 hover:bg-slate-100 dark:hover:bg-slate-700 text-[11px] font-medium tabular-nums text-slate-600 dark:text-slate-300 transition-colors"
                >
                  +{currency}
                  {chip.toLocaleString()}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label
              htmlFor="tx-title"
              className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1"
            >
              Title
            </label>
            <input
              id="tx-title"
              type="text"
              required
              value={txTitle}
              onChange={(e) => setTxTitle(e.target.value)}
              placeholder={txType === 'income' ? 'e.g., Monthly Salary' : 'e.g., Grocery Run'}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/60 text-sm accent-ring"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="tx-category"
                className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1"
              >
                Category
              </label>
              <select
                id="tx-category"
                value={txCategory}
                onChange={(e) => setTxCategory(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/60 text-sm accent-ring"
              >
                {categoryChoices.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="tx-date"
                className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1"
              >
                Date
              </label>
              <input
                id="tx-date"
                type="date"
                required
                value={txDate}
                onChange={(e) => setTxDate(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/60 text-sm accent-ring"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="tx-notes"
              className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1"
            >
              Notes (Optional)
            </label>
            <textarea
              id="tx-notes"
              rows={2}
              value={txNotes}
              onChange={(e) => setTxNotes(e.target.value)}
              placeholder="UPI ref, bank name, receipt details..."
              className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/60 text-sm accent-ring"
            />
          </div>

          {txError && (
            <div className="rounded-xl bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/30 px-3.5 py-2 text-xs text-rose-700 dark:text-rose-300">
              {txError}
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setTxModalOpen(false)}
              className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs sm:text-sm font-medium text-slate-600 dark:text-slate-300"
            >
              Cancel
            </button>
            <button
              type="submit"
              className={`px-5 py-2 rounded-xl text-white text-xs sm:text-sm font-semibold transition-colors ${
                txType === 'income' ? 'bg-emerald-600 hover:bg-emerald-700' : 'accent-bg'
              }`}
            >
              {editingTxId ? 'Save Changes' : txType === 'income' ? 'Add Income' : 'Add Expense'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Set Opening Balances Modal (Bank/Online + Cash) */}
      <Modal
        open={balancesModalOpen}
        onClose={() => setBalancesModalOpen(false)}
        title="Set Opening Balances"
        description="Enter your starting Bank / Online and Cash money. Live balances automatically add Income and subtract Expenses."
        maxWidthClass="max-w-sm"
      >
        <form onSubmit={handleBalancesSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="opening-online"
              className="flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 mb-1"
            >
              <Landmark className="w-3.5 h-3.5 text-sky-500" />
              <span>Opening Online / Bank Balance ({currency})</span>
            </label>
            <input
              id="opening-online"
              type="number"
              step="0.01"
              value={openingOnlineInput}
              onChange={(e) => setOpeningOnlineInput(e.target.value)}
              placeholder="0"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/60 text-sm font-semibold tabular-nums accent-ring"
            />
          </div>

          <div>
            <label
              htmlFor="opening-cash"
              className="flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 mb-1"
            >
              <Banknote className="w-3.5 h-3.5 text-emerald-500" />
              <span>Opening Cash in Hand ({currency})</span>
            </label>
            <input
              id="opening-cash"
              type="number"
              step="0.01"
              value={openingCashInput}
              onChange={(e) => setOpeningCashInput(e.target.value)}
              placeholder="0"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/60 text-sm font-semibold tabular-nums accent-ring"
            />
          </div>

          {balancesError && (
            <div className="rounded-xl bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/30 px-3.5 py-2 text-xs text-rose-700 dark:text-rose-300">
              {balancesError}
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setBalancesModalOpen(false)}
              className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-600 dark:text-slate-300"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-xl accent-bg text-white text-sm font-medium"
            >
              Save Balances
            </button>
          </div>
        </form>
      </Modal>

      {/* Delete Transaction Confirmation */}
      <Modal
        open={confirmDeleteTx !== null}
        onClose={() => setConfirmDeleteTx(null)}
        title="Delete Transaction?"
        maxWidthClass="max-w-sm"
      >
        <p className="text-sm text-slate-600 dark:text-slate-300 mb-5">
          Remove{' '}
          <span className="font-semibold text-slate-900 dark:text-slate-100">
            {confirmDeleteTx ? getTransactionTitle(confirmDeleteTx) : ''}
          </span>{' '}
          from your ledger?
        </p>
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={() => setConfirmDeleteTx(null)}
            className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-600 dark:text-slate-300"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => {
              if (confirmDeleteTx) onDeleteTransaction(confirmDeleteTx.id);
              setConfirmDeleteTx(null);
            }}
            className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-medium"
          >
            Delete
          </button>
        </div>
      </Modal>

    </div>
  );
};
