import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  calculateIncomeVsExpenseSeries,
  calculateMonthlySummary,
  calculateSpendingByCategory,
  calculateWalletBalances,
  evaluateCategoryBudgets,
  filterTransactionsByDateRange,
  getMonthKey,
  transactionsToCsv,
} from '../finance';
import {
  createStarterWorkspaceData,
  loadWorkspaceData,
  saveWorkspaceData,
} from '../storage';
import { FinanceView } from '../../components/FinanceView';
import type { FinanceBudget, FinanceTransaction } from '../../types/workspace';

function makeTx(overrides: Partial<FinanceTransaction> = {}): FinanceTransaction {
  return {
    id: 'tx_1',
    type: 'expense',
    amount: 250,
    category: 'Food',
    title: 'Groceries',
    description: 'Groceries',
    notes: '',
    date: '2026-12-11',
    recurring: false,
    createdAt: '2026-12-11T00:00:00.000Z',
    ...overrides,
  };
}

describe('Finance Calculations, Budgets & CSV', () => {
  it('computes monthly income, expenses, balance, savings, and savings rate', () => {
    const txs = [
      makeTx({ id: 't1', type: 'income', amount: 5000, category: 'Salary', date: '2026-12-01' }),
      makeTx({ id: 't2', type: 'expense', amount: 1200, category: 'Housing', date: '2026-12-03' }),
      makeTx({ id: 't3', type: 'expense', amount: 300, category: 'Food', date: '2026-12-05' }),
      makeTx({ id: 't4', type: 'expense', amount: 900, category: 'Food', date: '2026-11-28' }), // other month
    ];

    const summary = calculateMonthlySummary(txs, '2026-12');
    expect(summary).toEqual({
      totalIncome: 5000,
      totalExpenses: 1500,
      balance: 3500,
      savings: 3500,
      savingsRate: 70,
    });

    const zeroIncome = calculateMonthlySummary(
      [makeTx({ type: 'expense', amount: 200, date: '2026-10-01' })],
      '2026-10'
    );
    expect(zeroIncome.balance).toBe(-200);
    expect(zeroIncome.savings).toBe(0);
    expect(zeroIncome.savingsRate).toBe(0);
  });

  it('calculates spending categories and 6-month income vs expense series', () => {
    const txs = [
      makeTx({ id: 't1', type: 'income', amount: 4000, date: '2026-12-01' }),
      makeTx({ id: 't2', type: 'expense', amount: 600, category: 'Housing', date: '2026-12-02' }),
      makeTx({ id: 't3', type: 'expense', amount: 400, category: 'Food', date: '2026-12-04' }),
      makeTx({ id: 't4', type: 'expense', amount: 200, category: 'Food', date: '2026-11-15' }),
    ];

    const slices = calculateSpendingByCategory(txs, '2026-12');
    expect(slices.map((s) => ({ cat: s.category, amt: s.amount, pct: s.percent }))).toEqual([
      { cat: 'Housing', amt: 600, pct: 60 },
      { cat: 'Food', amt: 400, pct: 40 },
    ]);

    const series = calculateIncomeVsExpenseSeries(txs, '2026-12', 6);
    expect(series).toHaveLength(6);
    expect(series[4]).toMatchObject({ monthKey: '2026-11', income: 0, expense: 200 });
    expect(series[5]).toMatchObject({ monthKey: '2026-12', income: 4000, expense: 1000 });
  });

  it('evaluates category budgets preferring month-specific overrides over default', () => {
    const budgets: FinanceBudget[] = [
      { id: 'b1', category: 'Food', monthlyLimit: 500, month: 'default', createdAt: '2026-12-01' },
      { id: 'b2', category: 'Food', monthlyLimit: 300, month: '2026-12', createdAt: '2026-12-01' },
      { id: 'b3', category: 'Transport', monthlyLimit: 200, month: 'default', createdAt: '2026-12-01' },
    ];
    const txs = [
      makeTx({ id: 't1', category: 'Food', amount: 350, date: '2026-12-10' }),
      makeTx({ id: 't2', category: 'Transport', amount: 100, date: '2026-12-10' }),
    ];

    const evals = evaluateCategoryBudgets(budgets, txs, '2026-12');
    expect(evals).toHaveLength(2);

    const foodEval = evals.find((e) => e.budget.category === 'Food')!;
    expect(foodEval.budget.monthlyLimit).toBe(300);
    expect(foodEval.spent).toBe(350);
    expect(foodEval.remaining).toBe(-50);
    expect(foodEval.isOver).toBe(true);

    const transportEval = evals.find((e) => e.budget.category === 'Transport')!;
    expect(transportEval.spent).toBe(100);
    expect(transportEval.remaining).toBe(100);
    expect(transportEval.percent).toBe(50);
    expect(transportEval.isOver).toBe(false);
  });

  it('exports RFC-4180 escaped CSV and persists transactions/budgets in localStorage', () => {
    localStorage.clear();
    const txs = [
      makeTx({
        id: 't1',
        title: 'Dinner, "Bistro"',
        amount: 42.5,
        category: 'Food',
        date: '2026-12-11',
        notes: 'With team',
      }),
    ];
    const csv = transactionsToCsv(txs);
    expect(csv).toContain('Date,Title,Type,Category,Amount,Account,Notes');
    expect(csv).toContain('2026-12-11,"Dinner, ""Bistro""",expense,Food,42.5,Online / Bank,With team');

    const ws = createStarterWorkspaceData();
    ws.transactions.push(txs[0]);
    ws.budgets.push({
      id: 'b1',
      category: 'Food',
      monthlyLimit: 600,
      month: '2026-12',
      createdAt: '2026-12-11T00:00:00.000Z',
    });
    expect(saveWorkspaceData(ws)).toBe(true);

    const reloaded = loadWorkspaceData();
    expect(reloaded.transactions).toHaveLength(1);
    expect(reloaded.transactions[0].title).toBe('Dinner, "Bistro"');
    expect(reloaded.budgets).toHaveLength(1);
    expect(reloaded.budgets[0].monthlyLimit).toBe(600);
  });

  it('computes live Bank/Online + Cash wallet balances across all dates and filters by date range', () => {
    const txs = [
      makeTx({ id: 't1', type: 'income', paymentMode: 'online', amount: 10000, date: '2026-11-10' }),
      makeTx({ id: 't2', type: 'expense', paymentMode: 'online', amount: 2500, date: '2026-12-02' }),
      makeTx({ id: 't3', type: 'income', paymentMode: 'cash', amount: 2000, date: '2026-12-05' }),
      makeTx({ id: 't4', type: 'expense', paymentMode: 'cash', amount: 600, date: '2026-12-20' }),
    ];

    const wallet = calculateWalletBalances(txs, { online: 5000, cash: 1000 });
    expect(wallet.onlineBalance).toBe(12500); // 5000 + 10000 - 2500
    expect(wallet.cashBalance).toBe(2400); // 1000 + 2000 - 600
    expect(wallet.totalBalance).toBe(14900);

    const range = filterTransactionsByDateRange(txs, '2026-12-01', '2026-12-10');
    expect(range.map((t) => t.id)).toEqual(['t3', 't2']);
  });
});

describe('FinanceView UI', () => {
  beforeEach(() => {
    (globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  });

  it('renders summary, charts, budgets, and handles add transaction, add budget, filter, and delete', async () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    const monthKey = getMonthKey();
    const txDate = `${monthKey}-05`;

    const onSaveTransaction = vi.fn();
    const onDeleteTransaction = vi.fn();
    const onChangeCurrency = vi.fn();

    const transactions: FinanceTransaction[] = [
      makeTx({ id: 'tx_inc', type: 'income', amount: 3000, category: 'Salary', title: 'Paycheck', date: txDate }),
      makeTx({ id: 'tx_exp', type: 'expense', amount: 450, category: 'Food', title: 'Market', date: txDate }),
    ];

    await act(async () => {
      root.render(
        React.createElement(FinanceView, {
          transactions,
          currency: '$',
          autoOpenNewTransaction: false,
          onConsumeAutoOpenNewTransaction: vi.fn(),
          onSaveTransaction,
          onDeleteTransaction,
          onChangeCurrency,
        })
      );
    });

    expect(container.textContent).toContain('$3,000');
    expect(container.textContent).toContain('$450');
    expect(container.textContent).toContain('$2,550');
    expect(container.textContent).toContain('85% savings rate');
    expect(container.querySelector('[aria-label="Income versus expenses bar chart"]')).not.toBeNull();
    expect(container.querySelector('[aria-label="Spending categories donut chart"]')).not.toBeNull();

    // Search filters transactions
    const searchInput = container.querySelector('input[placeholder="Search transactions..."]') as HTMLInputElement;
    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
      setter?.call(searchInput, 'Market');
      searchInput.dispatchEvent(new Event('input', { bubbles: true }));
    });
    expect(container.textContent).toContain('Market');
    expect(container.textContent).not.toContain('Paycheck');

    // Clear search
    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
      setter?.call(searchInput, '');
      searchInput.dispatchEvent(new Event('input', { bubbles: true }));
    });

    // Add Transaction modal
    const addTxBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Add Transaction')
    );
    await act(async () => {
      addTxBtn!.click();
    });

    const titleInput = container.querySelector('#tx-title') as HTMLInputElement;
    const amountInput = container.querySelector('#tx-amount') as HTMLInputElement;
    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
      setter?.call(titleInput, 'Coffee');
      titleInput.dispatchEvent(new Event('input', { bubbles: true }));
      setter?.call(amountInput, '12.5');
      amountInput.dispatchEvent(new Event('input', { bubbles: true }));
    });

    await act(async () => {
      titleInput.closest('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    });
    expect(onSaveTransaction).toHaveBeenCalledTimes(1);
    expect(onSaveTransaction.mock.calls[0][0]).toMatchObject({
      title: 'Coffee',
      amount: 12.5,
      type: 'expense',
      paymentMode: 'online',
    });

    // Budget button should be removed
    expect(container.textContent).not.toContain('Set Budget');

    // Delete first transaction
    const deleteTxBtn = container.querySelector('button[title="Delete transaction"]') as HTMLButtonElement;
    await act(async () => {
      deleteTxBtn.click();
    });
    const confirmDeleteBtn = Array.from(container.querySelectorAll('button')).find(
      (b) => b.textContent?.trim() === 'Delete'
    );
    await act(async () => {
      confirmDeleteBtn!.click();
    });
    expect(onDeleteTransaction).toHaveBeenCalledWith('tx_inc');

    await act(async () => {
      root.unmount();
    });
    container.remove();
  });

  it('shows all-time balances across months by default and supports Date Range & Cash/Online filters', async () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    const transactions: FinanceTransaction[] = [
      makeTx({ id: 'tx_nov', type: 'income', paymentMode: 'online', amount: 8000, title: 'Nov Salary', date: '2026-11-28' }),
      makeTx({ id: 'tx_dec_cash', type: 'expense', paymentMode: 'cash', amount: 500, title: 'Cash Groceries', date: '2026-12-10' }),
    ];

    await act(async () => {
      root.render(
        React.createElement(FinanceView, {
          transactions,
          currency: '₹',
          openingBalances: { online: 2000, cash: 1000 },
          autoOpenNewTransaction: false,
          onConsumeAutoOpenNewTransaction: vi.fn(),
          onSaveTransaction: vi.fn(),
          onDeleteTransaction: vi.fn(),
          onChangeCurrency: vi.fn(),
          onSaveOpeningBalances: vi.fn(),
        })
      );
    });

    // All Time by default -> both Nov & Dec transactions visible + live balances
    expect(container.textContent).toContain('Nov Salary');
    expect(container.textContent).toContain('Cash Groceries');
    expect(container.textContent).toContain('₹10,000'); // online: 2000 + 8000
    expect(container.textContent).toContain('₹500'); // cash: 1000 - 500
    expect(container.textContent).toContain('₹10,500'); // total

    // Filter to Cash account only
    const cashBtn = Array.from(container.querySelectorAll('button')).find(
      (b) => b.textContent?.trim() === 'Cash'
    );
    await act(async () => {
      cashBtn!.click();
    });
    expect(container.textContent).toContain('Cash Groceries');
    expect(container.textContent).not.toContain('Nov Salary');

    // Back to All Accounts, then switch to Date Range filter
    const allAccBtn = Array.from(container.querySelectorAll('button')).find(
      (b) => b.textContent?.trim() === 'All Accounts'
    );
    await act(async () => {
      allAccBtn!.click();
    });
    const dateRangeBtn = Array.from(container.querySelectorAll('button')).find(
      (b) => b.textContent?.trim() === 'Date Range'
    );
    await act(async () => {
      dateRangeBtn!.click();
    });
    const fromInput = container.querySelector('input[aria-label="From date"]') as HTMLInputElement;
    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
      setter?.call(fromInput, '2026-12-01');
      fromInput.dispatchEvent(new Event('input', { bubbles: true }));
    });
    expect(container.textContent).toContain('Cash Groceries');
    expect(container.textContent).not.toContain('Nov Salary');
    // Live wallet balances STILL show full ₹10,500 total across all dates!
    expect(container.textContent).toContain('₹10,500');

    await act(async () => {
      root.unmount();
    });
    container.remove();
  });
});
