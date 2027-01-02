import type { FuelLogEntry } from '../types/workspace';
import { getTodayKey } from './storage';

export const DEFAULT_VEHICLE_NAME = 'My Vehicle';

export interface ComputedFuelEntry extends FuelLogEntry {
  distanceKm: number | null;
  endOdometerKm: number | null;
  mileageKmpl: number | null;
  costPerKm: number | null;
  computedPricePerLiter: number;
  isBaseline: boolean;
  isPending: boolean;
  isSkipped: boolean;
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
 * Reserve-to-Reserve fuel calculation:
 * Each fill-up's petrol (`entry.liters`, `entry.amount`) powers the distance
 * from `entry.odometerKm` until the NEXT fill-up (`next.odometerKm`).
 * The latest fill-up stays `isPending: true` until the next KM reading is logged.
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
      const next = i < list.length - 1 ? list[i + 1] : null;
      const computedPricePerLiter =
        entry.liters > 0 && entry.amount > 0 ? roundTo(entry.amount / entry.liters, 2) : 0;

      // Latest fill-up: currently in tank, waiting for next KM reading
      if (!next) {
        computed.push({
          ...entry,
          distanceKm: null,
          endOdometerKm: null,
          mileageKmpl: null,
          costPerKm: null,
          computedPricePerLiter,
          isBaseline: true,
          isPending: true,
          isSkipped: false,
          isSuspiciousMileage: false,
        });
        continue;
      }

      // If the NEXT entry was marked as "Missed previous fill-up", this fill-up's mileage can't be computed accurately
      if (next.isResetBaseline) {
        computed.push({
          ...entry,
          distanceKm: null,
          endOdometerKm: null,
          mileageKmpl: null,
          costPerKm: null,
          computedPricePerLiter,
          isBaseline: true,
          isPending: false,
          isSkipped: true,
          isSuspiciousMileage: false,
        });
        continue;
      }

      const distanceRaw = next.odometerKm - entry.odometerKm;
      const validDistance = Number.isFinite(distanceRaw) && distanceRaw > 0;
      const distanceKm = validDistance ? roundTo(distanceRaw, 1) : null;
      const mileageKmpl =
        validDistance && entry.liters > 0 ? roundTo(distanceRaw / entry.liters, 2) : null;
      const costPerKm =
        validDistance && entry.amount > 0 ? roundTo(entry.amount / distanceRaw, 2) : null;

      computed.push({
        ...entry,
        distanceKm,
        endOdometerKm: validDistance ? next.odometerKm : null,
        mileageKmpl,
        costPerKm,
        computedPricePerLiter,
        isBaseline: false,
        isPending: false,
        isSkipped: false,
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
      escapeCsvCell(e.mileageKmpl !== null ? String(e.mileageKmpl) : e.isPending ? 'Pending Avg' : 'Skipped'),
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
