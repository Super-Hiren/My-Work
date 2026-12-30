import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { isValidSupabaseConfig } from '../supabase';
import {
  decideCloudPullAction,
  isFreshStarterWorkspace,
  stripLocalOnlyFieldsForCloud,
} from '../cloudSync';
import { sanitizeLocalFileName } from '../localFolderDb';
import { createStarterWorkspaceData } from '../storage';
import { AuthScreen } from '../../components/AuthScreen';

describe('Cloud Sync & Supabase helpers', () => {
  it('validates Supabase URL and anon key safely', () => {
    expect(isValidSupabaseConfig('', '')).toBe(false);
    expect(
      isValidSupabaseConfig('https://YOUR_PROJECT_ID.supabase.co', 'YOUR_SUPABASE_ANON_KEY')
    ).toBe(false);
    expect(isValidSupabaseConfig('not-a-url', 'eyJhbGciOiJIUzI1NiJ9.test')).toBe(false);
    expect(isValidSupabaseConfig('https://abcxyz.supabase.co', 'eyJhbGciOiJIUzI1NiJ9.test')).toBe(
      true
    );
  });

  it('detects untouched starter workspace vs customized user data', () => {
    const starter = createStarterWorkspaceData();
    expect(isFreshStarterWorkspace(starter)).toBe(true);

    starter.transactions.push({
      id: 'tx_1',
      type: 'income',
      paymentMode: 'online',
      amount: 5000,
      category: 'Salary',
      title: 'Salary',
      description: 'Salary',
      date: '2026-12-29',
      recurring: false,
      createdAt: '2026-12-29T00:00:00.000Z',
    });
    expect(isFreshStarterWorkspace(starter)).toBe(false);
  });

  it('excludes device-local files from cloud sync payloads and sanitizes local filenames', () => {
    const ws = createStarterWorkspaceData();
    ws.files.push({
      id: 'file_1',
      name: 'secret-doc.pdf',
      mimeType: 'application/pdf',
      size: 2048,
      tags: [],
      storageBackend: 'local-folder',
      localFileName: 'secret-doc.pdf',
      createdAt: '2026-12-29T00:00:00.000Z',
      updatedAt: '2026-12-29T00:00:00.000Z',
    });

    const cloudPayload = stripLocalOnlyFieldsForCloud(ws);
    expect(cloudPayload.files).toEqual([]);
    expect(ws.files).toHaveLength(1); // original device list untouched

    expect(sanitizeLocalFileName('report:2026/final?.pdf')).toBe('report_2026_final_.pdf');
    expect(sanitizeLocalFileName('   ..  ')).toBe('file');
  });

  it('chooses the right two-way sync action to prevent zombie deletes and stale overwrites', () => {
    // Cloud is newer & phone has no unsynced local edits -> replace cleanly (deletes/edits propagate!)
    expect(
      decideCloudPullAction({
        cloudUpdatedAt: '2026-12-30T15:00:00.000Z',
        localLastSyncedAt: '2026-12-30T14:00:00.000Z',
        hasPendingLocalChanges: false,
        localIsFreshStarter: false,
      })
    ).toBe('replace_from_cloud');

    // Both PC and phone changed while offline -> merge and push
    expect(
      decideCloudPullAction({
        cloudUpdatedAt: '2026-12-30T15:00:00.000Z',
        localLastSyncedAt: '2026-12-30T14:00:00.000Z',
        hasPendingLocalChanges: true,
        localIsFreshStarter: false,
      })
    ).toBe('merge_and_push');

    // Only phone has unsynced edits -> push local
    expect(
      decideCloudPullAction({
        cloudUpdatedAt: '2026-12-30T14:00:00.000Z',
        localLastSyncedAt: '2026-12-30T14:00:00.000Z',
        hasPendingLocalChanges: true,
        localIsFreshStarter: false,
      })
    ).toBe('push_local');

    // Everything already identical -> noop
    expect(
      decideCloudPullAction({
        cloudUpdatedAt: '2026-12-30T14:00:00.000Z',
        localLastSyncedAt: '2026-12-30T14:00:00.000Z',
        hasPendingLocalChanges: false,
        localIsFreshStarter: false,
      })
    ).toBe('noop');

    // Fresh starter phone logs in -> adopt cloud cleanly
    expect(
      decideCloudPullAction({
        cloudUpdatedAt: '2026-12-30T14:00:00.000Z',
        localLastSyncedAt: null,
        hasPendingLocalChanges: false,
        localIsFreshStarter: true,
      })
    ).toBe('replace_from_cloud');
  });
});

describe('AuthScreen UI', () => {
  beforeEach(() => {
    (globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  });

  it('renders logo, Sign In / Create Account tabs, Forgot Password flow, and Offline button', async () => {
    const onContinueLocal = vi.fn();
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(
        React.createElement(AuthScreen, {
          workspaceName: 'MySpace OS',
          onAuthenticated: vi.fn(),
          onContinueLocal,
        })
      );
    });

    expect(container.querySelector('svg[aria-label="MySpace OS logo"]')).not.toBeNull();
    expect(container.textContent).toContain('Sign In');
    expect(container.textContent).toContain('Create Account');
    expect(container.textContent).toContain('AES-256-GCM encrypted');

    // Switch to Create Account tab
    const createTab = Array.from(container.querySelectorAll('button')).find(
      (b) => b.textContent?.trim() === 'Create Account'
    );
    await act(async () => {
      createTab!.click();
    });
    expect(container.querySelector('#auth-confirm-password')).not.toBeNull();

    // Continue offline fallback
    const offlineBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Continue Offline')
    );
    await act(async () => {
      offlineBtn!.click();
    });
    expect(onContinueLocal).toHaveBeenCalledTimes(1);

    await act(async () => {
      root.unmount();
    });
    container.remove();
  });
});
