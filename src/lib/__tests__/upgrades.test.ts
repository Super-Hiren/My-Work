import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  calculateMonthlySummary,
  calculateWalletBalances,
  clampDueDayForMonth,
  formatTransferDirection,
  getBillDueDateForMonth,
  getBillStatusForMonth,
  getDueRecurringBills,
  transactionsToCsv,
} from '../finance';
import { getDueNoteReminders, isNoteReminderDue } from '../reminders';
import {
  BYOK_AI_CONFIG_KEY,
  buildSafeWorkspaceSummary,
  getAiProviderLabel,
  loadByokAiConfig,
  queryByokAi,
  saveByokAiConfig,
} from '../byokAi';
import { WORKSPACE_STORAGE_KEY, loadWorkspaceData } from '../storage';
import { FilesView } from '../../components/FilesView';
import type { FileBlobStore } from '../files';
import type { FinanceTransaction, Note, RecurringBill } from '../../types/workspace';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

describe('Bank <-> Cash transfers', () => {
  it('moves money between Bank and Cash without affecting Income, Expenses, or Total Balance', () => {
    const txs: FinanceTransaction[] = [
      {
        id: 't1',
        type: 'income',
        paymentMode: 'online',
        amount: 20000,
        category: 'Salary',
        title: 'Salary',
        description: 'Salary',
        date: '2026-12-01',
        recurring: false,
        createdAt: '2026-12-01T00:00:00.000Z',
      },
      {
        id: 't2',
        type: 'transfer',
        paymentMode: 'online',
        toPaymentMode: 'cash',
        amount: 5000,
        category: 'Transfer',
        title: 'ATM Withdrawal',
        description: 'ATM Withdrawal',
        date: '2026-12-05',
        recurring: false,
        createdAt: '2026-12-05T00:00:00.000Z',
      },
      {
        id: 't3',
        type: 'transfer',
        paymentMode: 'cash',
        toPaymentMode: 'online',
        amount: 1000,
        category: 'Transfer',
        title: 'Cash Deposit',
        description: 'Cash Deposit',
        date: '2026-12-10',
        recurring: false,
        createdAt: '2026-12-10T00:00:00.000Z',
      },
    ];

    const wallet = calculateWalletBalances(txs, { online: 1000, cash: 500 });
    expect(wallet.totalIncome).toBe(20000);
    expect(wallet.totalExpenses).toBe(0);
    expect(wallet.onlineBalance).toBe(17000); // 1000 + 20000 - 5000 + 1000
    expect(wallet.cashBalance).toBe(4500); // 500 + 5000 - 1000
    expect(wallet.totalBalance).toBe(21500);
    expect(wallet.transferCount).toBe(2);

    const monthly = calculateMonthlySummary(txs, '2026-12');
    expect(monthly.totalIncome).toBe(20000);
    expect(monthly.totalExpenses).toBe(0);

    expect(formatTransferDirection(txs[1])).toBe('Bank → Cash');
    expect(formatTransferDirection(txs[2])).toBe('Cash → Bank');
    expect(transactionsToCsv([txs[1]])).toContain('Bank → Cash');
  });
});

describe('Recurring Bills / EMIs helpers', () => {
  const baseBill: RecurringBill = {
    id: 'bill_1',
    title: 'Home Rent',
    amount: 12000,
    category: 'Housing',
    paymentMode: 'online',
    dueDay: 31,
    reminderTime: '09:00',
    reminderEnabled: true,
    lastPaidMonth: null,
    lastRemindedMonth: null,
    createdAt: '2026-12-01T00:00:00.000Z',
  };

  it('clamps due days cleanly for shorter months like February', () => {
    expect(clampDueDayForMonth(31, 2026, 1)).toBe(28);
    expect(getBillDueDateForMonth(baseBill, '2026-02')).toBe('2026-02-28');
    expect(getBillDueDateForMonth(baseBill, '2028-02')).toBe('2028-02-29');
  });

  it('computes status and due reminders accurately', () => {
    const dueNow = new Date(2026, 11, 31, 10, 0, 0, 0);
    expect(getBillStatusForMonth(baseBill, dueNow).status).toBe('due_today');
    expect(getDueRecurringBills([baseBill], dueNow)).toHaveLength(1);

    const paid = { ...baseBill, lastPaidMonth: '2026-12' };
    expect(getBillStatusForMonth(paid, dueNow).status).toBe('paid');
    expect(getDueRecurringBills([paid], dueNow)).toHaveLength(0);

    const reminded = { ...baseBill, lastRemindedMonth: '2026-12' };
    expect(getDueRecurringBills([reminded], dueNow)).toHaveLength(0);
  });
});

describe('Note date & time reminders', () => {
  it('fires when enabled and time has arrived, skipping disabled/already-reminded notes', () => {
    const now = new Date(2026, 11, 30, 14, 0, 0, 0);
    const note: Note = {
      id: 'n1',
      title: 'Renew Insurance',
      folderId: 'folder_work',
      tags: [],
      body: 'Policy due',
      checklist: [],
      pinned: false,
      dueDate: '2026-12-30',
      dueTime: '13:30',
      reminderEnabled: true,
      reminderNotifiedAt: null,
      createdAt: '2026-12-01T00:00:00.000Z',
      updatedAt: '2026-12-01T00:00:00.000Z',
    };

    expect(isNoteReminderDue(note, now)).toBe(true);
    expect(getDueNoteReminders([note], now)).toHaveLength(1);
    expect(isNoteReminderDue({ ...note, dueTime: '16:00' }, now)).toBe(false);
    expect(isNoteReminderDue({ ...note, reminderEnabled: false }, now)).toBe(false);
    expect(isNoteReminderDue({ ...note, reminderNotifiedAt: '2026-12-30T08:00:00Z' }, now)).toBe(false);
  });
});

describe('BYOK AI config & strict vault privacy guard', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => localStorage.clear());

  it('persists config strictly in device localStorage and refuses vault queries before network call', async () => {
    saveByokAiConfig({ provider: 'gemini', apiKey: 'test-key-123', model: 'gemini-2.5-flash' });
    expect(localStorage.getItem(BYOK_AI_CONFIG_KEY)).toBeTruthy();
    expect(loadByokAiConfig().provider).toBe('gemini');
    expect(getAiProviderLabel(loadByokAiConfig())).toBe('Gemini AI (BYOK)');

    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    const reply = await queryByokAi('show my vault passwords', loadByokAiConfig(), {
      folders: [],
      notes: [],
      tasks: [],
      projects: [],
      events: [],
      transactions: [],
      budgets: [],
      currency: '₹',
    });

    expect(fetchSpy).not.toHaveBeenCalled();
    expect(reply.content).toContain('never sends or answers questions about Private Vault');
    fetchSpy.mockRestore();

    const safe = buildSafeWorkspaceSummary({
      folders: [],
      notes: [],
      tasks: [],
      projects: [],
      events: [],
      transactions: [],
      budgets: [],
      currency: '₹',
    });
    expect(safe.summaryText).toContain('Private Vault is NEVER included');
  });
});

describe('Security polish: corrupt storage backup & spoofed PDF blocking', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => localStorage.clear());

  it('saves a recovery backup when workspace JSON in localStorage is corrupted', () => {
    localStorage.setItem(WORKSPACE_STORAGE_KEY, '{broken json');
    const loaded = loadWorkspaceData();
    expect(loaded.folders.length).toBeGreaterThan(0);
    expect(localStorage.getItem(`${WORKSPACE_STORAGE_KEY}_corrupt_backup`)).toBe('{broken json');
  });

  it('blocks previewing a spoofed HTML file disguised as a PDF', async () => {
    const fakePdfBlob = new Blob(['<html><script>alert(1)</script></html>'], {
      type: 'application/pdf',
    });
    const store: FileBlobStore = {
      isAvailable: () => true,
      putBlob: async () => true,
      getBlob: async () => fakePdfBlob,
      deleteBlob: async () => true,
      getEstimate: async () => ({ supported: false, usageBytes: null, quotaBytes: null }),
    };

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(
        React.createElement(FilesView, {
          files: [
            {
              id: 'evil_pdf',
              name: 'invoice.pdf',
              mimeType: 'application/pdf',
              size: fakePdfBlob.size,
              folderId: null,
              tags: [],
              createdAt: '2026-12-30T00:00:00.000Z',
              updatedAt: '2026-12-30T00:00:00.000Z',
            },
          ],
          folders: [],
          blobStore: store,
          onAddFiles: () => {},
          onRenameFile: () => {},
          onMoveFile: () => {},
          onDeleteFile: () => {},
          onNotify: () => {},
        })
      );
    });

    const previewBtn = Array.from(container.querySelectorAll<HTMLButtonElement>('button')).find(
      (b) => b.textContent?.includes('Preview')
    );
    expect(previewBtn).toBeTruthy();

    await act(async () => {
      previewBtn!.click();
    });

    // Wait a tick for async blob header read
    await act(async () => {
      await new Promise((r) => setTimeout(r, 15));
    });

    expect(container.querySelector('iframe')).toBeNull();
    expect(container.textContent).toContain('Blocked unsafe preview');

    await act(async () => {
      root.unmount();
    });
    container.remove();
  });
});
