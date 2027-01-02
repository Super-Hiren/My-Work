import React, { useEffect, useRef, useState } from 'react';
import {
  Palette,
  Sun,
  Moon,
  LayoutDashboard,
  Download,
  Upload,
  Check,
  ShieldCheck,
  GitMerge,
  RefreshCw,
  Cloud,
  CloudOff,
  LogOut,
  Mail,
  Loader2,
  Lock,
  KeyRound,
  FolderCheck,
  FolderPlus,
  HardDrive,
  AlertTriangle,
} from 'lucide-react';
import type { CloudSyncStatus } from '../lib/cloudSync';
import {
  ANDROID_BACKUP_SUBDIR,
  clearSavedBackupDirectoryHandle,
  isDirectoryPickerSupported,
  loadSavedBackupDirectoryHandle,
  pickBackupDirectory,
  queryDirectoryPermission,
  requestDirectoryPermission,
  sanitizeAndroidBackupSubdir,
  saveAutoBackupConfig,
  type AutoBackupConfig,
  type DirectoryPermissionState,
  type ExtendedDirectoryHandle,
} from '../lib/autoBackup';
import { isNativeAndroid } from '../lib/nativePlatform';
import {
  disableAppLock,
  setupAppLockPin,
  updateAppLockTimeout,
  verifyAppLockPin,
  type AppLockConfig,
} from '../lib/appLock';
import type {
  AccentColor,
  BackupPayload,
  OverviewWidgetSettings,
  ThemeMode,
  WorkspaceSettings,
} from '../types/workspace';
import { ACCENT_PALETTES } from '../lib/theme';
import { parseBackupFile } from '../lib/backup';
import { Modal } from './Modal';

interface SettingsViewProps {
  settings: WorkspaceSettings;
  onUpdateSettings: (patch: Partial<WorkspaceSettings>) => void;
  onToggleOverviewWidget: (key: keyof OverviewWidgetSettings) => void;
  onExportBackup: () => void;
  onImportBackup: (payload: BackupPayload, mode: 'merge' | 'replace') => void;
  onShowError: (title: string, description?: string) => void;
  cloudConfigured?: boolean;
  cloudEmail?: string | null;
  cloudSyncStatus?: CloudSyncStatus;
  lastSyncedAt?: string | null;
  cloudSyncError?: string | null;
  onSyncNow?: () => void;
  onOpenSignIn?: () => void;
  onSignOut?: () => void;
  appLockConfig?: AppLockConfig | null;
  onAppLockChange?: (config: AppLockConfig | null) => void;
  onLockAppNow?: () => void;
  autoBackupConfig?: AutoBackupConfig;
  onAutoBackupConfigChange?: (config: AutoBackupConfig) => void;
  onRunAutoBackupNow?: () => Promise<void> | void;
}

const WIDGET_LABELS: { key: keyof OverviewWidgetSettings; label: string; desc: string }[] = [
  {
    key: 'greetingAndDump',
    label: 'Greeting & Quick Brain Dump',
    desc: 'Time-of-day greeting and instant note capture bar',
  },
  {
    key: 'upcomingReminders',
    label: 'Upcoming 7-Day Reminders',
    desc: 'Tasks and notes due within the next 7 days',
  },
  {
    key: 'summaryStats',
    label: 'Summary Stat Cards',
    desc: 'Saved Memories, Active Tasks, Monthly Balance, and Vault status',
  },
  {
    key: 'pinnedNotes',
    label: 'Pinned Work & Memory Notes',
    desc: 'Grid of pinned knowledge base cards',
  },
  {
    key: 'priorityTasks',
    label: "Today's Priority Tasks",
    desc: 'Top active tasks sorted by priority and due date',
  },
  {
    key: 'financeSnapshot',
    label: 'Monthly Finance Summary',
    desc: 'Current month income, expenses, and net balance',
  },
  {
    key: 'recentFiles',
    label: 'Recent Files',
    desc: 'Recently uploaded local files from IndexedDB',
  },
];

export const SettingsView: React.FC<SettingsViewProps> = ({
  settings,
  onUpdateSettings,
  onToggleOverviewWidget,
  onExportBackup,
  onImportBackup,
  onShowError,
  cloudConfigured = false,
  cloudEmail = null,
  cloudSyncStatus = 'unconfigured',
  lastSyncedAt = null,
  cloudSyncError = null,
  onSyncNow,
  onOpenSignIn,
  onSignOut,
  appLockConfig = null,
  onAppLockChange,
  onLockAppNow,
  autoBackupConfig,
  onAutoBackupConfigChange,
  onRunAutoBackupNow,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [pendingBackup, setPendingBackup] = useState<BackupPayload | null>(null);

  // Daily Auto-Backup folder state (Chrome/Edge Google Drive Desktop folder)
  const dirPickerSupported = isDirectoryPickerSupported();
  const nativeAndroid = isNativeAndroid();
  const [backupDirHandle, setBackupDirHandle] = useState<ExtendedDirectoryHandle | null>(null);
  const [backupDirPerm, setBackupDirPerm] = useState<DirectoryPermissionState>('prompt');
  const [backupRunning, setBackupRunning] = useState(false);

  useEffect(() => {
    if (nativeAndroid || !dirPickerSupported) return;
    let active = true;
    loadSavedBackupDirectoryHandle().then(async (saved) => {
      if (!active || !saved) return;
      const perm = await queryDirectoryPermission(saved);
      if (!active) return;
      setBackupDirHandle(saved);
      setBackupDirPerm(perm);
    });
    return () => {
      active = false;
    };
  }, [nativeAndroid, dirPickerSupported]);

  const updateAutoCfg = (patch: Partial<AutoBackupConfig>) => {
    if (!autoBackupConfig || !onAutoBackupConfigChange) return;
    const next = { ...autoBackupConfig, ...patch };
    saveAutoBackupConfig(next);
    onAutoBackupConfigChange(next);
  };

  const handleChooseBackupFolder = async () => {
    try {
      const picked = await pickBackupDirectory();
      if (!picked) return;
      setBackupDirHandle(picked);
      setBackupDirPerm('granted');
      updateAutoCfg({ enabled: true, lastFolderName: picked.name });
      await onRunAutoBackupNow?.();
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') return;
      onShowError(
        'Folder Selection Failed',
        err instanceof Error ? err.message : 'Could not connect backup folder.'
      );
    }
  };

  const handleReconnectBackupFolder = async () => {
    if (!backupDirHandle) return;
    const perm = await requestDirectoryPermission(backupDirHandle);
    setBackupDirPerm(perm);
    if (perm === 'granted') {
      await onRunAutoBackupNow?.();
    } else {
      onShowError('Permission Denied', 'Allow read/write access to save daily backups.');
    }
  };

  const handleClearBackupFolder = async () => {
    await clearSavedBackupDirectoryHandle();
    setBackupDirHandle(null);
    setBackupDirPerm('prompt');
    updateAutoCfg({ lastFolderName: null });
  };

  // App Lock (4-Digit PIN) modal state
  const [pinModalMode, setPinModalMode] = useState<'setup' | 'change' | 'disable' | null>(null);
  const [currentPinInput, setCurrentPinInput] = useState('');
  const [newPinInput, setNewPinInput] = useState('');
  const [confirmPinInput, setConfirmPinInput] = useState('');
  const [pinBusy, setPinBusy] = useState(false);
  const [pinError, setPinError] = useState<string | null>(null);

  const openPinModal = (mode: 'setup' | 'change' | 'disable') => {
    setCurrentPinInput('');
    setNewPinInput('');
    setConfirmPinInput('');
    setPinError(null);
    setPinModalMode(mode);
  };

  const handlePinSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPinError(null);

    if (pinModalMode === 'change' || pinModalMode === 'disable') {
      if (!/^\d{4}$/.test(currentPinInput)) {
        setPinError('Enter your current 4-digit PIN.');
        return;
      }
      setPinBusy(true);
      const valid = await verifyAppLockPin(currentPinInput, appLockConfig);
      if (!valid) {
        setPinBusy(false);
        setPinError('Current PIN is incorrect.');
        return;
      }
      if (pinModalMode === 'disable') {
        disableAppLock();
        onAppLockChange?.(null);
        setPinBusy(false);
        setPinModalMode(null);
        return;
      }
    }

    if (pinModalMode === 'setup' || pinModalMode === 'change') {
      if (!/^\d{4}$/.test(newPinInput)) {
        setPinBusy(false);
        setPinError('PIN must be exactly 4 digits (0-9).');
        return;
      }
      if (newPinInput !== confirmPinInput) {
        setPinBusy(false);
        setPinError('PINs do not match.');
        return;
      }
      setPinBusy(true);
      try {
        const next = await setupAppLockPin(newPinInput, appLockConfig?.autoLockMinutes ?? 5);
        onAppLockChange?.(next);
        setPinModalMode(null);
      } catch (err) {
        setPinError(err instanceof Error ? err.message : 'Unable to save PIN.');
      } finally {
        setPinBusy(false);
      }
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    try {
      const text = await file.text();
      const parsed = parseBackupFile(text);
      setPendingBackup(parsed);
    } catch (err) {
      onShowError(
        'Backup Import Failed',
        err instanceof Error ? err.message : 'Unable to read backup file.'
      );
    }
  };

  const accentList = Object.values(ACCENT_PALETTES);

  const lastBackupDisplay = settings.lastBackupAt
    ? new Date(settings.lastBackupAt).toLocaleString()
    : 'Never exported';

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="text-xl sm:text-2xl font-semibold text-slate-900 dark:text-slate-100">
          Customize & Smart Backup
        </h1>
        <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
          Personalize your workspace appearance, Overview widgets, and offline JSON backups.
        </p>
      </div>

      {/* Identity & Appearance */}
      <section className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-xs space-y-5">
        <div className="flex items-center gap-2">
          <Palette className="w-4 h-4 accent-text" />
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Workspace & Appearance
          </h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              Workspace Name
            </label>
            <input
              type="text"
              value={settings.workspaceName}
              onChange={(e) => onUpdateSettings({ workspaceName: e.target.value })}
              placeholder="MySpace OS"
              className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/60 text-sm text-slate-900 dark:text-slate-100 accent-ring"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              Your Display Name
            </label>
            <input
              type="text"
              value={settings.userName}
              onChange={(e) => onUpdateSettings({ userName: e.target.value })}
              placeholder="Friend"
              className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/60 text-sm text-slate-900 dark:text-slate-100 accent-ring"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 pt-2">
          {/* Theme */}
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-2">
              Theme Mode
            </label>
            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  { id: 'light', label: 'Light', icon: Sun },
                  { id: 'dark', label: 'Dark', icon: Moon },
                ] as { id: ThemeMode; label: string; icon: React.ComponentType<{ className?: string }> }[]
              ).map((opt) => {
                const Icon = opt.icon;
                const active = settings.theme === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onUpdateSettings({ theme: opt.id })}
                    className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl border text-xs sm:text-sm font-medium transition-colors ${
                      active
                        ? 'accent-soft-bg accent-text accent-border'
                        : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    <span>{opt.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Accent Color Swatches */}
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-2">
              Accent Color
            </label>
            <div className="flex flex-wrap gap-2.5">
              {accentList.map((palette) => {
                const active = settings.accentColor === palette.id;
                return (
                  <button
                    key={palette.id}
                    type="button"
                    onClick={() => onUpdateSettings({ accentColor: palette.id as AccentColor })}
                    title={palette.label}
                    aria-label={`${palette.label} accent`}
                    className={`w-9 h-9 rounded-xl flex items-center justify-center border-2 transition-transform ${
                      active
                        ? 'scale-105 border-slate-900 dark:border-white'
                        : 'border-transparent hover:scale-105'
                    }`}
                    style={{ backgroundColor: palette.swatch }}
                  >
                    {active && <Check className="w-4 h-4 text-white" />}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* Overview Widgets Toggles */}
      <section className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-xs space-y-4">
        <div className="flex items-center gap-2">
          <LayoutDashboard className="w-4 h-4 accent-text" />
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Overview Dashboard Widgets
          </h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {WIDGET_LABELS.map((item) => {
            const enabled = settings.overviewWidgets[item.key];
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => onToggleOverviewWidget(item.key)}
                className="flex items-center justify-between gap-3 p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/30 text-left hover:border-slate-300 dark:hover:border-slate-700 transition-colors"
              >
                <div className="min-w-0">
                  <div className="text-xs sm:text-sm font-medium text-slate-900 dark:text-slate-100">
                    {item.label}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    {item.desc}
                  </div>
                </div>
                <div
                  className={`w-10 h-6 rounded-full p-0.5 transition-colors shrink-0 ${
                    enabled ? 'accent-bg' : 'bg-slate-300 dark:bg-slate-700'
                  }`}
                >
                  <div
                    className={`w-5 h-5 rounded-full bg-white shadow-xs transition-transform ${
                      enabled ? 'translate-x-4' : 'translate-x-0'
                    }`}
                  />
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Cloud Account & Email Sync */}
      <section className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div className="flex items-center gap-2">
            <Cloud className="w-4 h-4 accent-text" />
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Account &amp; Email Cloud Sync
            </h2>
          </div>
          {cloudEmail && (
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-medium self-start sm:self-auto ${
                cloudSyncStatus === 'error'
                  ? 'bg-rose-100 text-rose-700 dark:bg-rose-500/20 dark:text-rose-300'
                  : cloudSyncStatus === 'syncing'
                    ? 'accent-soft-bg accent-text'
                    : 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300'
              }`}
            >
              {cloudSyncStatus === 'syncing' ? (
                <Loader2 className="w-3 h-3 animate-spin" />
              ) : cloudSyncStatus === 'error' ? (
                <CloudOff className="w-3 h-3" />
              ) : (
                <Check className="w-3 h-3" />
              )}
              {cloudSyncStatus === 'syncing'
                ? 'Syncing...'
                : cloudSyncStatus === 'error'
                  ? 'Sync Error'
                  : 'Synced'}
            </span>
          )}
        </div>

        {!cloudConfigured ? (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-4 text-xs sm:text-sm text-slate-600 dark:text-slate-300 space-y-2 leading-relaxed">
            <p className="font-medium text-slate-900 dark:text-slate-100">
              Local-only mode is active. Connect Supabase to enable Email login &amp; auto-sync (for PC + Android APK).
            </p>
            <ol className="list-decimal list-inside space-y-1 text-xs text-slate-500 dark:text-slate-400">
              <li>Create a free project at <strong>supabase.com</strong>.</li>
              <li>Run <code className="px-1.5 py-0.5 rounded bg-slate-200/70 dark:bg-slate-800">supabase/schema.sql</code> in Supabase SQL Editor.</li>
              <li>Copy <code className="px-1.5 py-0.5 rounded bg-slate-200/70 dark:bg-slate-800">.env.example</code> to <code className="px-1.5 py-0.5 rounded bg-slate-200/70 dark:bg-slate-800">.env</code> and add your URL + Anon Key.</li>
              <li>Restart <code className="px-1.5 py-0.5 rounded bg-slate-200/70 dark:bg-slate-800">npm run dev</code> to unlock Email Login!</li>
            </ol>
          </div>
        ) : cloudEmail ? (
          <div className="space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 px-4 py-3 text-xs sm:text-sm">
              <div className="flex items-center gap-2.5 min-w-0">
                <Mail className="w-4 h-4 accent-text shrink-0" />
                <div className="min-w-0">
                  <div className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                    {cloudEmail}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    Last synced: {lastSyncedAt ? new Date(lastSyncedAt).toLocaleString() : 'Pending...'}
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {onSyncNow && (
                  <button
                    type="button"
                    onClick={onSyncNow}
                    disabled={cloudSyncStatus === 'syncing'}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${cloudSyncStatus === 'syncing' ? 'animate-spin' : ''}`} />
                    <span>Sync Now</span>
                  </button>
                )}
                {onSignOut && (
                  <button
                    type="button"
                    onClick={onSignOut}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-rose-200 dark:border-rose-500/30 text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>Sign Out</span>
                  </button>
                )}
              </div>
            </div>
            {cloudSyncError && (
              <div className="rounded-xl bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/30 px-3.5 py-2 text-xs text-rose-700 dark:text-rose-300">
                {cloudSyncError}
              </div>
            )}
          </div>
        ) : (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 px-4 py-3">
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300">
              You are currently browsing offline. Sign in with your email to sync your workspace across devices.
            </p>
            {onOpenSignIn && (
              <button
                type="button"
                onClick={onOpenSignIn}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl accent-bg text-white text-xs sm:text-sm font-medium shrink-0"
              >
                <Mail className="w-4 h-4" />
                <span>Sign In</span>
              </button>
            )}
          </div>
        )}
      </section>

      {/* Smart Backup & Restore */}
      <section className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 accent-text" />
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Smart Backup & Restore (.json)
            </h2>
          </div>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            Last backup: <strong className="text-slate-700 dark:text-slate-200">{lastBackupDisplay}</strong>
          </span>
        </div>

        <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 leading-relaxed">
          Export all folders, memories, tasks, habits, and settings into one portable{' '}
          <code className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-xs">.json</code>{' '}
          file. Your Private Vault stays strictly AES-256-GCM encrypted inside the export.
        </p>

        <div className="flex flex-wrap gap-3 pt-1">
          <button
            type="button"
            onClick={onExportBackup}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl accent-bg text-white text-sm font-medium"
          >
            <Download className="w-4 h-4" />
            <span>Export Full Backup</span>
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <Upload className="w-4 h-4" />
            <span>Import Backup (.json)</span>
          </button>

          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            onChange={handleFileChange}
            className="hidden"
          />
        </div>
      </section>

      {/* Daily Auto-Backup to Google Drive / Local Folder */}
      {autoBackupConfig && onAutoBackupConfigChange && (
        <section className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <HardDrive className="w-4 h-4 accent-text" />
              <div>
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Daily Auto-Backup (Google Drive / Folder)
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {nativeAndroid
                    ? `Saves 1 encrypted JSON backup daily to Documents/${sanitizeAndroidBackupSubdir(autoBackupConfig.androidSubdir)}.`
                    : 'Pick your Google Drive for Desktop folder (e.g. G:\\My Drive\\MySpaceOS-Backups) to save 1 backup every day automatically.'}
                </p>
              </div>
            </div>
            <label className="inline-flex items-center gap-2 text-xs font-medium cursor-pointer">
              <input
                type="checkbox"
                checked={autoBackupConfig.enabled}
                onChange={(e) => updateAutoCfg({ enabled: e.target.checked })}
                className="rounded border-slate-300"
              />
              <span>{autoBackupConfig.enabled ? 'On' : 'Off'}</span>
            </label>
          </div>

          <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-4 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-2.5 min-w-0">
                {backupDirHandle && backupDirPerm === 'granted' ? (
                  <FolderCheck className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                ) : nativeAndroid ? (
                  <FolderCheck className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                ) : backupDirHandle ? (
                  <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                ) : (
                  <FolderPlus className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                )}
                <div className="min-w-0 text-xs">
                  <div className="font-semibold text-slate-800 dark:text-slate-100 truncate">
                    {nativeAndroid
                      ? `Phone Folder: Documents/${sanitizeAndroidBackupSubdir(autoBackupConfig.androidSubdir)}`
                      : backupDirHandle
                        ? `Folder: ${backupDirHandle.name}`
                        : autoBackupConfig.fallbackDownload
                          ? 'Mode: Auto-Download JSON once per day'
                          : 'No backup folder connected yet'}
                  </div>
                  <div className="text-slate-500 dark:text-slate-400 mt-0.5">
                    Last auto-backup:{' '}
                    {autoBackupConfig.lastAutoBackupAt
                      ? `${new Date(autoBackupConfig.lastAutoBackupAt).toLocaleString()} (${autoBackupConfig.lastFolderName ?? 'saved'})`
                      : 'Not yet'}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {!nativeAndroid && backupDirHandle && backupDirPerm !== 'granted' && (
                  <button
                    type="button"
                    onClick={() => void handleReconnectBackupFolder()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-medium"
                  >
                    <FolderCheck className="w-3.5 h-3.5" />
                    <span>Reconnect</span>
                  </button>
                )}
                {!nativeAndroid && dirPickerSupported && (
                  <button
                    type="button"
                    onClick={() => void handleChooseBackupFolder()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200"
                  >
                    <FolderPlus className="w-3.5 h-3.5 accent-text" />
                    <span>{backupDirHandle ? 'Change Folder' : 'Choose Google Drive Folder'}</span>
                  </button>
                )}
                {!nativeAndroid && backupDirHandle && (
                  <button
                    type="button"
                    onClick={() => void handleClearBackupFolder()}
                    className="px-2.5 py-1.5 rounded-xl text-xs text-slate-500 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/10"
                  >
                    Disconnect
                  </button>
                )}
                {onRunAutoBackupNow && (
                  <button
                    type="button"
                    disabled={backupRunning}
                    onClick={() => {
                      setBackupRunning(true);
                      Promise.resolve(onRunAutoBackupNow()).finally(() => setBackupRunning(false));
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl accent-bg text-white text-xs font-medium disabled:opacity-50"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>{backupRunning ? 'Saving...' : 'Backup Now'}</span>
                  </button>
                )}
              </div>
            </div>

            {nativeAndroid && (
              <div className="pt-2 border-t border-slate-200/70 dark:border-slate-700/70 space-y-1.5">
                <label
                  htmlFor="android-backup-subdir"
                  className="block text-[11px] font-medium text-slate-600 dark:text-slate-300"
                >
                  Change Phone Backup Folder (inside Documents/)
                </label>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-mono text-slate-400 shrink-0">Documents/</span>
                  <input
                    id="android-backup-subdir"
                    type="text"
                    value={autoBackupConfig.androidSubdir ?? ANDROID_BACKUP_SUBDIR}
                    onChange={(e) =>
                      updateAutoCfg({ androidSubdir: e.target.value })
                    }
                    onBlur={(e) =>
                      updateAutoCfg({
                        androidSubdir: sanitizeAndroidBackupSubdir(e.target.value),
                      })
                    }
                    placeholder={ANDROID_BACKUP_SUBDIR}
                    className="flex-1 min-w-0 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono accent-ring"
                  />
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-2 border-t border-slate-200/70 dark:border-slate-700/70 text-xs text-slate-600 dark:text-slate-300">
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoBackupConfig.keepLatestCopy}
                  onChange={(e) => updateAutoCfg({ keepLatestCopy: e.target.checked })}
                  className="rounded border-slate-300"
                />
                <span>Also update <code>myspace-os-backup-latest.json</code></span>
              </label>

              {!nativeAndroid && (
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={autoBackupConfig.fallbackDownload}
                    onChange={(e) => updateAutoCfg({ fallbackDownload: e.target.checked })}
                    className="rounded border-slate-300"
                  />
                  <span>Auto-download to Downloads if no folder is connected</span>
                </label>
              )}
            </div>

            {!nativeAndroid && !dirPickerSupported && (
              <p className="text-[11px] text-amber-700 dark:text-amber-300">
                Direct folder selection requires Chrome or Edge on PC. On this browser, enable Auto-download above (or use the Android APK which saves automatically to Documents/{ANDROID_BACKUP_SUBDIR}).
              </p>
            )}
          </div>
        </section>
      )}

      {/* App Lock (4-Digit PIN) */}
      {onAppLockChange && (
        <section className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Lock className="w-4 h-4 accent-text" />
              <div>
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  App Lock (4-Digit PIN)
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Protect this device with a 4-digit PIN (hashed with SHA-256 locally, never synced).
                </p>
              </div>
            </div>
            <span
              className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                appLockConfig?.enabled
                  ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300'
                  : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
              }`}
            >
              {appLockConfig?.enabled ? 'Active' : 'Off'}
            </span>
          </div>

          {appLockConfig?.enabled ? (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
              <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
                <span>Auto-lock:</span>
                <select
                  value={appLockConfig.autoLockMinutes}
                  onChange={(e) => {
                    const updated = updateAppLockTimeout(Number(e.target.value));
                    if (updated) onAppLockChange(updated);
                  }}
                  aria-label="App lock auto-lock timeout"
                  className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs accent-ring"
                >
                  <option value={0}>On app open only</option>
                  <option value={1}>After 1 min idle</option>
                  <option value={5}>After 5 min idle</option>
                  <option value={15}>After 15 min idle</option>
                </select>
              </label>

              <div className="flex flex-wrap items-center gap-2">
                {onLockAppNow && (
                  <button
                    type="button"
                    onClick={onLockAppNow}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl accent-soft-bg accent-text text-xs font-medium"
                  >
                    <Lock className="w-3.5 h-3.5" />
                    <span>Lock Now</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => openPinModal('change')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  <KeyRound className="w-3.5 h-3.5" />
                  <span>Change PIN</span>
                </button>
                <button
                  type="button"
                  onClick={() => openPinModal('disable')}
                  className="px-3 py-1.5 rounded-xl text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10"
                >
                  Turn Off
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => openPinModal('setup')}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl accent-bg text-white text-xs sm:text-sm font-medium"
            >
              <Lock className="w-4 h-4" />
              <span>Enable 4-Digit PIN</span>
            </button>
          )}
        </section>
      )}

      {/* App Lock PIN Modal */}
      <Modal
        open={pinModalMode !== null}
        onClose={() => setPinModalMode(null)}
        title={
          pinModalMode === 'setup'
            ? 'Enable App Lock'
            : pinModalMode === 'change'
              ? 'Change App Lock PIN'
              : 'Turn Off App Lock'
        }
        description={
          pinModalMode === 'disable'
            ? 'Enter your current 4-digit PIN to disable App Lock on this device.'
            : 'Choose a 4-digit numeric PIN for this device.'
        }
        maxWidthClass="max-w-sm"
      >
        <form onSubmit={(e) => void handlePinSubmit(e)} className="space-y-4">
          {(pinModalMode === 'change' || pinModalMode === 'disable') && (
            <div>
              <label
                htmlFor="current-app-pin"
                className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1"
              >
                Current 4-Digit PIN
              </label>
              <input
                id="current-app-pin"
                type="password"
                inputMode="numeric"
                maxLength={4}
                required
                value={currentPinInput}
                onChange={(e) => setCurrentPinInput(e.target.value.replace(/\D/g, '').slice(0, 4))}
                placeholder="••••"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/60 text-center text-lg font-bold tracking-[0.5em] accent-ring"
              />
            </div>
          )}

          {(pinModalMode === 'setup' || pinModalMode === 'change') && (
            <>
              <div>
                <label
                  htmlFor="new-app-pin"
                  className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1"
                >
                  New 4-Digit PIN
                </label>
                <input
                  id="new-app-pin"
                  type="password"
                  inputMode="numeric"
                  maxLength={4}
                  required
                  value={newPinInput}
                  onChange={(e) => setNewPinInput(e.target.value.replace(/\D/g, '').slice(0, 4))}
                  placeholder="••••"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/60 text-center text-lg font-bold tracking-[0.5em] accent-ring"
                />
              </div>

              <div>
                <label
                  htmlFor="confirm-app-pin"
                  className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1"
                >
                  Confirm 4-Digit PIN
                </label>
                <input
                  id="confirm-app-pin"
                  type="password"
                  inputMode="numeric"
                  maxLength={4}
                  required
                  value={confirmPinInput}
                  onChange={(e) => setConfirmPinInput(e.target.value.replace(/\D/g, '').slice(0, 4))}
                  placeholder="••••"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/60 text-center text-lg font-bold tracking-[0.5em] accent-ring"
                />
              </div>
            </>
          )}

          {pinError && (
            <div className="rounded-xl bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/30 px-3.5 py-2 text-xs text-rose-700 dark:text-rose-300">
              {pinError}
            </div>
          )}

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => setPinModalMode(null)}
              className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-600 dark:text-slate-300"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={pinBusy}
              className={`px-4 py-2 rounded-xl text-white text-sm font-medium disabled:opacity-50 ${
                pinModalMode === 'disable' ? 'bg-rose-600 hover:bg-rose-700' : 'accent-bg'
              }`}
            >
              {pinModalMode === 'disable' ? 'Turn Off' : 'Save PIN'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Import Confirmation Modal (Merge vs Replace) */}
      <Modal
        open={pendingBackup !== null}
        onClose={() => setPendingBackup(null)}
        title="Restore from Backup"
        description="Choose how to apply the imported backup file to your local workspace."
        maxWidthClass="max-w-md"
      >
        {pendingBackup && (
          <div className="space-y-4">
            <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 p-3.5 text-xs space-y-1">
              <div className="text-slate-500 dark:text-slate-400">
                Exported: <strong className="text-slate-800 dark:text-slate-200">{new Date(pendingBackup.exportedAt).toLocaleString()}</strong>
              </div>
              <div className="text-slate-600 dark:text-slate-300">
                Contains {pendingBackup.workspace.folders.length} folders,{' '}
                {pendingBackup.workspace.notes.length} notes,{' '}
                {pendingBackup.workspace.tasks.length} tasks,{' '}
                {pendingBackup.workspace.habits.length} habits
                {pendingBackup.encryptedVault ? ', + AES-256 Encrypted Vault' : ''}.
              </div>
            </div>

            <div className="space-y-2.5">
              <button
                type="button"
                onClick={() => {
                  onImportBackup(pendingBackup, 'merge');
                  setPendingBackup(null);
                }}
                className="w-full flex items-start gap-3 p-3.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:border-slate-400 dark:hover:border-slate-500 text-left transition-colors"
              >
                <GitMerge className="w-5 h-5 accent-text shrink-0 mt-0.5" />
                <div>
                  <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Merge with Current Data
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Safely adds missing notes, folders, tasks, and habits without deleting recent local work.
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  onImportBackup(pendingBackup, 'replace');
                  setPendingBackup(null);
                }}
                className="w-full flex items-start gap-3 p-3.5 rounded-xl border border-rose-200 dark:border-rose-500/30 hover:bg-rose-50/50 dark:hover:bg-rose-500/10 text-left transition-colors"
              >
                <RefreshCw className="w-5 h-5 text-rose-500 shrink-0 mt-0.5" />
                <div>
                  <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Replace Local Workspace
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Overwrites all current local workspace data and vault with this backup file.
                  </div>
                </div>
              </button>
            </div>

            <div className="flex justify-end pt-1">
              <button
                type="button"
                onClick={() => setPendingBackup(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs sm:text-sm font-medium text-slate-600 dark:text-slate-300"
              >
                Cancel
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
