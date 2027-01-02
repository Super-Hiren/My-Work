import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  calculateFuelSummary,
  computeFuelHistory,
  fuelLogsToCsv,
  getUniqueVehicles,
} from '../fuel';
import { FuelView } from '../../components/FuelView';
import { createStarterWorkspaceData, loadWorkspaceData, saveWorkspaceData } from '../storage';
import type { FuelLogEntry } from '../../types/workspace';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

function setInputValue(input: HTMLInputElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
  setter?.call(input, value);
  input.dispatchEvent(new Event('input', { bubbles: true }));
  input.dispatchEvent(new Event('change', { bubbles: true }));
}

function makeLog(overrides: Partial<FuelLogEntry> = {}): FuelLogEntry {
  return {
    id: 'fuel_1',
    vehicle: 'Activa',
    date: '2026-12-01',
    odometerKm: 10000,
    amount: 500,
    liters: 5,
    createdAt: '2026-12-01T10:00:00.000Z',
    ...overrides,
  };
}

describe('Fuel & Mileage calculation helpers', () => {
  it('computes reserve-to-reserve distance, km/L average, cost/km, and pending status per vehicle', () => {
    const logs: FuelLogEntry[] = [
      makeLog({ id: 'a1', vehicle: 'Activa', date: '2026-12-01', odometerKm: 10000, amount: 500, liters: 5 }), // 250 / 5 = 50 km/L (to 10250)
      makeLog({ id: 'a2', vehicle: 'Activa', date: '2026-12-10', odometerKm: 10250, amount: 600, liters: 6 }), // 360 / 6 = 60 km/L (to 10610)
      makeLog({ id: 'a3', vehicle: 'Activa', date: '2026-12-20', odometerKm: 10610, amount: 500, liters: 5 }), // Pending avg (currently in tank)
      makeLog({ id: 'c1', vehicle: 'Car', date: '2026-12-05', odometerKm: 50000, amount: 2000, liters: 20 }), // 320 / 20 = 16 km/L
      makeLog({ id: 'c2', vehicle: 'Car', date: '2026-12-18', odometerKm: 50320, amount: 2000, liters: 20 }), // Pending avg
    ];

    expect(computeFuelHistory(
      [
        makeLog({ id: 'v1', vehicle: 'Shine', odometerKm: 10000, liters: 5 }),
        makeLog({ id: 'v2', vehicle: 'shine', date: '2026-12-10', odometerKm: 10250, liters: 4 }),
      ],
      'Shine'
    ).find((e) => e.id === 'v1')?.mileageKmpl).toBe(50); // 250 / 5 (previous fill-up's litres!)

    expect(getUniqueVehicles(logs)).toEqual(['Activa', 'Car']);

    const activaHistory = computeFuelHistory(logs, 'Activa');
    expect(activaHistory.map((e) => e.id)).toEqual(['a3', 'a2', 'a1']);
    expect(activaHistory[0].isPending).toBe(true);
    expect(activaHistory[0].mileageKmpl).toBeNull();
    expect(activaHistory[1].distanceKm).toBe(360);
    expect(activaHistory[1].endOdometerKm).toBe(10610);
    expect(activaHistory[1].mileageKmpl).toBe(60);
    expect(activaHistory[1].costPerKm).toBe(1.67);
    expect(activaHistory[1].computedPricePerLiter).toBe(100);
    expect(activaHistory[2].distanceKm).toBe(250);
    expect(activaHistory[2].mileageKmpl).toBe(50);

    const summary = calculateFuelSummary(activaHistory);
    expect(summary.totalDistanceKm).toBe(610); // 250 + 360
    expect(summary.avgMileageKmpl).toBe(55.45); // 610 / 11
    expect(summary.latestMileageKmpl).toBe(60);
    expect(summary.bestMileageKmpl).toBe(60);
    expect(summary.totalAmount).toBe(1600);
    expect(summary.totalLiters).toBe(16);
    expect(summary.lastOdometerKm).toBe(10610);

    const carSummary = calculateFuelSummary(computeFuelHistory(logs, 'Car'));
    expect(carSummary.avgMileageKmpl).toBe(16);
    expect(carSummary.totalDistanceKm).toBe(320);

    const csv = fuelLogsToCsv(activaHistory);
    expect(csv).toContain('Average (km/L)');
    expect(csv).toContain('Pending Avg');
    expect(csv).toContain('60');
  });

  it('handles changing petrol prices accurately (Shine 4.86L @ ₹107/L then 5.20L @ ₹100/L)', () => {
    const logs: FuelLogEntry[] = [
      makeLog({ id: 's1', vehicle: 'Shine', date: '2026-12-20', odometerKm: 13610, amount: 520, liters: 4.86 }),
      makeLog({ id: 's2', vehicle: 'Shine', date: '2027-01-02', odometerKm: 13980, amount: 520, liters: 5.2 }),
    ];

    const hist = computeFuelHistory(logs, 'Shine');
    // Latest entry (5.20 L @ ₹100/L) has NOT been burned yet → Pending Avg!
    expect(hist[0].id).toBe('s2');
    expect(hist[0].isPending).toBe(true);
    expect(hist[0].mileageKmpl).toBeNull();
    expect(hist[0].computedPricePerLiter).toBe(100);

    // Previous entry (4.86 L @ ₹107/L) powered 370 km → 370 / 4.86 = 76.13 km/L!
    expect(hist[1].id).toBe('s1');
    expect(hist[1].distanceKm).toBe(370);
    expect(hist[1].endOdometerKm).toBe(13980);
    expect(hist[1].mileageKmpl).toBe(76.13);
    expect(hist[1].costPerKm).toBe(1.41);

    const summary = calculateFuelSummary(hist);
    expect(summary.avgMileageKmpl).toBe(76.13);
    expect(summary.totalAmount).toBe(1040);
    expect(summary.totalLiters).toBe(10.06);
    expect(summary.latestPricePerLiter).toBe(100);
  });

  it('persists fuelLogs cleanly in localStorage', () => {
    localStorage.clear();
    const ws = createStarterWorkspaceData();
    ws.fuelLogs = [makeLog({ id: 'persist_1', odometerKm: 12345 })];
    expect(saveWorkspaceData(ws)).toBe(true);
    expect(loadWorkspaceData().fuelLogs?.[0].odometerKm).toBe(12345);
  });
});

describe('FuelView UI', () => {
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
    vi.restoreAllMocks();
  });

  it('previews live average in quick calculator, renders trend chart, and saves entries', () => {
    const onSaveFuelLog = vi.fn();
    const logs: FuelLogEntry[] = [
      makeLog({ id: 'l1', date: '2026-12-01', odometerKm: 10000, amount: 500, liters: 5 }),
      makeLog({ id: 'l2', date: '2026-12-10', odometerKm: 10250, amount: 500, liters: 5 }),
      makeLog({ id: 'l3', date: '2026-12-20', odometerKm: 10550, amount: 500, liters: 5 }),
    ];

    act(() => {
      root.render(
        React.createElement(FuelView, {
          fuelLogs: logs,
          currency: '₹',
          onSaveFuelLog,
          onDeleteFuelLog: () => {},
        })
      );
    });

    expect(container.textContent).toContain('55 km/L');
    expect(container.querySelector('[aria-label="Fuel average trend chart"]')).not.toBeNull();

    const newKm = container.querySelector<HTMLInputElement>('input[aria-label="Current KM"]')!;
    const amt = container.querySelector<HTMLInputElement>('input[aria-label="Petrol amount"]')!;
    const ltr = container.querySelector<HTMLInputElement>('input[aria-label="Petrol litres"]')!;

    act(() => {
      setInputValue(newKm, '10800'); // +250 km from last saved 10550
      setInputValue(amt, '500');
      setInputValue(ltr, '5');
    });

    expect(container.textContent).toContain('50 km/L');
    expect(container.textContent).toContain('250 km');

    const saveBtn = Array.from(container.querySelectorAll<HTMLButtonElement>('button')).find(
      (b) => b.textContent?.trim() === 'Save Entry'
    )!;
    act(() => {
      saveBtn.click();
    });

    expect(onSaveFuelLog).toHaveBeenCalledWith({
      vehicle: 'Activa',
      date: expect.any(String),
      odometerKm: 10800,
      amount: 500,
      liters: 5,
      isResetBaseline: false,
      notes: '',
      logToFinance: false,
      paymentMode: 'online',
    });
  });

  it('flags suspicious mileage (>90 km/L) and excludes reset-baseline entries from overall average', () => {
    const logs: FuelLogEntry[] = [
      makeLog({ id: 's1', vehicle: 'Shine', date: '2026-12-20', odometerKm: 13610, amount: 520, liters: 4.86 }),
      makeLog({ id: 's2', vehicle: 'Shine', date: '2026-12-30', odometerKm: 14320, amount: 520, liters: 4.86 }),
    ];
    const suspicious = computeFuelHistory(logs, 'Shine');
    expect(suspicious[1].mileageKmpl).toBe(146.09);
    expect(suspicious[1].isSuspiciousMileage).toBe(true);

    const fixed = computeFuelHistory(
      [logs[0], { ...logs[1], isResetBaseline: true }],
      'Shine'
    );
    expect(fixed[0].isPending).toBe(true);
    expect(fixed[1].isSkipped).toBe(true);
    expect(fixed[1].mileageKmpl).toBeNull();
    expect(calculateFuelSummary(fixed).avgMileageKmpl).toBeNull();
  });
});
