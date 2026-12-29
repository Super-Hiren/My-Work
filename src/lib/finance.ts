import type {
  FinanceBudget,
  FinanceOpeningBalances,
  FinanceTransaction,
  PaymentMode,
} from '../types/workspace';
import { getTodayKey } from './storage';

export const INCOME_CATEGORIES = [
  'Salary',
  'Freelance',
  'Business',
  'Investments',
  'Gift',
  'Other',
];

export const EXPENSE_CATEGORIES = [
  'Food',
  'Housing',
  'Transport',
  'Utilities',
  'Health',
  'Shopping',
  'Entertainment',
  'Subscriptions',
  'Education',
  'Other',
];

export const CATEGORY_CHART_COLORS = [
  '#4f46e5',
  '#10b981',
  '#f59e0b',
  '#f43f5e',
  '#06b6d4',
  '#8b5cf6',
  '#ec4899',
  '#14b8a6',
  '#64748b',
];

export function getMonthKey(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  return `${year}-${month}`;
}

export function shiftMonthKey(monthKey: string, deltaMonths: number): string {
  const [y, m] = monthKey.split('-').map(Number);
  if (!y || !m) return getMonthKey();
  const d = new Date(y, m - 1 + deltaMonths, 1);
  return getMonthKey(d);
}

export function formatMonthLabel(monthKey: string): string {
  const [y, m] = monthKey.split('-').map(Number);
  if (!y || !m) return monthKey;
  const d = new Date(y, m - 1, 1);
  return d.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
}

export function formatShortMonthLabel(monthKey: string): string {
  const [y, m] = monthKey.split('-').map(Number);
  if (!y || !m) return monthKey;
  const d = new Date(y, m - 1, 1);
  return d.toLocaleDateString(undefined, { month: 'short' });
}

export function formatCurrency(amount: number, currencySymbol: string = '$'): string {
  const abs = Math.abs(amount);
  const formatted = abs.toLocaleString(undefined, {
    minimumFractionDigits: abs % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  });
  return amount < 0 ? `-${currencySymbol}${formatted}` : `${currencySymbol}${formatted}`;
}

export function getTransactionTitle(tx: FinanceTransaction): string {
  return (tx.title || tx.description || tx.category || 'Transaction').trim();
}

export function getTransactionNotes(tx: FinanceTransaction): string {
  if (tx.notes !== undefined) return tx.notes;
  if (tx.title && tx.description && tx.title !== tx.description) return tx.description;
  return '';
}

export function getTransactionPaymentMode(tx: FinanceTransaction): PaymentMode {
  return tx.paymentMode === 'cash' ? 'cash' : 'online';
}

export function normalizeOpeningBalances(
  balances?: Partial<FinanceOpeningBalances> | null
): FinanceOpeningBalances {
  return {
    online:
      typeof balances?.online === 'number' && Number.isFinite(balances.online)
        ? balances.online
        : 0,
    cash:
      typeof balances?.cash === 'number' && Number.isFinite(balances.cash)
        ? balances.cash
        : 0,
  };
}

export function filterTransactionsByDateRange(
  transactions: FinanceTransaction[],
  fromDate: string,
  toDate: string
): FinanceTransaction[] {
  return [...transactions]
    .filter((tx) => {
      if (fromDate && tx.date < fromDate) return false;
      if (toDate && tx.date > toDate) return false;
      return true;
    })
    .sort((a, b) => {
      if (a.date !== b.date) return b.date.localeCompare(a.date);
      return b.createdAt.localeCompare(a.createdAt);
    });
}

export function getMonthlyTransactions(
  transactions: FinanceTransaction[],
  monthKey: string
): FinanceTransaction[] {
  return [...transactions]
    .filter((tx) => tx.date.startsWith(monthKey))
    .sort((a, b) => {
      if (a.date !== b.date) return b.date.localeCompare(a.date);
      return b.createdAt.localeCompare(a.createdAt);
    });
}

export interface MonthlyFinanceSummary {
  totalIncome: number;
  totalExpenses: number;
  balance: number;
  savings: number;
  savingsRate: number;
}

export interface WalletBalancesSummary extends MonthlyFinanceSummary {
  openingOnline: number;
  openingCash: number;
  onlineIncome: number;
  onlineExpenses: number;
  onlineBalance: number;
  cashIncome: number;
  cashExpenses: number;
  cashBalance: number;
  totalBalance: number;
  incomeCount: number;
  expenseCount: number;
}

export function calculateSummaryFromList(
  transactions: FinanceTransaction[]
): MonthlyFinanceSummary & {
  onlineIncome: number;
  onlineExpenses: number;
  cashIncome: number;
  cashExpenses: number;
  incomeCount: number;
  expenseCount: number;
} {
  let totalIncome = 0;
  let totalExpenses = 0;
  let onlineIncome = 0;
  let onlineExpenses = 0;
  let cashIncome = 0;
  let cashExpenses = 0;
  let incomeCount = 0;
  let expenseCount = 0;

  for (const tx of transactions) {
    const amt = Number.isFinite(tx.amount) ? Math.max(0, tx.amount) : 0;
    const mode = getTransactionPaymentMode(tx);
    if (tx.type === 'income') {
      totalIncome += amt;
      incomeCount += 1;
      if (mode === 'cash') cashIncome += amt;
      else onlineIncome += amt;
    } else {
      totalExpenses += amt;
      expenseCount += 1;
      if (mode === 'cash') cashExpenses += amt;
      else onlineExpenses += amt;
    }
  }

  const balance = totalIncome - totalExpenses;
  const savings = Math.max(0, balance);
  const savingsRate = totalIncome > 0 ? Math.round((balance / totalIncome) * 100) : 0;

  return {
    totalIncome,
    totalExpenses,
    balance,
    savings,
    savingsRate,
    onlineIncome,
    onlineExpenses,
    cashIncome,
    cashExpenses,
    incomeCount,
    expenseCount,
  };
}

export function calculateWalletBalances(
  transactions: FinanceTransaction[],
  openingBalances?: Partial<FinanceOpeningBalances> | null
): WalletBalancesSummary {
  const opening = normalizeOpeningBalances(openingBalances);
  const stats = calculateSummaryFromList(transactions);
  const onlineBalance = opening.online + stats.onlineIncome - stats.onlineExpenses;
  const cashBalance = opening.cash + stats.cashIncome - stats.cashExpenses;
  const totalBalance = onlineBalance + cashBalance;

  return {
    ...stats,
    openingOnline: opening.online,
    openingCash: opening.cash,
    onlineBalance,
    cashBalance,
    totalBalance,
  };
}

export function calculateSpendingByCategoryForList(
  transactions: FinanceTransaction[]
): CategorySpendingSlice[] {
  const totals = new Map<string, number>();
  let grandTotal = 0;

  for (const tx of transactions) {
    if (tx.type !== 'expense') continue;
    const amt = Number.isFinite(tx.amount) ? Math.max(0, tx.amount) : 0;
    if (amt <= 0) continue;
    const cat = tx.category || 'Other';
    totals.set(cat, (totals.get(cat) ?? 0) + amt);
    grandTotal += amt;
  }

  return Array.from(totals.entries())
    .sort((a, b) => b[1] - a[1])
    .map(([category, amount], idx) => ({
      category,
      amount,
      percent: grandTotal > 0 ? Math.round((amount / grandTotal) * 100) : 0,
      color: CATEGORY_CHART_COLORS[idx % CATEGORY_CHART_COLORS.length],
    }));
}

export function calculateMonthlySummary(
  transactions: FinanceTransaction[],
  monthKey: string
): MonthlyFinanceSummary {
  let totalIncome = 0;
  let totalExpenses = 0;

  for (const tx of transactions) {
    if (!tx.date.startsWith(monthKey)) continue;
    const amt = Number.isFinite(tx.amount) ? Math.max(0, tx.amount) : 0;
    if (tx.type === 'income') {
      totalIncome += amt;
    } else {
      totalExpenses += amt;
    }
  }

  const balance = totalIncome - totalExpenses;
  const savings = Math.max(0, balance);
  const savingsRate = totalIncome > 0 ? Math.round((balance / totalIncome) * 100) : 0;

  return {
    totalIncome,
    totalExpenses,
    balance,
    savings,
    savingsRate,
  };
}

export interface CategorySpendingSlice {
  category: string;
  amount: number;
  percent: number;
  color: string;
}

export function calculateSpendingByCategory(
  transactions: FinanceTransaction[],
  monthKey: string
): CategorySpendingSlice[] {
  const totals = new Map<string, number>();
  let grandTotal = 0;

  for (const tx of transactions) {
    if (tx.type !== 'expense' || !tx.date.startsWith(monthKey)) continue;
    const amt = Number.isFinite(tx.amount) ? Math.max(0, tx.amount) : 0;
    if (amt <= 0) continue;
    const cat = tx.category || 'Other';
    totals.set(cat, (totals.get(cat) ?? 0) + amt);
    grandTotal += amt;
  }

  return Array.from(totals.entries())
    .sort((a, b) => b[1] - a[1])
    .map(([category, amount], idx) => ({
      category,
      amount,
      percent: grandTotal > 0 ? Math.round((amount / grandTotal) * 100) : 0,
      color: CATEGORY_CHART_COLORS[idx % CATEGORY_CHART_COLORS.length],
    }));
}

export interface MonthlyComparisonPoint {
  monthKey: string;
  label: string;
  income: number;
  expense: number;
}

export function calculateIncomeVsExpenseSeries(
  transactions: FinanceTransaction[],
  anchorMonthKey: string,
  monthsCount: number = 6
): MonthlyComparisonPoint[] {
  const series: MonthlyComparisonPoint[] = [];
  for (let offset = monthsCount - 1; offset >= 0; offset--) {
    const mk = shiftMonthKey(anchorMonthKey, -offset);
    const summary = calculateMonthlySummary(transactions, mk);
    series.push({
      monthKey: mk,
      label: formatShortMonthLabel(mk),
      income: summary.totalIncome,
      expense: summary.totalExpenses,
    });
  }
  return series;
}

export interface BudgetEvaluation {
  budget: FinanceBudget;
  spent: number;
  remaining: number;
  percent: number;
  isOver: boolean;
}

export function evaluateCategoryBudgets(
  budgets: FinanceBudget[],
  transactions: FinanceTransaction[],
  monthKey: string
): BudgetEvaluation[] {
  // Prefer month-specific budget over 'default' budget per category
  const activeByCategory = new Map<string, FinanceBudget>();
  for (const b of budgets) {
    if (b.month !== monthKey && b.month !== 'default') continue;
    const existing = activeByCategory.get(b.category);
    if (!existing || (existing.month === 'default' && b.month === monthKey)) {
      activeByCategory.set(b.category, b);
    }
  }

  const spentByCategory = new Map<string, number>();
  for (const tx of transactions) {
    if (tx.type !== 'expense' || !tx.date.startsWith(monthKey)) continue;
    const cat = tx.category || 'Other';
    spentByCategory.set(cat, (spentByCategory.get(cat) ?? 0) + Math.max(0, tx.amount));
  }

  return Array.from(activeByCategory.values())
    .sort((a, b) => a.category.localeCompare(b.category))
    .map((budget) => {
      const spent = spentByCategory.get(budget.category) ?? 0;
      const limit = Math.max(0, budget.monthlyLimit);
      const remaining = limit - spent;
      const percent = limit > 0 ? Math.round((spent / limit) * 100) : 0;
      return {
        budget,
        spent,
        remaining,
        percent,
        isOver: spent > limit,
      };
    });
}

function escapeCsvCell(value: string): string {
  const str = String(value ?? '');
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function transactionsToCsv(transactions: FinanceTransaction[]): string {
  const headers = ['Date', 'Title', 'Type', 'Category', 'Amount', 'Account', 'Notes'];
  const rows = [...transactions]
    .sort((a, b) => b.date.localeCompare(a.date))
    .map((tx) =>
      [
        escapeCsvCell(tx.date),
        escapeCsvCell(getTransactionTitle(tx)),
        escapeCsvCell(tx.type),
        escapeCsvCell(tx.category),
        escapeCsvCell(String(tx.amount)),
        escapeCsvCell(getTransactionPaymentMode(tx) === 'cash' ? 'Cash' : 'Online / Bank'),
        escapeCsvCell(getTransactionNotes(tx)),
      ].join(',')
    );

  return [headers.join(','), ...rows].join('\n');
}

export function downloadTransactionsCsv(
  transactions: FinanceTransaction[],
  filenamePrefix: string = 'myspace-finance'
): void {
  const csv = transactionsToCsv(transactions);
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${filenamePrefix}-${getTodayKey()}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
