import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  APP_LOCK_STORAGE_KEY,
  disableAppLock,
  loadAppLockConfig,
  setupAppLockPin,
  updateAppLockTimeout,
  verifyAppLockPin,
} from '../appLock';
import { AppLockScreen } from '../../components/AppLockScreen';
import { MobileBottomNav } from '../../components/MobileBottomNav';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

describe('App Lock PIN helpers', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => localStorage.clear());

  it('hashes 4-digit PIN with salt (never stores plaintext), verifies, updates timeout, and disables', async () => {
    await expect(setupAppLockPin('12')).rejects.toThrow('4 digits');
    await expect(setupAppLockPin('abcd')).rejects.toThrow('4 digits');

    const cfg = await setupAppLockPin('2580', 5);
    const raw = localStorage.getItem(APP_LOCK_STORAGE_KEY) || '';
    expect(raw).not.toContain('2580');
    expect(cfg.enabled).toBe(true);
    expect(cfg.autoLockMinutes).toBe(5);

    expect(await verifyAppLockPin('2580', cfg)).toBe(true);
    expect(await verifyAppLockPin('0000', cfg)).toBe(false);

    const updated = updateAppLockTimeout(15);
    expect(updated?.autoLockMinutes).toBe(15);
    expect(loadAppLockConfig()?.autoLockMinutes).toBe(15);

    disableAppLock();
    expect(loadAppLockConfig()).toBeNull();
  });
});

describe('AppLockScreen UI', () => {
  let container: HTMLDivElement;
  let root: ReturnType<typeof createRoot>;

  beforeEach(() => {
    localStorage.clear();
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => {
      root.unmount();
    });
    container.remove();
    localStorage.clear();
  });

  it('shows error on wrong PIN and unlocks automatically on correct 4-digit PIN', async () => {
    const cfg = await setupAppLockPin('1234', 5);
    const onUnlock = vi.fn();

    await act(async () => {
      root.render(
        React.createElement(AppLockScreen, {
          workspaceName: 'MySpace OS',
          config: cfg,
          onUnlock,
        })
      );
    });

    const pressDigit = (d: string) =>
      Array.from(container.querySelectorAll<HTMLButtonElement>('button')).find(
        (b) => b.textContent?.trim() === d
      )!.click();

    // Enter wrong PIN 9999
    await act(async () => {
      pressDigit('9');
      pressDigit('9');
      pressDigit('9');
      pressDigit('9');
      await new Promise((r) => setTimeout(r, 30));
    });

    expect(onUnlock).not.toHaveBeenCalled();
    expect(container.querySelector('[role="alert"]')?.textContent).toContain('Wrong PIN');

    // Enter correct PIN 1234
    await act(async () => {
      pressDigit('1');
      pressDigit('2');
      pressDigit('3');
      pressDigit('4');
      await new Promise((r) => setTimeout(r, 30));
    });

    expect(onUnlock).toHaveBeenCalledTimes(1);
  });
});

describe('MobileBottomNav UI', () => {
  let container: HTMLDivElement;
  let root: ReturnType<typeof createRoot>;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => {
      root.unmount();
    });
    container.remove();
  });

  it('switches views and opens the Quick Add bottom sheet', () => {
    const onSelectView = vi.fn();
    const onQuickTransaction = vi.fn();
    const onQuickFuel = vi.fn();
    const onQuickTask = vi.fn();
    const onQuickNote = vi.fn();

    act(() => {
      root.render(
        React.createElement(MobileBottomNav, {
          activeView: 'overview',
          onSelectView,
          onQuickTransaction,
          onQuickFuel,
          onQuickTask,
          onQuickNote,
        })
      );
    });

    const marketsTab = Array.from(container.querySelectorAll<HTMLButtonElement>('nav button')).find(
      (b) => b.textContent?.trim() === 'Markets'
    )!;
    act(() => {
      marketsTab.click();
    });
    expect(onSelectView).toHaveBeenCalledWith('markets');

    const fab = container.querySelector<HTMLButtonElement>('button[aria-label="Quick add"]')!;
    act(() => {
      fab.click();
    });

    expect(container.querySelector('[aria-label="Quick Add Menu"]')).not.toBeNull();

    const petrolQuickBtn = Array.from(container.querySelectorAll<HTMLButtonElement>('button')).find(
      (b) => b.textContent?.includes('Petrol Entry')
    )!;
    act(() => {
      petrolQuickBtn.click();
    });
    expect(onQuickFuel).toHaveBeenCalledTimes(1);
  });
});
