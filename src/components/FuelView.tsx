import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Award,
  Banknote,
  Calculator,
  Download,
  Droplet,
  Edit3,
  Fuel,
  Gauge,
  Landmark,
  Plus,
  Route,
  Trash2,
  TrendingUp,
} from 'lucide-react';
import type { FuelLogEntry, PaymentMode } from '../types/workspace';
import {
  DEFAULT_VEHICLE_NAME,
  calculateFuelSummary,
  computeFuelHistory,
  downloadFuelLogsCsv,
  getUniqueVehicles,
  isSuspiciousFuelMileage,
  normalizeVehicleName,
  roundTo,
} from '../lib/fuel';
import { formatCurrency } from '../lib/finance';
import { getTodayKey } from '../lib/storage';
import { Modal } from './Modal';

export interface FuelLogInput {
  id?: string;
  vehicle: string;
  date: string;
  odometerKm: number;
  amount: number;
  liters: number;
  notes: string;
  isResetBaseline?: boolean;
  logToFinance?: boolean;
  paymentMode?: PaymentMode;
}

interface FuelViewProps {
  fuelLogs: FuelLogEntry[];
  currency: string;
  onSaveFuelLog: (input: FuelLogInput) => void;
  onDeleteFuelLog: (logId: string) => void;
}

export const FuelView: React.FC<FuelViewProps> = ({
  fuelLogs,
  currency,
  onSaveFuelLog,
  onDeleteFuelLog,
}) => {
  const todayKey = getTodayKey();
  const vehicles = useMemo(() => getUniqueVehicles(fuelLogs), [fuelLogs]);
  const [selectedVehicle, setSelectedVehicle] = useState<string>('all');

  const computedHistory = useMemo(
    () => computeFuelHistory(fuelLogs, selectedVehicle),
    [fuelLogs, selectedVehicle]
  );
  const summary = useMemo(() => calculateFuelSummary(computedHistory), [computedHistory]);

  // Top card mode: 'quick' saves directly using last recorded KM; 'calc' is test-only (no save)
  const [topCardMode, setTopCardMode] = useState<'quick' | 'calc'>('quick');
  const [calcPrevKm, setCalcPrevKm] = useState('');
  const [calcNewKm, setCalcNewKm] = useState('');
  const [calcAmount, setCalcAmount] = useState('');
  const [calcLiters, setCalcLiters] = useState('');
  const [quickResetBaseline, setQuickResetBaseline] = useState(false);

  // Add/Edit modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formVehicle, setFormVehicle] = useState(DEFAULT_VEHICLE_NAME);
  const [formDate, setFormDate] = useState(todayKey);
  const [formOdo, setFormOdo] = useState('');
  const [formAmount, setFormAmount] = useState('');
  const [formLiters, setFormLiters] = useState('');
  const [formNotes, setFormNotes] = useState('');
  const [formResetBaseline, setFormResetBaseline] = useState(false);
  const [formLogToFinance, setFormLogToFinance] = useState(false);
  const [formPaymentMode, setFormPaymentMode] = useState<PaymentMode>('online');
  const [formError, setFormError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<FuelLogEntry | null>(null);

  const [quickVehicle, setQuickVehicle] = useState('');
  const [quickDate, setQuickDate] = useState(todayKey);
  const [quickNotes, setQuickNotes] = useState('');
  const [quickLogToFinance, setQuickLogToFinance] = useState(false);
  const [quickPaymentMode, setQuickPaymentMode] = useState<PaymentMode>('online');
  const [quickError, setQuickError] = useState<string | null>(null);

  const effectiveDefaultVehicle =
    selectedVehicle !== 'all'
      ? selectedVehicle
      : vehicles[0] ?? DEFAULT_VEHICLE_NAME;
  const activeQuickVehicle = quickVehicle.trim() ? quickVehicle : effectiveDefaultVehicle;

  const lastEntryForQuickVehicle = useMemo(() => {
    const target = normalizeVehicleName(activeQuickVehicle);
    const hist = computeFuelHistory(fuelLogs, target);
    return hist.length > 0 ? hist[0] : null;
  }, [fuelLogs, activeQuickVehicle]);
  const lastOdoForQuickVehicle = lastEntryForQuickVehicle?.odometerKm ?? null;

  const lastEntryForFormVehicle = useMemo(() => {
    const target = normalizeVehicleName(formVehicle);
    const hist = computeFuelHistory(fuelLogs, target).filter((e) => e.id !== editingId);
    return hist.length > 0 ? hist[0] : null;
  }, [fuelLogs, formVehicle, editingId]);
  const lastOdoForFormVehicle = lastEntryForFormVehicle?.odometerKm ?? null;

  // Live calculator numbers
  // In 'quick' (Add Entry) mode: Reserve-to-Reserve preview calculates the PREVIOUS fill-up's average
  // using (newKM - prevKM) ÷ prev.liters. In 'calc' mode: direct (newKM - prevKM) ÷ entered litres.
  const effectiveCalcPrev =
    topCardMode === 'calc'
      ? Number(calcPrevKm)
      : lastOdoForQuickVehicle !== null
        ? lastOdoForQuickVehicle
        : NaN;
  const calcNewVal = Number(calcNewKm);
  const calcAmountVal = Number(calcAmount);
  const calcLitersVal = Number(calcLiters);
  const calcDistance =
    !(topCardMode === 'quick' && quickResetBaseline) &&
    Number.isFinite(effectiveCalcPrev) &&
    Number.isFinite(calcNewVal) &&
    calcNewVal > effectiveCalcPrev
      ? roundTo(calcNewVal - effectiveCalcPrev, 1)
      : null;
  const litersForCalcAvg =
    topCardMode === 'quick'
      ? lastEntryForQuickVehicle?.liters ?? NaN
      : calcLitersVal;
  const amountForCalcCost =
    topCardMode === 'quick'
      ? lastEntryForQuickVehicle?.amount ?? NaN
      : calcAmountVal;
  const calcAvg =
    calcDistance !== null && Number.isFinite(litersForCalcAvg) && litersForCalcAvg > 0
      ? roundTo(calcDistance / litersForCalcAvg, 2)
      : null;
  const calcSuspicious = isSuspiciousFuelMileage(calcAvg);
  const calcRate =
    Number.isFinite(calcAmountVal) && calcAmountVal > 0 && Number.isFinite(calcLitersVal) && calcLitersVal > 0
      ? roundTo(calcAmountVal / calcLitersVal, 2)
      : null;
  const calcCostPerKm =
    calcDistance !== null && calcDistance > 0 && Number.isFinite(amountForCalcCost) && amountForCalcCost > 0
      ? roundTo(amountForCalcCost / calcDistance, 2)
      : null;

  // Live preview inside modal
  const modalOdoVal = Number(formOdo);
  const modalAmountVal = Number(formAmount);
  const modalLitersVal = Number(formLiters);
  const modalRate =
    Number.isFinite(modalAmountVal) && modalAmountVal > 0 && Number.isFinite(modalLitersVal) && modalLitersVal > 0
      ? roundTo(modalAmountVal / modalLitersVal, 2)
      : null;
  const modalDistance =
    !formResetBaseline &&
    !editingId &&
    lastOdoForFormVehicle !== null &&
    Number.isFinite(modalOdoVal) &&
    modalOdoVal > lastOdoForFormVehicle
      ? roundTo(modalOdoVal - lastOdoForFormVehicle, 1)
      : null;
  const modalPrevLiters = lastEntryForFormVehicle?.liters ?? NaN;
  const modalAvg =
    modalDistance !== null && Number.isFinite(modalPrevLiters) && modalPrevLiters > 0
      ? roundTo(modalDistance / modalPrevLiters, 2)
      : null;
  const modalSuspicious = isSuspiciousFuelMileage(modalAvg);

  const openEditModal = (entry: FuelLogEntry) => {
    setEditingId(entry.id);
    setFormVehicle(normalizeVehicleName(entry.vehicle));
    setFormDate(entry.date);
    setFormOdo(String(entry.odometerKm));
    setFormAmount(String(entry.amount));
    setFormLiters(String(entry.liters));
    setFormNotes(entry.notes ?? '');
    setFormResetBaseline(Boolean(entry.isResetBaseline));
    setFormLogToFinance(false);
    setFormError(null);
    setModalOpen(true);
  };

  const handleQuickSave = () => {
    setQuickError(null);
    if (!Number.isFinite(calcNewVal) || calcNewVal <= 0) {
      setQuickError('Enter a valid odometer KM reading greater than 0.');
      return;
    }
    if (!Number.isFinite(calcAmountVal) || calcAmountVal <= 0) {
      setQuickError('Enter a valid petrol amount greater than 0.');
      return;
    }
    if (!Number.isFinite(calcLitersVal) || calcLitersVal <= 0) {
      setQuickError('Enter valid litres filled greater than 0.');
      return;
    }
    onSaveFuelLog({
      vehicle: normalizeVehicleName(activeQuickVehicle),
      date: quickDate || todayKey,
      odometerKm: calcNewVal,
      amount: calcAmountVal,
      liters: calcLitersVal,
      isResetBaseline: quickResetBaseline,
      notes: quickNotes.trim(),
      logToFinance: quickLogToFinance,
      paymentMode: quickPaymentMode,
    });
    setCalcNewKm('');
    setCalcAmount('');
    setCalcLiters('');
    setQuickNotes('');
    setQuickResetBaseline(false);
    setQuickLogToFinance(false);
  };

  const handleSubmitModal = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const odometerKm = Number(formOdo);
    const amount = Number(formAmount);
    const liters = Number(formLiters);
    if (!Number.isFinite(odometerKm) || odometerKm <= 0) {
      setFormError('Enter a valid odometer KM reading greater than 0.');
      return;
    }
    if (!Number.isFinite(amount) || amount <= 0) {
      setFormError('Enter a valid petrol amount greater than 0.');
      return;
    }
    if (!Number.isFinite(liters) || liters <= 0) {
      setFormError('Enter valid litres filled greater than 0.');
      return;
    }
    if (!formDate) {
      setFormError('Date is required.');
      return;
    }
    onSaveFuelLog({
      id: editingId ?? undefined,
      vehicle: normalizeVehicleName(formVehicle),
      date: formDate,
      odometerKm,
      amount,
      liters,
      isResetBaseline: formResetBaseline,
      notes: formNotes.trim(),
      logToFinance: !editingId && formLogToFinance,
      paymentMode: formPaymentMode,
    });
    setModalOpen(false);
  };

  // Chronological points for SVG Mileage Trend Chart
  const chartPoints = useMemo(
    () =>
      [...computedHistory]
        .reverse()
        .filter((e) => e.mileageKmpl !== null && e.mileageKmpl > 0)
        .slice(-12),
    [computedHistory]
  );
  const maxChartMileage = useMemo(() => {
    const maxVal = chartPoints.reduce((m, p) => Math.max(m, p.mileageKmpl ?? 0), 0);
    return maxVal > 0 ? Math.ceil(maxVal * 1.15) : 60;
  }, [chartPoints]);

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            Fuel &amp; Mileage
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Track your petrol fill-ups, vehicle odometer KM, and real average (km/L) history.
          </p>
        </div>

        <button
          type="button"
          onClick={() => downloadFuelLogsCsv(computedHistory)}
          disabled={computedHistory.length === 0}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-45 self-start sm:self-auto"
        >
          <Download className="w-4 h-4" />
          <span>Export CSV</span>
        </button>
      </div>

      {/* Vehicle Filter Pills (shown when 1+ vehicles exist) */}
      {vehicles.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSelectedVehicle('all')}
            className={`px-3 py-1.5 rounded-full text-xs font-medium transition-colors ${
              selectedVehicle === 'all'
                ? 'accent-bg text-white'
                : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
            }`}
          >
            All Vehicles ({fuelLogs.length})
          </button>
          {vehicles.map((v) => {
            const count = fuelLogs.filter(
              (l) => normalizeVehicleName(l.vehicle).toLowerCase() === v.toLowerCase()
            ).length;
            return (
              <button
                key={v}
                type="button"
                onClick={() => setSelectedVehicle(v)}
                className={`px-3 py-1.5 rounded-full text-xs font-medium transition-colors ${
                  selectedVehicle === v
                    ? 'accent-bg text-white'
                    : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
                }`}
              >
                {v} ({count})
              </button>
            );
          })}
        </div>
      )}

      {/* Single Unified Entry Form / Calculator-Only Card */}
      <section className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="flex items-center gap-2">
            <span className="w-7 h-7 rounded-lg accent-soft-bg accent-text flex items-center justify-center shrink-0">
              {topCardMode === 'quick' ? <Fuel className="w-4 h-4" /> : <Calculator className="w-4 h-4" />}
            </span>
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {topCardMode === 'quick' ? 'Add Petrol Entry' : 'Calculator Only (No Save)'}
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {topCardMode === 'quick'
                  ? 'Logs today’s fill-up (pending avg) and calculates your previous fill-up’s exact km/L automatically.'
                  : 'Test average (km/L) without saving anything to your history.'}
              </p>
            </div>
          </div>

          <div className="inline-flex items-center gap-0.5 p-0.5 rounded-xl bg-slate-100 dark:bg-slate-800 self-start sm:self-auto">
            <button
              type="button"
              onClick={() => setTopCardMode('quick')}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                topCardMode === 'quick'
                  ? 'accent-bg text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              Add Entry
            </button>
            <button
              type="button"
              onClick={() => setTopCardMode('calc')}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                topCardMode === 'calc'
                  ? 'accent-bg text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              Calculator Only
            </button>
          </div>
        </div>

        {topCardMode === 'quick' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            <div>
              <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                Vehicle
              </label>
              <input
                type="text"
                list="fuel-vehicles-list"
                aria-label="Vehicle name"
                value={quickVehicle}
                onChange={(e) => setQuickVehicle(e.target.value)}
                placeholder={effectiveDefaultVehicle}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/60 text-sm accent-ring"
              />
              <datalist id="fuel-vehicles-list">
                {vehicles.map((v) => (
                  <option key={v} value={v} />
                ))}
                <option value="Shine" />
                <option value="Bike" />
                <option value="Activa" />
                <option value="Car" />
              </datalist>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                Date
              </label>
              <input
                type="date"
                aria-label="Fill-up date"
                value={quickDate}
                onChange={(e) => setQuickDate(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/60 text-sm accent-ring"
              />
            </div>
            <div className="sm:col-span-2 lg:col-span-1">
              <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                Notes (Optional)
              </label>
              <input
                type="text"
                aria-label="Fuel notes"
                value={quickNotes}
                onChange={(e) => setQuickNotes(e.target.value)}
                placeholder="Pump name, highway/city..."
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/60 text-sm accent-ring"
              />
            </div>
          </div>
        )}

        <div className={`grid grid-cols-1 ${topCardMode === 'calc' ? 'sm:grid-cols-2 lg:grid-cols-4' : 'sm:grid-cols-3'} gap-3`}>
          {topCardMode === 'calc' && (
            <div>
              <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                Last KM
              </label>
              <input
                type="number"
                step="0.1"
                aria-label="Last KM"
                value={calcPrevKm}
                onChange={(e) => setCalcPrevKm(e.target.value)}
                placeholder={summary.lastOdometerKm !== null ? String(summary.lastOdometerKm) : 'e.g., 13610'}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/60 text-sm font-semibold tabular-nums accent-ring"
              />
            </div>
          )}
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Current / New KM
              </label>
              {topCardMode === 'quick' && lastOdoForQuickVehicle !== null && (
                <span className="text-[10px] text-slate-400">
                  Last: {lastOdoForQuickVehicle.toLocaleString()} km
                </span>
              )}
            </div>
            <input
              type="number"
              step="0.1"
              aria-label="Current KM"
              value={calcNewKm}
              onChange={(e) => setCalcNewKm(e.target.value)}
              placeholder="e.g., 14580"
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/60 text-sm font-semibold tabular-nums accent-ring"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
              Amount ({currency})
            </label>
            <input
              type="number"
              step="0.01"
              aria-label="Petrol amount"
              value={calcAmount}
              onChange={(e) => setCalcAmount(e.target.value)}
              placeholder="e.g., 520"
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/60 text-sm font-semibold tabular-nums accent-ring"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
              Litres (L)
            </label>
            <input
              type="number"
              step="0.01"
              aria-label="Petrol litres"
              value={calcLiters}
              onChange={(e) => setCalcLiters(e.target.value)}
              placeholder="e.g., 4.86"
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/60 text-sm font-semibold tabular-nums accent-ring"
            />
          </div>
        </div>

        {topCardMode === 'quick' && (
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
            {lastOdoForQuickVehicle !== null && (
              <label className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={quickResetBaseline}
                  onChange={(e) => setQuickResetBaseline(e.target.checked)}
                  className="rounded border-slate-300"
                />
                <span>Missed previous fill-up (New Starting KM)</span>
              </label>
            )}
            <label className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={quickLogToFinance}
                onChange={(e) => setQuickLogToFinance(e.target.checked)}
                className="rounded border-slate-300"
              />
              <span>Also add to Finance Expense</span>
            </label>
            {quickLogToFinance && (
              <div className="inline-flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setQuickPaymentMode('online')}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-medium ${
                    quickPaymentMode === 'online'
                      ? 'border-sky-500 bg-sky-50 text-sky-700 dark:bg-sky-500/20 dark:text-sky-300'
                      : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  <Landmark className="w-3 h-3" />
                  <span>Bank</span>
                </button>
                <button
                  type="button"
                  onClick={() => setQuickPaymentMode('cash')}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-medium ${
                    quickPaymentMode === 'cash'
                      ? 'border-emerald-500 bg-emerald-50 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300'
                      : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  <Banknote className="w-3 h-3" />
                  <span>Cash</span>
                </button>
              </div>
            )}
          </div>
        )}

        {quickError && (
          <div className="rounded-xl bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/30 px-3.5 py-2 text-xs text-rose-700 dark:text-rose-300">
            {quickError}
          </div>
        )}

        {calcSuspicious && calcAvg !== null && (
          <div className="rounded-xl border border-amber-200 dark:border-amber-500/30 bg-amber-50/90 dark:bg-amber-500/10 px-3.5 py-2 flex items-center gap-2 text-xs text-amber-800 dark:text-amber-200">
            <AlertTriangle className="w-4 h-4 shrink-0 text-amber-600 dark:text-amber-400" />
            <span>
              <strong>{calcAvg} km/L</strong> looks unusual — check your KM reading, or tick{' '}
              <strong>Missed previous fill-up</strong> if you skipped logging a fill-up in between.
            </span>
          </div>
        )}

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/70 dark:border-slate-700/70 px-4 py-3">
          <div className="flex flex-wrap items-center gap-4 text-xs sm:text-sm">
            <div>
              <span className="text-slate-500 dark:text-slate-400">
                {topCardMode === 'quick' ? 'Prev Avg: ' : 'Average: '}
              </span>
              <span
                className={`font-bold tabular-nums ${
                  calcSuspicious
                    ? 'text-amber-600 dark:text-amber-400'
                    : 'text-emerald-600 dark:text-emerald-400'
                }`}
              >
                {calcAvg !== null ? `${calcAvg} km/L` : '—'}
              </span>
            </div>
            <div>
              <span className="text-slate-500 dark:text-slate-400">Distance: </span>
              <span className="font-semibold text-slate-800 dark:text-slate-100 tabular-nums">
                {calcDistance !== null ? `${calcDistance} km` : '—'}
              </span>
            </div>
            <div>
              <span className="text-slate-500 dark:text-slate-400">
                {topCardMode === 'quick' ? 'New Rate: ' : 'Rate: '}
              </span>
              <span className="font-semibold text-slate-800 dark:text-slate-100 tabular-nums">
                {calcRate !== null ? `${formatCurrency(calcRate, currency)}/L` : '—'}
              </span>
            </div>
            <div>
              <span className="text-slate-500 dark:text-slate-400">
                {topCardMode === 'quick' ? 'Prev Cost/km: ' : 'Cost/km: '}
              </span>
              <span className="font-semibold text-slate-800 dark:text-slate-100 tabular-nums">
                {calcCostPerKm !== null ? `${formatCurrency(calcCostPerKm, currency)}/km` : '—'}
              </span>
            </div>
          </div>

          {topCardMode === 'quick' ? (
            <button
              type="button"
              onClick={handleQuickSave}
              disabled={!calcNewKm || !calcAmount || !calcLiters}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl accent-bg text-white text-xs sm:text-sm font-medium disabled:opacity-45 shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>Save Entry</span>
            </button>
          ) : (
            <span className="text-[11px] font-medium text-slate-400 shrink-0">
              Preview only • Not saved
            </span>
          )}
        </div>
      </section>

      {/* Summary KPI Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="rounded-2xl border border-emerald-200/70 dark:border-emerald-500/20 bg-gradient-to-br from-emerald-50/60 via-white to-white dark:from-emerald-500/[0.08] dark:via-slate-900 dark:to-slate-900 p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-300 mb-1.5">
            <span>Overall Average</span>
            <Gauge className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
          </div>
          <div className="text-2xl font-bold tabular-nums text-emerald-700 dark:text-emerald-300">
            {summary.avgMileageKmpl !== null ? `${summary.avgMileageKmpl} km/L` : '—'}
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
            {summary.mileageSamplesCount > 0
              ? `${summary.mileageSamplesCount} mileage ${summary.mileageSamplesCount === 1 ? 'sample' : 'samples'}`
              : 'Add 1 more fill-up to calculate'}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-300 mb-1.5">
            <span>Latest Avg</span>
            <Award className="w-4 h-4 accent-text" />
          </div>
          <div className="text-2xl font-bold tabular-nums text-slate-900 dark:text-slate-100">
            {summary.latestMileageKmpl !== null ? `${summary.latestMileageKmpl} km/L` : '—'}
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
            Best: {summary.bestMileageKmpl !== null ? `${summary.bestMileageKmpl} km/L` : '—'}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-300 mb-1.5">
            <span>Running Cost</span>
            <Droplet className="w-4 h-4 text-sky-500" />
          </div>
          <div className="text-2xl font-bold tabular-nums text-slate-900 dark:text-slate-100">
            {summary.avgCostPerKm !== null ? `${formatCurrency(summary.avgCostPerKm, currency)}/km` : '—'}
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
            Last rate: {summary.latestPricePerLiter !== null ? `${formatCurrency(summary.latestPricePerLiter, currency)}/L` : '—'}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-300 mb-1.5">
            <span>Total Tracked</span>
            <Route className="w-4 h-4 text-amber-500" />
          </div>
          <div className="text-2xl font-bold tabular-nums text-slate-900 dark:text-slate-100 truncate">
            {formatCurrency(summary.totalAmount, currency)}
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 truncate">
            {summary.totalDistanceKm.toLocaleString()} km • {summary.totalLiters} L
          </div>
        </div>
      </section>

      {/* Mileage Trend Chart */}
      {chartPoints.length >= 2 && (
        <section className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <TrendingUp className="w-4 h-4 accent-text" />
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Average Trend (km/L)
              </h2>
            </div>
            {summary.avgMileageKmpl !== null && (
              <span className="text-xs text-slate-500 dark:text-slate-400">
                Overall avg: <strong className="text-emerald-600 dark:text-emerald-400">{summary.avgMileageKmpl} km/L</strong>
              </span>
            )}
          </div>
          <div className="w-full overflow-x-auto">
            <svg viewBox="0 0 520 170" className="w-full h-44 min-w-[340px]" role="img" aria-label="Fuel average trend chart">
              <line x1="42" y1="20" x2="500" y2="20" stroke="currentColor" className="text-slate-100 dark:text-slate-800" strokeDasharray="3 3" />
              <line x1="42" y1="136" x2="500" y2="136" stroke="currentColor" className="text-slate-200 dark:text-slate-700" />
              <text x="36" y="24" textAnchor="end" fontSize="9.5" className="fill-current text-slate-400">
                {maxChartMileage}
              </text>
              <text x="36" y="139" textAnchor="end" fontSize="9.5" className="fill-current text-slate-400">
                0
              </text>

              {summary.avgMileageKmpl !== null && (
                <line
                  x1="42"
                  x2="500"
                  y1={136 - (summary.avgMileageKmpl / maxChartMileage) * 114}
                  y2={136 - (summary.avgMileageKmpl / maxChartMileage) * 114}
                  stroke="#10b981"
                  strokeWidth="1.5"
                  strokeDasharray="4 4"
                />
              )}

              {chartPoints.map((pt, idx) => {
                const plotWidth = 458;
                const slot = plotWidth / chartPoints.length;
                const barW = Math.min(28, Math.max(12, slot * 0.55));
                const x = 42 + idx * slot + (slot - barW) / 2;
                const val = pt.mileageKmpl ?? 0;
                const h = Math.max(6, (val / maxChartMileage) * 114);
                const aboveAvg = summary.avgMileageKmpl === null || val >= summary.avgMileageKmpl;
                return (
                  <g key={pt.id}>
                    <rect
                      x={x}
                      y={136 - h}
                      width={barW}
                      height={h}
                      rx="5"
                      className={aboveAvg ? 'fill-emerald-500' : 'fill-amber-500'}
                    >
                      <title>{`${pt.date} (${pt.vehicle}): ${val} km/L (${pt.distanceKm} km / ${pt.liters} L)`}</title>
                    </rect>
                    <text
                      x={x + barW / 2}
                      y={136 - h - 5}
                      textAnchor="middle"
                      fontSize="9"
                      className="fill-current text-slate-600 dark:text-slate-300 font-semibold"
                    >
                      {val.toFixed(1)}
                    </text>
                    <text
                      x={x + barW / 2}
                      y="153"
                      textAnchor="middle"
                      fontSize="9"
                      className="fill-current text-slate-400"
                    >
                      {pt.date.slice(5)}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
        </section>
      )}

      {/* History List */}
      <section className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Fuel className="w-4 h-4 accent-text" />
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Petrol Fill-Up History ({computedHistory.length})
            </h2>
          </div>
        </div>

        {computedHistory.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-800 py-10 px-4 text-center space-y-2">
            <Fuel className="w-8 h-8 mx-auto text-slate-400" />
            <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
              No petrol fill-ups saved yet.
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
              Add your first odometer KM reading above as a baseline. From the next fill-up onward, MySpace OS automatically calculates your exact average (km/L) and cost per km!
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {computedHistory.map((entry) => {
              const isAboveAvg =
                entry.mileageKmpl !== null &&
                summary.avgMileageKmpl !== null &&
                entry.mileageKmpl >= summary.avgMileageKmpl;

              return (
                <div
                  key={entry.id}
                  className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm font-bold tabular-nums text-slate-900 dark:text-slate-100">
                        {entry.odometerKm.toLocaleString()} km
                      </span>
                      {entry.distanceKm !== null && (
                        <span className="px-2 py-0.5 rounded-md text-[10px] font-semibold bg-sky-100 text-sky-700 dark:bg-sky-500/20 dark:text-sky-300 tabular-nums">
                          +{entry.distanceKm} km{entry.endOdometerKm !== null ? ` → ${entry.endOdometerKm.toLocaleString()} km` : ''}
                        </span>
                      )}
                      {entry.mileageKmpl !== null ? (
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold tabular-nums ${
                            entry.isSuspiciousMileage
                              ? 'bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300'
                              : isAboveAvg
                                ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300'
                                : 'bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300'
                          }`}
                        >
                          {entry.isSuspiciousMileage && <AlertTriangle className="w-3 h-3" />}
                          {entry.mileageKmpl} km/L
                        </span>
                      ) : (
                        <span
                          className={`px-2 py-0.5 rounded-md text-[10px] font-semibold ${
                            entry.isPending
                              ? 'bg-indigo-100 text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-300'
                              : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'
                          }`}
                        >
                          {entry.isPending
                            ? 'Pending Avg'
                            : entry.isSkipped
                              ? 'Skipped (Missed Next)'
                              : 'Check KM'}
                        </span>
                      )}
                      <span className="px-2 py-0.5 rounded-md text-[10px] font-medium bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                        {entry.vehicle}
                      </span>
                      <span className="text-[11px] text-slate-400">{entry.date}</span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                      <span className="font-semibold text-slate-700 dark:text-slate-200">
                        {formatCurrency(entry.amount, currency)}
                      </span>
                      <span>•</span>
                      <span>{entry.liters} L</span>
                      {entry.computedPricePerLiter > 0 && (
                        <>
                          <span>•</span>
                          <span>{formatCurrency(entry.computedPricePerLiter, currency)}/L</span>
                        </>
                      )}
                      {entry.costPerKm !== null && (
                        <>
                          <span>•</span>
                          <span>{formatCurrency(entry.costPerKm, currency)}/km</span>
                        </>
                      )}
                    </div>
                    {entry.isPending && (
                      <p className="text-[11px] text-indigo-600 dark:text-indigo-400">
                        Running on this {entry.liters} L — next fill-up KM nakho etle aa petrol ni exact avg (km/L) mali jashe.
                      </p>
                    )}
                    {!entry.isBaseline && entry.distanceKm === null && (
                      <p className="text-[11px] text-amber-700 dark:text-amber-300 flex items-center gap-1">
                        <AlertTriangle className="w-3 h-3 shrink-0" />
                        <span>Odometer KM must be higher than the previous entry to calculate average.</span>
                      </p>
                    )}
                    {entry.isSuspiciousMileage && (
                      <p className="text-[11px] text-amber-700 dark:text-amber-300 flex items-center gap-1">
                        <AlertTriangle className="w-3 h-3 shrink-0" />
                        <span>Unusual average — edit KM reading or tick &ldquo;Missed previous fill-up&rdquo;.</span>
                      </p>
                    )}
                    {entry.notes && (
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate max-w-xl">
                        {entry.notes}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-1 shrink-0 self-end sm:self-center">
                    <button
                      type="button"
                      onClick={() => openEditModal(entry)}
                      aria-label={`Edit fuel log ${entry.odometerKm} km`}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(entry)}
                      aria-label={`Delete fuel log ${entry.odometerKm} km`}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/10"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Add / Edit Fill-Up Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingId ? 'Edit Petrol Fill-Up' : 'Add Petrol Fill-Up'}
        description="Save your odometer reading, amount paid, and litres to track mileage history."
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleSubmitModal} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="fuel-vehicle"
                className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1"
              >
                Vehicle
              </label>
              <input
                id="fuel-vehicle"
                list="fuel-vehicles-list"
                type="text"
                value={formVehicle}
                onChange={(e) => setFormVehicle(e.target.value)}
                placeholder="e.g., Bike, Activa, Car"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/60 text-sm accent-ring"
              />
            </div>
            <div>
              <label
                htmlFor="fuel-date"
                className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1"
              >
                Date
              </label>
              <input
                id="fuel-date"
                type="date"
                required
                value={formDate}
                onChange={(e) => setFormDate(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/60 text-sm accent-ring"
              />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label
                htmlFor="fuel-odo"
                className="text-xs font-medium text-slate-600 dark:text-slate-300"
              >
                Odometer Reading (KM)
              </label>
              {lastOdoForFormVehicle !== null && (
                <span className="text-[11px] text-slate-400">
                  Last: {lastOdoForFormVehicle.toLocaleString()} km
                </span>
              )}
            </div>
            <input
              id="fuel-odo"
              type="number"
              step="0.1"
              required
              value={formOdo}
              onChange={(e) => setFormOdo(e.target.value)}
              placeholder="e.g., 12540"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/60 text-base font-bold tabular-nums accent-ring"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="fuel-amount"
                className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1"
              >
                Amount ({currency})
              </label>
              <input
                id="fuel-amount"
                type="number"
                step="0.01"
                required
                value={formAmount}
                onChange={(e) => setFormAmount(e.target.value)}
                placeholder="e.g., 500"
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/60 text-sm font-semibold tabular-nums accent-ring"
              />
            </div>
            <div>
              <label
                htmlFor="fuel-liters"
                className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1"
              >
                Litres (L)
              </label>
              <input
                id="fuel-liters"
                type="number"
                step="0.01"
                required
                value={formLiters}
                onChange={(e) => setFormLiters(e.target.value)}
                placeholder="e.g., 5.2"
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/60 text-sm font-semibold tabular-nums accent-ring"
              />
            </div>
          </div>

          {(modalRate !== null || modalAvg !== null) && (
            <div
              className={`rounded-xl border px-3.5 py-2 text-xs flex flex-wrap gap-3 tabular-nums ${
                modalSuspicious
                  ? 'bg-amber-50 dark:bg-amber-500/10 border-amber-200 dark:border-amber-500/30 text-amber-800 dark:text-amber-200'
                  : 'bg-emerald-50 dark:bg-emerald-500/10 border-emerald-200 dark:border-emerald-500/30 text-emerald-800 dark:text-emerald-200'
              }`}
            >
              {modalRate !== null && <span>Rate: <strong>{formatCurrency(modalRate, currency)}/L</strong></span>}
              {modalDistance !== null && <span>Distance: <strong>{modalDistance} km</strong></span>}
              {modalAvg !== null && (
                <span className="inline-flex items-center gap-1">
                  {modalSuspicious && <AlertTriangle className="w-3.5 h-3.5" />}
                  Prev Avg: <strong>{modalAvg} km/L</strong>
                </span>
              )}
              {modalSuspicious && (
                <span className="w-full text-[11px]">
                  Looks unusual — check KM reading or tick &ldquo;Missed previous fill-up&rdquo; below.
                </span>
              )}
            </div>
          )}

          <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={formResetBaseline}
              onChange={(e) => setFormResetBaseline(e.target.checked)}
              className="rounded border-slate-300"
            />
            <span>Missed previous fill-up (set as new Starting KM)</span>
          </label>

          {!editingId && (
            <div className="space-y-2 pt-1">
              <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={formLogToFinance}
                  onChange={(e) => setFormLogToFinance(e.target.checked)}
                  className="rounded border-slate-300"
                />
                <span>Also add as Finance Expense (Transport)</span>
              </label>
              {formLogToFinance && (
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setFormPaymentMode('online')}
                    className={`inline-flex items-center justify-center gap-1.5 py-1.5 rounded-xl border text-xs font-medium ${
                      formPaymentMode === 'online'
                        ? 'border-sky-500 bg-sky-50 text-sky-700 dark:bg-sky-500/20 dark:text-sky-300'
                        : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    <Landmark className="w-3.5 h-3.5" />
                    <span>Online / Bank</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setFormPaymentMode('cash')}
                    className={`inline-flex items-center justify-center gap-1.5 py-1.5 rounded-xl border text-xs font-medium ${
                      formPaymentMode === 'cash'
                        ? 'border-emerald-500 bg-emerald-50 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300'
                        : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    <Banknote className="w-3.5 h-3.5" />
                    <span>Cash</span>
                  </button>
                </div>
              )}
            </div>
          )}

          <div>
            <label
              htmlFor="fuel-notes"
              className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1"
            >
              Notes (Optional)
            </label>
            <input
              id="fuel-notes"
              type="text"
              value={formNotes}
              onChange={(e) => setFormNotes(e.target.value)}
              placeholder="Pump name, highway/city ride..."
              className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/60 text-sm accent-ring"
            />
          </div>

          {formError && (
            <div className="rounded-xl bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/30 px-3.5 py-2 text-xs text-rose-700 dark:text-rose-300">
              {formError}
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-600 dark:text-slate-300"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-xl accent-bg text-white text-sm font-semibold"
            >
              {editingId ? 'Save Changes' : 'Save Fill-Up'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal
        open={confirmDelete !== null}
        onClose={() => setConfirmDelete(null)}
        title="Delete Fill-Up?"
        maxWidthClass="max-w-sm"
      >
        <p className="text-sm text-slate-600 dark:text-slate-300 mb-5">
          Remove odometer entry{' '}
          <span className="font-semibold text-slate-900 dark:text-slate-100">
            {confirmDelete ? `${confirmDelete.odometerKm.toLocaleString()} km` : ''}
          </span>{' '}
          from your petrol history?
        </p>
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={() => setConfirmDelete(null)}
            className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-600 dark:text-slate-300"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => {
              if (confirmDelete) onDeleteFuelLog(confirmDelete.id);
              setConfirmDelete(null);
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
