import type { FuelLogEntry } from '../types/workspace';
import { getTodayKey } from './storage';

export const DEFAULT_VEHICLE_NAME = 'My Vehicle';

export interface ComputedFuelEntry extends FuelLogEntry {
  distanceKm: number | null;
  mileageKmpl: number | null;
  costPerKm: number | null;
  computedPricePerLiter: number;
  isBaseline: boolean;
  isSuspiciousMileage: boolean;
}

export function isSuspiciousFuelMileage(mileageKmpl: number | null): boolean {
  if (mileageKmpl === null || !Number.isFinite(mileageKmpl)) return false;
  return mileageKmpl > 90 || mileageKmpl < 5;
}

export interface FuelSummary {
  fillUpsCount: number;
  mileageSamplesCount: number;
  totalDistanceKm: number;
  totalAmount: number;
  totalLiters: number;
  avgMileageKmpl: number | null;
  latestMileageKmpl: number | null;
  bestMileageKmpl: number | null;
  avgCostPerKm: number | null;
  latestPricePerLiter: number | null;
  lastOdometerKm: number | null;
}

export function normalizeVehicleName(vehicle?: string | null): string {
  const clean = (vehicle ?? '').trim();
  return clean || DEFAULT_VEHICLE_NAME;
}

export function getUniqueVehicles(logs: FuelLogEntry[]): string[] {
  const map = new Map<string, string>();
  logs.forEach((log) => {
    const clean = normalizeVehicleName(log.vehicle);
    const key = clean.toLowerCase();
    if (!map.has(key)) map.set(key, clean);
  });
  return Array.from(map.values()).sort((a, b) => a.localeCompare(b));
}

export function roundTo(value: number, decimals: number = 2): number {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

/**
 * Calculates distance covered, fuel average (km/L), cost per km, and petrol rate
 * independently per vehicle using chronological odometer readings.
 * Returned newest-first for display.
 */
export function computeFuelHistory(
  logs: FuelLogEntry[],
  vehicleFilter: string = 'all'
): ComputedFuelEntry[] {
  const filterKey = vehicleFilter === 'all' ? 'all' : normalizeVehicleName(vehicleFilter).toLowerCase();
  const filtered =
    filterKey === 'all'
      ? logs
      : logs.filter((l) => normalizeVehicleName(l.vehicle).toLowerCase() === filterKey);

  // Group chronologically per vehicle (case-insensitive) so 'Shine' and 'shine' match cleanly
  const byVehicle = new Map<string, { displayName: string; list: FuelLogEntry[] }>();
  for (const log of filtered) {
    const v = normalizeVehicleName(log.vehicle);
    const key = v.toLowerCase();
    const group = byVehicle.get(key) ?? { displayName: v, list: [] };
    group.list.push({ ...log, vehicle: group.displayName });
    byVehicle.set(key, group);
  }

  const computed: ComputedFuelEntry[] = [];

  for (const { list } of byVehicle.values()) {
    list.sort((a, b) => {
      if (a.date !== b.date) return a.date.localeCompare(b.date);
      if (a.odometerKm !== b.odometerKm) return a.odometerKm - b.odometerKm;
      return a.createdAt.localeCompare(b.createdAt);
    });

    for (let i = 0; i < list.length; i += 1) {
      const entry = list[i];
      const prev = i > 0 ? list[i - 1] : null;
      const computedPricePerLiter =
        entry.liters > 0 && entry.amount > 0 ? roundTo(entry.amount / entry.liters, 2) : 0;

      if (!prev || entry.isResetBaseline) {
        computed.push({
          ...entry,
          distanceKm: null,
          mileageKmpl: null,
          costPerKm: null,
          computedPricePerLiter,
          isBaseline: true,
          isSuspiciousMileage: false,
        });
        continue;
      }

      const distanceRaw = entry.odometerKm - prev.odometerKm;
      const validDistance = Number.isFinite(distanceRaw) && distanceRaw > 0;
      const distanceKm = validDistance ? roundTo(distanceRaw, 1) : null;
      const mileageKmpl =
        validDistance && entry.liters > 0 ? roundTo(distanceRaw / entry.liters, 2) : null;
      const costPerKm =
        validDistance && entry.amount > 0 ? roundTo(entry.amount / distanceRaw, 2) : null;

      computed.push({
        ...entry,
        distanceKm,
        mileageKmpl,
        costPerKm,
        computedPricePerLiter,
        isBaseline: false,
        isSuspiciousMileage: isSuspiciousFuelMileage(mileageKmpl),
      });
    }
  }

  return computed.sort((a, b) => {
    if (a.date !== b.date) return b.date.localeCompare(a.date);
    if (a.odometerKm !== b.odometerKm) return b.odometerKm - a.odometerKm;
    return b.createdAt.localeCompare(a.createdAt);
  });
}

export function calculateFuelSummary(entries: ComputedFuelEntry[]): FuelSummary {
  if (entries.length === 0) {
    return {
      fillUpsCount: 0,
      mileageSamplesCount: 0,
      totalDistanceKm: 0,
      totalAmount: 0,
      totalLiters: 0,
      avgMileageKmpl: null,
      latestMileageKmpl: null,
      bestMileageKmpl: null,
      avgCostPerKm: null,
      latestPricePerLiter: null,
      lastOdometerKm: null,
    };
  }

  let totalDistanceKm = 0;
  let totalLitersForDistance = 0;
  let totalAmountForDistance = 0;
  let totalAmount = 0;
  let totalLiters = 0;
  let bestMileageKmpl: number | null = null;
  let mileageSamplesCount = 0;
  let latestMileageKmpl: number | null = null;
  let lastOdometerKm: number | null = null;

  for (const e of entries) {
    totalAmount += Number.isFinite(e.amount) ? Math.max(0, e.amount) : 0;
    totalLiters += Number.isFinite(e.liters) ? Math.max(0, e.liters) : 0;

    if (lastOdometerKm === null || e.odometerKm > lastOdometerKm) {
      lastOdometerKm = e.odometerKm;
    }

    if (e.distanceKm !== null && e.distanceKm > 0 && e.liters > 0) {
      totalDistanceKm += e.distanceKm;
      totalLitersForDistance += e.liters;
      totalAmountForDistance += Math.max(0, e.amount);
      mileageSamplesCount += 1;

      if (latestMileageKmpl === null && e.mileageKmpl !== null) {
        latestMileageKmpl = e.mileageKmpl;
      }
      if (e.mileageKmpl !== null && (bestMileageKmpl === null || e.mileageKmpl > bestMileageKmpl)) {
        bestMileageKmpl = e.mileageKmpl;
      }
    }
  }

  const avgMileageKmpl =
    totalLitersForDistance > 0 ? roundTo(totalDistanceKm / totalLitersForDistance, 2) : null;
  const avgCostPerKm =
    totalDistanceKm > 0 ? roundTo(totalAmountForDistance / totalDistanceKm, 2) : null;
  const latestPricePerLiter =
    entries[0].computedPricePerLiter > 0 ? entries[0].computedPricePerLiter : null;

  return {
    fillUpsCount: entries.length,
    mileageSamplesCount,
    totalDistanceKm: roundTo(totalDistanceKm, 1),
    totalAmount: roundTo(totalAmount, 2),
    totalLiters: roundTo(totalLiters, 2),
    avgMileageKmpl,
    latestMileageKmpl,
    bestMileageKmpl,
    avgCostPerKm,
    latestPricePerLiter,
    lastOdometerKm,
  };
}

function escapeCsvCell(value: string): string {
  const str = String(value ?? '');
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function fuelLogsToCsv(entries: ComputedFuelEntry[]): string {
  const headers = [
    'Date',
    'Vehicle',
    'Odometer (km)',
    'Distance (km)',
    'Amount',
    'Litres',
    'Rate (/L)',
    'Average (km/L)',
    'Cost/km',
    'Notes',
  ];

  const rows = entries.map((e) =>
    [
      escapeCsvCell(e.date),
      escapeCsvCell(e.vehicle),
      escapeCsvCell(String(e.odometerKm)),
      escapeCsvCell(e.distanceKm !== null ? String(e.distanceKm) : ''),
      escapeCsvCell(String(e.amount)),
      escapeCsvCell(String(e.liters)),
      escapeCsvCell(e.computedPricePerLiter > 0 ? String(e.computedPricePerLiter) : ''),
      escapeCsvCell(e.mileageKmpl !== null ? String(e.mileageKmpl) : 'Baseline'),
      escapeCsvCell(e.costPerKm !== null ? String(e.costPerKm) : ''),
      escapeCsvCell(e.notes ?? ''),
    ].join(',')
  );

  return [headers.join(','), ...rows].join('\n');
}

export function downloadFuelLogsCsv(entries: ComputedFuelEntry[]): void {
  const csv = fuelLogsToCsv(entries);
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `myspace-fuel-logs-${getTodayKey()}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
