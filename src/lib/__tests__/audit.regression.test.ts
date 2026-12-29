import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../../App';
import { FinanceView } from '../../components/FinanceView';
import { Modal } from '../../components/Modal';
import { NotesHubView } from '../../components/NotesHubView';
import { OverviewView } from '../../components/OverviewView';
import { createStarterWorkspaceData, saveWorkspaceData } from '../storage';
import type { FinanceTransaction } from '../../types/workspace';

describe('Audit Regression Tests', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.stubEnv('VITE_SUPABASE_URL', '');
    vi.stubEnv('VITE_SUPABASE_ANON_KEY', '');
    (globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it('persists workspace changes across App unmount/remount (page refresh simulation)', async () => {
    const container1 = document.createElement('div');
    document.body.appendChild(container1);
    const root1 = createRoot(container1);

    await act(async () => {
      root1.render(React.createElement(App));
    });

    const dumpInput = container1.querySelector(
      'input[placeholder*="Quick Brain Dump"]'
    ) as HTMLInputElement;
    expect(dumpInput).not.toBeNull();

    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
      setter?.call(dumpInput, 'Persisted Across Refresh');
      dumpInput.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await act(async () => {
      dumpInput.closest('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    });

    await act(async () => {
      root1.unmount();
    });
    container1.remove();

    // Remount fresh App instance (simulated refresh)
    const container2 = document.createElement('div');
    document.body.appendChild(container2);
    const root2 = createRoot(container2);

    await act(async () => {
      root2.render(React.createElement(App));
    });

    const navNotes = Array.from(container2.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Work & Memory')
    );
    await act(async () => {
      navNotes!.click();
    });

    expect(container2.textContent).toContain('Persisted Across Refresh');

    await act(async () => {
      root2.unmount();
    });
    container2.remove();
  });

  it('surfaces a storage error toast when localStorage.setItem fails', async () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    // Seed initial data cleanly, then fail subsequent writes
    const starter = createStarterWorkspaceData();
    saveWorkspaceData(starter);

    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('QuotaExceededError');
    });

    await act(async () => {
      root.render(React.createElement(App));
    });

    expect(container.textContent).toContain('Local Storage Save Failed');

    await act(async () => {
      root.unmount();
    });
    container.remove();
  });

  it('syncs OverviewView dump folder when the first folder is deleted', async () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    const ws = createStarterWorkspaceData();
    const onQuickDump = vi.fn();

    await act(async () => {
      root.render(
        React.createElement(OverviewView, {
          settings: ws.settings,
          folders: ws.folders,
          notes: ws.notes,
          tasks: ws.tasks,
          vaultConfigured: false,
          vaultUnlocked: false,
          onQuickDump,
          onToggleTask: vi.fn(),
          onNavigate: vi.fn(),
          onOpenNote: vi.fn(),
        })
      );
    });

    // Simulate deleting the first folder
    const remainingFolders = ws.folders.slice(1);
    await act(async () => {
      root.render(
        React.createElement(OverviewView, {
          settings: ws.settings,
          folders: remainingFolders,
          notes: ws.notes,
          tasks: ws.tasks,
          vaultConfigured: false,
          vaultUnlocked: false,
          onQuickDump,
          onToggleTask: vi.fn(),
          onNavigate: vi.fn(),
          onOpenNote: vi.fn(),
        })
      );
    });

    const dumpInput = container.querySelector(
      'input[placeholder*="Quick Brain Dump"]'
    ) as HTMLInputElement;
    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
      setter?.call(dumpInput, 'Fallback folder test');
      dumpInput.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await act(async () => {
      dumpInput.closest('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    });

    expect(onQuickDump).toHaveBeenCalledWith('Fallback folder test', remainingFolders[0].id);

    await act(async () => {
      root.unmount();
    });
    container.remove();
  });

  it('preserves custom transaction category when editing in FinanceView', async () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    const nowMonth = new Date().toISOString().slice(0, 7);
    const customTx: FinanceTransaction = {
      id: 'tx_custom',
      type: 'expense',
      amount: 180,
      category: 'Travel',
      title: 'Train Ticket',
      description: 'Train Ticket',
      notes: 'Business trip',
      date: `${nowMonth}-05`,
      recurring: false,
      createdAt: '2026-12-05T00:00:00.000Z',
    };
    const onSaveTransaction = vi.fn();

    await act(async () => {
      root.render(
        React.createElement(FinanceView, {
          transactions: [customTx],
          currency: '$',
          autoOpenNewTransaction: false,
          onConsumeAutoOpenNewTransaction: vi.fn(),
          onSaveTransaction,
          onDeleteTransaction: vi.fn(),
          onChangeCurrency: vi.fn(),
        })
      );
    });

    const editBtn = container.querySelector('button[title="Edit transaction"]') as HTMLButtonElement;
    await act(async () => {
      editBtn.click();
    });

    const catSelect = container.querySelector('#tx-category') as HTMLSelectElement;
    expect(catSelect.value).toBe('Travel');

    await act(async () => {
      catSelect.closest('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    });
    expect(onSaveTransaction).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'tx_custom', category: 'Travel' })
    );

    await act(async () => {
      root.unmount();
    });
    container.remove();
  });

  it('strips trailing punctuation from auto-linked URLs in NotesHubView and sets aria-labelledby on Modal', async () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    const ws = createStarterWorkspaceData();
    ws.notes = [
      {
        id: 'n_url',
        title: 'URL Note',
        folderId: ws.folders[0].id,
        tags: [],
        body: 'Check docs at https://example.com/guide).',
        checklist: [],
        pinned: false,
        dueDate: null,
        createdAt: '2026-12-10T00:00:00.000Z',
        updatedAt: '2026-12-10T00:00:00.000Z',
      },
    ];

    await act(async () => {
      root.render(
        React.createElement(NotesHubView, {
          folders: ws.folders,
          notes: ws.notes,
          selectedFolderId: 'all',
          onSelectFolderId: vi.fn(),
          highlightedNoteId: null,
          onClearHighlightedNote: vi.fn(),
          autoOpenNewNote: false,
          onConsumeAutoOpenNewNote: vi.fn(),
          onCreateFolder: vi.fn(),
          onRenameFolder: vi.fn(),
          onDeleteFolder: vi.fn(),
          onSaveNote: vi.fn(),
          onDeleteNote: vi.fn(),
          onTogglePinNote: vi.fn(),
          onToggleChecklistItem: vi.fn(),
          onCopyText: vi.fn(),
        })
      );
    });

    const anchor = container.querySelector('a') as HTMLAnchorElement;
    expect(anchor).not.toBeNull();
    expect(anchor.getAttribute('href')).toBe('https://example.com/guide');

    // Modal aria-labelledby check
    await act(async () => {
      root.render(
        React.createElement(Modal, {
          open: true,
          onClose: vi.fn(),
          title: 'Accessible Dialog',
          children: React.createElement('div', null, 'Body'),
        })
      );
    });
    const dialog = container.querySelector('[role="dialog"]')!;
    const labelledBy = dialog.getAttribute('aria-labelledby');
    expect(labelledBy).toBeTruthy();
    expect(container.querySelector(`#${CSS.escape(labelledBy!)}`)?.textContent).toBe(
      'Accessible Dialog'
    );

    await act(async () => {
      root.unmount();
    });
    container.remove();
  });
});
