import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDownRight,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Download,
  Edit3,
  PiggyBank,
  Plus,
  Search,
  Target,
  Trash2,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import type {
  FinanceBudget,
  FinanceTransaction,
  TransactionType,
} from '../types/workspace';
import {
  EXPENSE_CATEGORIES,
  INCOME_CATEGORIES,
  calculateIncomeVsExpenseSeries,
  calculateMonthlySummary,
  calculateSpendingByCategory,
  downloadTransactionsCsv,
  evaluateCategoryBudgets,
  formatCurrency,
  formatMonthLabel,
  getMonthKey,
  getMonthlyTransactions,
  getTransactionNotes,
  getTransactionTitle,
  shiftMonthKey,
} from '../lib/finance';
import { getTodayKey } from '../lib/storage';
import { Modal } from './Modal';

export type TransactionInput = {
  id?: string;
  title: string;
  amount: number;
  type: TransactionType;
  category: string;
  date: string;
  notes: string;
};

export type BudgetInput = {
  id?: string;
  category: string;
  monthlyLimit: number;
  month: string;
};

interface FinanceViewProps {
  transactions: FinanceTransaction[];
  budgets: FinanceBudget[];
  currency: string;
  autoOpenNewTransaction: boolean;
  onConsumeAutoOpenNewTransaction: () => void;
  onSaveTransaction: (tx: TransactionInput) => void;
  onDeleteTransaction: (txId: string) => void;
  onSaveBudget: (budget: BudgetInput) => void;
  onDeleteBudget: (budgetId: string) => void;
  onChangeCurrency: (currency: string) => void;
}

const CURRENCY_OPTIONS = ['$', '₹', '€', '£'];

export const FinanceView: React.FC<FinanceViewProps> = ({
  transactions,
  budgets,
  currency,
  autoOpenNewTransaction,
  onConsumeAutoOpenNewTransaction,
  onSaveTransaction,
  onDeleteTransaction,
  onSaveBudget,
  onDeleteBudget,
  onChangeCurrency,
}) => {
  const currentMonthKey = getMonthKey();
  const todayKey = getTodayKey();

  const [selectedMonth, setSelectedMonth] = useState<string>(currentMonthKey);
  const [typeFilter, setTypeFilter] = useState<'all' | TransactionType>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Transaction modal state
  const [txModalOpen, setTxModalOpen] = useState(false);
  const [editingTxId, setEditingTxId] = useState<string | null>(null);
  const [txType, setTxType] = useState<TransactionType>('expense');
  const [txTitle, setTxTitle] = useState('');
  const [txAmount, setTxAmount] = useState('');
  const [txCategory, setTxCategory] = useState('Food');
  const [txDate, setTxDate] = useState(todayKey);
  const [txNotes, setTxNotes] = useState('');
  const [txError, setTxError] = useState<string | null>(null);

  // Budget modal state
  const [budgetModalOpen, setBudgetModalOpen] = useState(false);
  const [editingBudgetId, setEditingBudgetId] = useState<string | null>(null);
  const [budgetCategory, setBudgetCategory] = useState('Food');
  const [budgetLimit, setBudgetLimit] = useState('');
  const [budgetMonthScope, setBudgetMonthScope] = useState<'month' | 'default'>('month');
  const [budgetError, setBudgetError] = useState<string | null>(null);

  // Delete confirmation states
  const [confirmDeleteTx, setConfirmDeleteTx] = useState<FinanceTransaction | null>(null);
  const [confirmDeleteBudget, setConfirmDeleteBudget] = useState<FinanceBudget | null>(null);

  const openNewTransactionModal = (presetType: TransactionType = 'expense') => {
    setEditingTxId(null);
    setTxType(presetType);
    setTxTitle('');
    setTxAmount('');
    setTxCategory(presetType === 'income' ? INCOME_CATEGORIES[0] : EXPENSE_CATEGORIES[0]);
    setTxDate(selectedMonth === currentMonthKey ? todayKey : `${selectedMonth}-01`);
    setTxNotes('');
    setTxError(null);
    setTxModalOpen(true);
  };

  const openEditTransactionModal = (tx: FinanceTransaction) => {
    setEditingTxId(tx.id);
    setTxType(tx.type);
    setTxTitle(getTransactionTitle(tx));
    setTxAmount(String(tx.amount));
    setTxCategory(tx.category);
    setTxDate(tx.date);
    setTxNotes(getTransactionNotes(tx));
    setTxError(null);
    setTxModalOpen(true);
  };

  useEffect(() => {
    if (autoOpenNewTransaction) {
      openNewTransactionModal('expense');
      onConsumeAutoOpenNewTransaction();
    }
  }, [autoOpenNewTransaction]);

  const openNewBudgetModal = () => {
    setEditingBudgetId(null);
    setBudgetCategory(EXPENSE_CATEGORIES[0]);
    setBudgetLimit('');
    setBudgetMonthScope('month');
    setBudgetError(null);
    setBudgetModalOpen(true);
  };

  const openEditBudgetModal = (budget: FinanceBudget) => {
    setEditingBudgetId(budget.id);
    setBudgetCategory(budget.category);
    setBudgetLimit(String(budget.monthlyLimit));
    setBudgetMonthScope(budget.month === 'default' ? 'default' : 'month');
    setBudgetError(null);
    setBudgetModalOpen(true);
  };

  const summary = useMemo(
    () => calculateMonthlySummary(transactions, selectedMonth),
    [transactions, selectedMonth]
  );

  const monthlyTransactions = useMemo(
    () => getMonthlyTransactions(transactions, selectedMonth),
    [transactions, selectedMonth]
  );

  const availableCategories = useMemo(() => {
    const set = new Set<string>();
    monthlyTransactions.forEach((tx) => {
      if (tx.category) set.add(tx.category);
    });
    return Array.from(set).sort();
  }, [monthlyTransactions]);

  const filteredTransactions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return monthlyTransactions.filter((tx) => {
      if (typeFilter !== 'all' && tx.type !== typeFilter) return false;
      if (categoryFilter !== 'all' && tx.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        getTransactionTitle(tx).toLowerCase().includes(q) ||
        tx.category.toLowerCase().includes(q) ||
        getTransactionNotes(tx).toLowerCase().includes(q)
      );
    });
  }, [monthlyTransactions, typeFilter, categoryFilter, searchQuery]);

  const spendingSlices = useMemo(
    () => calculateSpendingByCategory(transactions, selectedMonth),
    [transactions, selectedMonth]
  );

  const comparisonSeries = useMemo(
    () => calculateIncomeVsExpenseSeries(transactions, selectedMonth, 6),
    [transactions, selectedMonth]
  );

  const budgetEvaluations = useMemo(
    () => evaluateCategoryBudgets(budgets, transactions, selectedMonth),
    [budgets, transactions, selectedMonth]
  );

  const maxComparisonValue = useMemo(() => {
    const maxVal = comparisonSeries.reduce(
      (acc, pt) => Math.max(acc, pt.income, pt.expense),
      0
    );
    return maxVal > 0 ? maxVal : 100;
  }, [comparisonSeries]);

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
      category: txCategory.trim() || 'Other',
      date: txDate,
      notes: txNotes.trim(),
    });
    setSelectedMonth(txDate.slice(0, 7));
    setTxModalOpen(false);
  };

  const handleBudgetSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setBudgetError(null);
    const limit = Number(budgetLimit);
    const cat = budgetCategory.trim();
    if (!cat) {
      setBudgetError('Category is required.');
      return;
    }
    if (!Number.isFinite(limit) || limit <= 0) {
      setBudgetError('Monthly limit must be greater than 0.');
      return;
    }

    onSaveBudget({
      id: editingBudgetId ?? undefined,
      category: cat,
      monthlyLimit: limit,
      month: budgetMonthScope === 'default' ? 'default' : selectedMonth,
    });
    setBudgetModalOpen(false);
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

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-semibold text-slate-900 dark:text-slate-100">
            Finance Tracker
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            Track income, expenses, monthly category budgets, and savings locally.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={currency}
            onChange={(e) => onChangeCurrency(e.target.value)}
            aria-label="Currency symbol"
            className="px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-200"
          >
            {CURRENCY_OPTIONS.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => downloadTransactionsCsv(filteredTransactions, `myspace-finance-${selectedMonth}`)}
            disabled={filteredTransactions.length === 0}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-45"
          >
            <Download className="w-4 h-4" />
            <span>Export CSV</span>
          </button>

          <button
            type="button"
            onClick={openNewBudgetModal}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <Target className="w-4 h-4" />
            <span>Set Budget</span>
          </button>

          <button
            type="button"
            onClick={() => openNewTransactionModal('expense')}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl accent-bg text-white text-xs sm:text-sm font-medium"
          >
            <Plus className="w-4 h-4" />
            <span>Add Transaction</span>
          </button>
        </div>
      </div>

      {/* Month Switcher */}
      <div className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-3 flex items-center justify-between gap-3 shadow-xs">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setSelectedMonth(shiftMonthKey(selectedMonth, -1))}
            aria-label="Previous month"
            className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <span className="text-sm font-semibold text-slate-900 dark:text-slate-100 min-w-[140px] text-center">
            {formatMonthLabel(selectedMonth)}
          </span>
          <button
            type="button"
            onClick={() => setSelectedMonth(shiftMonthKey(selectedMonth, 1))}
            aria-label="Next month"
            className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        {selectedMonth !== currentMonthKey && (
          <button
            type="button"
            onClick={() => setSelectedMonth(currentMonthKey)}
            className="px-3 py-1.5 rounded-xl accent-soft-bg accent-text text-xs font-medium"
          >
            This Month
          </button>
        )}
      </div>

      {/* 4 Summary Cards */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 mb-2">
            <span className="text-xs font-medium">Total Income</span>
            <ArrowUpRight className="w-4 h-4 text-emerald-500" />
          </div>
          <div className="text-xl sm:text-2xl font-semibold text-emerald-600 dark:text-emerald-400">
            {formatCurrency(summary.totalIncome, currency)}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 mb-2">
            <span className="text-xs font-medium">Total Expenses</span>
            <ArrowDownRight className="w-4 h-4 text-rose-500" />
          </div>
          <div className="text-xl sm:text-2xl font-semibold text-rose-600 dark:text-rose-400">
            {formatCurrency(summary.totalExpenses, currency)}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 mb-2">
            <span className="text-xs font-medium">Balance</span>
            <Wallet className="w-4 h-4 accent-text" />
          </div>
          <div
            className={`text-xl sm:text-2xl font-semibold ${
              summary.balance >= 0
                ? 'text-slate-900 dark:text-slate-100'
                : 'text-rose-600 dark:text-rose-400'
            }`}
          >
            {formatCurrency(summary.balance, currency)}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 mb-2">
            <span className="text-xs font-medium">Savings</span>
            <PiggyBank className="w-4 h-4 text-amber-500" />
          </div>
          <div className="text-xl sm:text-2xl font-semibold text-slate-900 dark:text-slate-100">
            {formatCurrency(summary.savings, currency)}
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {summary.savingsRate}% savings rate
          </div>
        </div>
      </section>

      {/* Charts Row: Income vs Expenses + Spending Categories */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Income vs Expenses 6-Month Chart */}
        <section className="lg:col-span-7 rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <TrendingUp className="w-4 h-4 accent-text" />
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Income vs Expenses (6 Months)
              </h2>
            </div>
            <div className="flex items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
              <span className="inline-flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-xs bg-emerald-500" /> Income
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-xs bg-rose-500" /> Expenses
              </span>
            </div>
          </div>

          <div className="w-full overflow-x-auto">
            <svg
              viewBox="0 0 420 170"
              className="w-full h-44 min-w-[320px]"
              role="img"
              aria-label="Income versus expenses bar chart"
            >
              {/* Baseline & midlines */}
              <line x1="20" y1="20" x2="400" y2="20" stroke="currentColor" className="text-slate-100 dark:text-slate-800" strokeDasharray="3 3" />
              <line x1="20" y1="78" x2="400" y2="78" stroke="currentColor" className="text-slate-100 dark:text-slate-800" strokeDasharray="3 3" />
              <line x1="20" y1="136" x2="400" y2="136" stroke="currentColor" className="text-slate-200 dark:text-slate-700" />

              {comparisonSeries.map((pt, idx) => {
                const groupWidth = 380 / comparisonSeries.length;
                const centerX = 20 + idx * groupWidth + groupWidth / 2;
                const barWidth = 14;
                const maxBarHeight = 112;
                const incHeight = Math.max(pt.income > 0 ? 3 : 0, (pt.income / maxComparisonValue) * maxBarHeight);
                const expHeight = Math.max(pt.expense > 0 ? 3 : 0, (pt.expense / maxComparisonValue) * maxBarHeight);

                return (
                  <g key={pt.monthKey}>
                    <rect
                      x={centerX - barWidth - 2}
                      y={136 - incHeight}
                      width={barWidth}
                      height={incHeight}
                      rx="3"
                      fill="#10b981"
                    >
                      <title>{`${pt.label} Income: ${formatCurrency(pt.income, currency)}`}</title>
                    </rect>
                    <rect
                      x={centerX + 2}
                      y={136 - expHeight}
                      width={barWidth}
                      height={expHeight}
                      rx="3"
                      fill="#f43f5e"
                    >
                      <title>{`${pt.label} Expenses: ${formatCurrency(pt.expense, currency)}`}</title>
                    </rect>
                    <text
                      x={centerX}
                      y="156"
                      textAnchor="middle"
                      fontSize="11"
                      className={`fill-current ${
                        pt.monthKey === selectedMonth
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
          </div>
        </section>

        {/* Spending Categories Chart */}
        <section className="lg:col-span-5 rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs space-y-4">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Spending Categories ({formatMonthLabel(selectedMonth)})
          </h2>

          {spendingSlices.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-800 p-8 text-center text-xs text-slate-500 dark:text-slate-400">
              No expenses recorded for this month yet.
            </div>
          ) : (
            <div className="flex flex-col sm:flex-row lg:flex-col xl:flex-row items-center gap-5">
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
                      summary.totalExpenses > 0
                        ? (slice.amount / summary.totalExpenses) * donutCircumference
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
                  <span className="text-[10px] text-slate-400 uppercase">Spent</span>
                  <span className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate max-w-full">
                    {formatCurrency(summary.totalExpenses, currency)}
                  </span>
                </div>
              </div>

              <div className="flex-1 w-full space-y-2 max-h-40 overflow-y-auto pr-1">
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
                      <span className="text-slate-600 dark:text-slate-300 shrink-0 ml-2">
                        {formatCurrency(slice.amount, currency)} ({slice.percent}%)
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Monthly Budgets by Category */}
      <section className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Target className="w-4 h-4 accent-text" />
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Monthly Budgets by Category
            </h2>
          </div>
          <button
            type="button"
            onClick={openNewBudgetModal}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl accent-soft-bg accent-text text-xs font-medium"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Budget</span>
          </button>
        </div>

        {budgetEvaluations.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-800 p-6 text-center text-xs text-slate-500 dark:text-slate-400">
            No category budgets set for {formatMonthLabel(selectedMonth)}. Set a budget to track spending limits.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {budgetEvaluations.map(({ budget, spent, remaining, percent, isOver }) => {
              const barColor = isOver
                ? 'bg-rose-500'
                : percent >= 80
                  ? 'bg-amber-500'
                  : 'bg-emerald-500';
              return (
                <div
                  key={budget.id}
                  className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/30 p-3.5 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {budget.category}
                      </span>
                      <span className="ml-2 text-[10px] uppercase tracking-wider text-slate-400">
                        {budget.month === 'default' ? 'Monthly Default' : budget.month}
                      </span>
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => openEditBudgetModal(budget)}
                        title="Edit budget"
                        className="p-1 rounded text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteBudget(budget)}
                        title="Delete budget"
                        className="p-1 rounded text-slate-400 hover:text-rose-600"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-300">
                    <span>
                      {formatCurrency(spent, currency)} / {formatCurrency(budget.monthlyLimit, currency)}
                    </span>
                    <span className={isOver ? 'text-rose-600 dark:text-rose-400 font-semibold' : ''}>
                      {isOver
                        ? `Over by ${formatCurrency(Math.abs(remaining), currency)}`
                        : `${formatCurrency(remaining, currency)} left`}
                    </span>
                  </div>

                  <div className="w-full h-2 rounded-full bg-slate-200/70 dark:bg-slate-700 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all ${barColor}`}
                      style={{ width: `${Math.min(100, percent)}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Monthly Transaction History */}
      <section className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Transaction History ({filteredTransactions.length})
          </h2>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 sm:flex-initial sm:w-56">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search transactions..."
                className="w-full pl-9 pr-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/50 text-xs sm:text-sm text-slate-900 dark:text-slate-100 accent-ring"
              />
            </div>

            <div className="flex items-center gap-1">
              {(['all', 'income', 'expense'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setTypeFilter(t)}
                  className={`px-2.5 py-1.5 rounded-xl text-xs font-medium capitalize transition-colors ${
                    typeFilter === t
                      ? 'accent-bg text-white'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>

            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              aria-label="Filter by category"
              className="px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/50 text-xs text-slate-700 dark:text-slate-200"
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
          <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-800 p-10 text-center">
            <Wallet className="w-7 h-7 mx-auto text-slate-400 mb-2" />
            <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
              No transactions found for {formatMonthLabel(selectedMonth)}.
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 mb-4">
              Record income or expenses to see your cashflow, category charts, and budget usage.
            </p>
            <button
              type="button"
              onClick={() => openNewTransactionModal('expense')}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl accent-bg text-white text-xs font-medium"
            >
              <Plus className="w-4 h-4" />
              <span>Add Transaction</span>
            </button>
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {filteredTransactions.map((tx) => {
              const title = getTransactionTitle(tx);
              const notes = getTransactionNotes(tx);
              const isIncome = tx.type === 'income';
              return (
                <div
                  key={tx.id}
                  className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {title}
                      </span>
                      <span className="px-2 py-0.5 rounded-md text-[11px] font-medium bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                        {tx.category}
                      </span>
                      <span className="text-xs text-slate-400">{tx.date}</span>
                    </div>
                    {notes && (
                      <p className="text-xs text-slate-500 dark:text-slate-400 truncate max-w-xl">
                        {notes}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                    <span
                      className={`text-sm font-semibold tabular-nums ${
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
        description="Log an income or expense entry to your local ledger."
        maxWidthClass="max-w-lg"
      >
        <form onSubmit={handleTransactionSubmit} className="space-y-4">
          <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-slate-100 dark:bg-slate-800">
            {(['expense', 'income'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => {
                  setTxType(t);
                  setTxCategory(t === 'income' ? INCOME_CATEGORIES[0] : EXPENSE_CATEGORIES[0]);
                }}
                className={`py-2 rounded-lg text-xs sm:text-sm font-medium capitalize transition-colors ${
                  txType === t
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                {t}
              </button>
            ))}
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
              className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/60 text-sm accent-ring"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label
                htmlFor="tx-amount"
                className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1"
              >
                Amount ({currency})
              </label>
              <input
                id="tx-amount"
                type="number"
                step="0.01"
                min="0.01"
                required
                value={txAmount}
                onChange={(e) => setTxAmount(e.target.value)}
                placeholder="0.00"
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/60 text-sm accent-ring"
              />
            </div>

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
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/60 text-sm accent-ring"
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
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/60 text-sm accent-ring"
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
              placeholder="Payment method, receipt details, or notes..."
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
              className="px-4 py-2 rounded-xl accent-bg text-white text-xs sm:text-sm font-medium"
            >
              {editingTxId ? 'Save Changes' : 'Add Transaction'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Create / Edit Monthly Budget Modal */}
      <Modal
        open={budgetModalOpen}
        onClose={() => setBudgetModalOpen(false)}
        title={editingBudgetId ? 'Edit Category Budget' : 'Set Monthly Budget'}
        maxWidthClass="max-w-sm"
      >
        <form onSubmit={handleBudgetSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="budget-category"
              className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1"
            >
              Expense Category
            </label>
            <select
              id="budget-category"
              value={budgetCategory}
              onChange={(e) => setBudgetCategory(e.target.value)}
              className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/60 text-sm accent-ring"
            >
              {EXPENSE_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="budget-limit"
              className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1"
            >
              Monthly Limit ({currency})
            </label>
            <input
              id="budget-limit"
              type="number"
              step="0.01"
              min="0.01"
              required
              value={budgetLimit}
              onChange={(e) => setBudgetLimit(e.target.value)}
              placeholder="e.g., 500"
              className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/60 text-sm accent-ring"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
              Applies To
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setBudgetMonthScope('month')}
                className={`py-2 px-2.5 rounded-xl border text-xs font-medium ${
                  budgetMonthScope === 'month'
                    ? 'accent-soft-bg accent-text accent-border'
                    : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                }`}
              >
                {formatMonthLabel(selectedMonth)}
              </button>
              <button
                type="button"
                onClick={() => setBudgetMonthScope('default')}
                className={`py-2 px-2.5 rounded-xl border text-xs font-medium ${
                  budgetMonthScope === 'default'
                    ? 'accent-soft-bg accent-text accent-border'
                    : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                }`}
              >
                Every Month
              </button>
            </div>
          </div>

          {budgetError && (
            <div className="rounded-xl bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/30 px-3.5 py-2 text-xs text-rose-700 dark:text-rose-300">
              {budgetError}
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setBudgetModalOpen(false)}
              className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-600 dark:text-slate-300"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-xl accent-bg text-white text-sm font-medium"
            >
              {editingBudgetId ? 'Save Budget' : 'Create Budget'}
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

      {/* Delete Budget Confirmation */}
      <Modal
        open={confirmDeleteBudget !== null}
        onClose={() => setConfirmDeleteBudget(null)}
        title="Delete Budget?"
        maxWidthClass="max-w-sm"
      >
        <p className="text-sm text-slate-600 dark:text-slate-300 mb-5">
          Remove monthly budget for{' '}
          <span className="font-semibold text-slate-900 dark:text-slate-100">
            {confirmDeleteBudget?.category}
          </span>
          ?
        </p>
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={() => setConfirmDeleteBudget(null)}
            className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-600 dark:text-slate-300"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => {
              if (confirmDeleteBudget) onDeleteBudget(confirmDeleteBudget.id);
              setConfirmDeleteBudget(null);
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
