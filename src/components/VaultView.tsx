import React, { useMemo, useState } from 'react';
import {
  Shield,
  Lock,
  Unlock,
  Plus,
  Search,
  Eye,
  EyeOff,
  Copy,
  Edit3,
  Trash2,
  KeyRound,
  RefreshCw,
  AlertTriangle,
  Wifi,
  CreditCard,
  FileLock2,
  Wand2,
} from 'lucide-react';
import type { VaultCategory, VaultItem } from '../types/workspace';
import { createId } from '../lib/storage';
import { generateStrongPassword } from '../lib/crypto';
import { Modal } from './Modal';

const VAULT_CATEGORIES: { id: VaultCategory; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'login', label: 'Login / Password', icon: KeyRound },
  { id: 'wifi', label: 'Wi-Fi / PIN', icon: Wifi },
  { id: 'id', label: 'ID / Reference', icon: CreditCard },
  { id: 'note', label: 'Private Note', icon: FileLock2 },
];

interface VaultViewProps {
  vaultConfigured: boolean;
  vaultUnlocked: boolean;
  vaultItems: VaultItem[];
  onSetupVault: (masterPassword: string) => Promise<void>;
  onUnlockVault: (masterPassword: string) => Promise<void>;
  onLockVault: () => void;
  onSaveVaultItems: (items: VaultItem[]) => Promise<void>;
  onChangeMasterPassword: (currentPassword: string, newPassword: string) => Promise<void>;
  onWipeVault: () => void;
  onCopyText: (text: string, label: string) => void;
}

export const VaultView: React.FC<VaultViewProps> = ({
  vaultConfigured,
  vaultUnlocked,
  vaultItems,
  onSetupVault,
  onUnlockVault,
  onLockVault,
  onSaveVaultItems,
  onChangeMasterPassword,
  onWipeVault,
  onCopyText,
}) => {
  // Setup / Unlock form states
  const [setupPassword, setSetupPassword] = useState('');
  const [setupConfirm, setSetupConfirm] = useState('');
  const [unlockPassword, setUnlockPassword] = useState('');
  const [showGatePassword, setShowGatePassword] = useState(false);
  const [gateError, setGateError] = useState<string | null>(null);
  const [gateBusy, setGateBusy] = useState(false);

  // Unlocked workspace states
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<VaultCategory | 'all'>('all');
  const [revealedIds, setRevealedIds] = useState<Record<string, boolean>>({});

  // Add/Edit Item Modal
  const [itemModalOpen, setItemModalOpen] = useState(false);
  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [itemTitle, setItemTitle] = useState('');
  const [itemCategory, setItemCategory] = useState<VaultCategory>('login');
  const [itemUsername, setItemUsername] = useState('');
  const [itemSecret, setItemSecret] = useState('');
  const [itemNotes, setItemNotes] = useState('');
  const [showItemSecret, setShowItemSecret] = useState(false);

  // Password Generator settings
  const [generatorOpen, setGeneratorOpen] = useState(false);
  const [genLength, setGenLength] = useState(18);
  const [genUpper, setGenUpper] = useState(true);
  const [genLower, setGenLower] = useState(true);
  const [genNumbers, setGenNumbers] = useState(true);
  const [genSymbols, setGenSymbols] = useState(true);

  // Change Master Password Modal
  const [changePwModalOpen, setChangePwModalOpen] = useState(false);
  const [currentPwInput, setCurrentPwInput] = useState('');
  const [newPwInput, setNewPwInput] = useState('');
  const [confirmNewPwInput, setConfirmNewPwInput] = useState('');
  const [changePwError, setChangePwError] = useState<string | null>(null);
  const [changePwBusy, setChangePwBusy] = useState(false);

  // Wipe & Reset Modal
  const [wipeModalOpen, setWipeModalOpen] = useState(false);
  const [wipeConfirmText, setWipeConfirmText] = useState('');

  // Delete single item Modal
  const [confirmDeleteItem, setConfirmDeleteItem] = useState<VaultItem | null>(null);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return vaultItems
      .filter((item) => {
        if (categoryFilter !== 'all' && item.category !== categoryFilter) return false;
        if (!q) return true;
        return (
          item.title.toLowerCase().includes(q) ||
          item.username.toLowerCase().includes(q) ||
          item.notes.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }, [vaultItems, categoryFilter, searchQuery]);

  const handleSetupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setGateError(null);
    if (setupPassword.length < 6) {
      setGateError('Master Password must be at least 6 characters long.');
      return;
    }
    if (setupPassword !== setupConfirm) {
      setGateError('Passwords do not match.');
      return;
    }
    setGateBusy(true);
    try {
      await onSetupVault(setupPassword);
      setSetupPassword('');
      setSetupConfirm('');
    } catch (err) {
      setGateError(err instanceof Error ? err.message : 'Failed to initialize vault.');
    } finally {
      setGateBusy(false);
    }
  };

  const handleUnlockSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setGateError(null);
    if (!unlockPassword) {
      setGateError('Enter your Master Password.');
      return;
    }
    setGateBusy(true);
    try {
      await onUnlockVault(unlockPassword);
      setUnlockPassword('');
    } catch (err) {
      setGateError(err instanceof Error ? err.message : 'Incorrect Master Password.');
    } finally {
      setGateBusy(false);
    }
  };

  const openNewItemModal = () => {
    setEditingItemId(null);
    setItemTitle('');
    setItemCategory(categoryFilter === 'all' ? 'login' : categoryFilter);
    setItemUsername('');
    setItemSecret('');
    setItemNotes('');
    setShowItemSecret(false);
    setGeneratorOpen(false);
    setItemModalOpen(true);
  };

  const openEditItemModal = (item: VaultItem) => {
    setEditingItemId(item.id);
    setItemTitle(item.title);
    setItemCategory(item.category);
    setItemUsername(item.username);
    setItemSecret(item.secret);
    setItemNotes(item.notes);
    setShowItemSecret(false);
    setGeneratorOpen(false);
    setItemModalOpen(true);
  };

  const handleSaveItem = async (e: React.FormEvent) => {
    e.preventDefault();
    const now = new Date().toISOString();
    let updated: VaultItem[];
    if (editingItemId) {
      updated = vaultItems.map((it) =>
        it.id === editingItemId
          ? {
              ...it,
              title: itemTitle.trim() || 'Untitled Secret',
              category: itemCategory,
              username: itemUsername.trim(),
              secret: itemSecret,
              notes: itemNotes.trim(),
              updatedAt: now,
            }
          : it
      );
    } else {
      const newItem: VaultItem = {
        id: createId('vault'),
        title: itemTitle.trim() || 'Untitled Secret',
        category: itemCategory,
        username: itemUsername.trim(),
        secret: itemSecret,
        notes: itemNotes.trim(),
        createdAt: now,
        updatedAt: now,
      };
      updated = [newItem, ...vaultItems];
    }
    await onSaveVaultItems(updated);
    setItemModalOpen(false);
  };

  const handleGeneratePasswordIntoField = () => {
    const pw = generateStrongPassword({
      length: genLength,
      uppercase: genUpper,
      lowercase: genLower,
      numbers: genNumbers,
      symbols: genSymbols,
    });
    setItemSecret(pw);
    setShowItemSecret(true);
  };

  const handleChangeMasterPasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setChangePwError(null);
    if (newPwInput.length < 6) {
      setChangePwError('New Master Password must be at least 6 characters.');
      return;
    }
    if (newPwInput !== confirmNewPwInput) {
      setChangePwError('New passwords do not match.');
      return;
    }
    setChangePwBusy(true);
    try {
      await onChangeMasterPassword(currentPwInput, newPwInput);
      setCurrentPwInput('');
      setNewPwInput('');
      setConfirmNewPwInput('');
      setChangePwModalOpen(false);
    } catch (err) {
      setChangePwError(err instanceof Error ? err.message : 'Failed to change Master Password.');
    } finally {
      setChangePwBusy(false);
    }
  };

  const handleWipeConfirm = () => {
    if (wipeConfirmText.trim().toUpperCase() !== 'WIPE') return;
    onWipeVault();
    setWipeConfirmText('');
    setWipeModalOpen(false);
  };

  // 1. First-time Setup Screen
  if (!vaultConfigured) {
    return (
      <div className="max-w-md mx-auto py-8">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-8 shadow-sm">
          <div className="w-12 h-12 rounded-2xl accent-soft-bg accent-text flex items-center justify-center mb-4">
            <Shield className="w-6 h-6" />
          </div>
          <h1 className="text-xl font-semibold text-slate-900 dark:text-slate-100">
            Set Up Private Vault
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1.5 leading-relaxed">
            Your secrets are encrypted locally using{' '}
            <strong className="text-slate-700 dark:text-slate-200">AES-256-GCM</strong> and{' '}
            <strong className="text-slate-700 dark:text-slate-200">PBKDF2 (100,000 rounds)</strong>.
            Your Master Password is never stored anywhere.
          </p>

          <form onSubmit={handleSetupSubmit} className="space-y-4 mt-6">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Create Master Password
              </label>
              <div className="relative">
                <input
                  type={showGatePassword ? 'text' : 'password'}
                  required
                  value={setupPassword}
                  onChange={(e) => setSetupPassword(e.target.value)}
                  placeholder="Minimum 6 characters"
                  className="w-full pl-3.5 pr-10 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/60 text-sm text-slate-900 dark:text-slate-100 accent-ring"
                />
                <button
                  type="button"
                  onClick={() => setShowGatePassword((s) => !s)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                  aria-label={showGatePassword ? 'Hide password' : 'Show password'}
                >
                  {showGatePassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Confirm Master Password
              </label>
              <input
                type={showGatePassword ? 'text' : 'password'}
                required
                value={setupConfirm}
                onChange={(e) => setSetupConfirm(e.target.value)}
                placeholder="Re-enter Master Password"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/60 text-sm text-slate-900 dark:text-slate-100 accent-ring"
              />
            </div>

            {gateError && (
              <div className="rounded-xl bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/30 px-3.5 py-2.5 text-xs text-rose-700 dark:text-rose-300">
                {gateError}
              </div>
            )}

            <button
              type="submit"
              disabled={gateBusy}
              className="w-full py-2.5 rounded-xl accent-bg text-white text-sm font-medium disabled:opacity-50"
            >
              {gateBusy ? 'Deriving Key & Initializing...' : 'Create Encrypted Vault'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  // 2. Locked Gate Screen
  if (!vaultUnlocked) {
    return (
      <div className="max-w-md mx-auto py-8">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-8 shadow-sm">
          <div className="w-12 h-12 rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 flex items-center justify-center mb-4">
            <Lock className="w-6 h-6" />
          </div>
          <h1 className="text-xl font-semibold text-slate-900 dark:text-slate-100">
            Private Vault is Locked
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1.5">
            Enter your Master Password to decrypt your local AES-256-GCM vault.
          </p>

          <form onSubmit={handleUnlockSubmit} className="space-y-4 mt-6">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Master Password
              </label>
              <div className="relative">
                <input
                  type={showGatePassword ? 'text' : 'password'}
                  required
                  value={unlockPassword}
                  onChange={(e) => setUnlockPassword(e.target.value)}
                  placeholder="Enter Master Password"
                  className="w-full pl-3.5 pr-10 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/60 text-sm text-slate-900 dark:text-slate-100 accent-ring"
                />
                <button
                  type="button"
                  onClick={() => setShowGatePassword((s) => !s)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                  aria-label={showGatePassword ? 'Hide password' : 'Show password'}
                >
                  {showGatePassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {gateError && (
              <div className="rounded-xl bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/30 px-3.5 py-2.5 text-xs text-rose-700 dark:text-rose-300">
                {gateError}
              </div>
            )}

            <button
              type="submit"
              disabled={gateBusy}
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-xl accent-bg text-white text-sm font-medium disabled:opacity-50"
            >
              <Unlock className="w-4 h-4" />
              <span>{gateBusy ? 'Decrypting...' : 'Unlock Vault'}</span>
            </button>
          </form>

          <div className="mt-6 pt-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
            <span className="text-xs text-slate-400">Forgot password?</span>
            <button
              type="button"
              onClick={() => setWipeModalOpen(true)}
              className="text-xs font-medium text-rose-600 dark:text-rose-400 hover:underline"
            >
              Wipe & Reset Vault
            </button>
          </div>
        </div>

        {/* Wipe Modal */}
        <Modal
          open={wipeModalOpen}
          onClose={() => setWipeModalOpen(false)}
          title="Wipe & Reset Private Vault?"
          description="This permanently erases all encrypted vault items. This action cannot be undone."
          maxWidthClass="max-w-sm"
        >
          <div className="space-y-4">
            <div className="rounded-xl bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/30 p-3 flex items-start gap-2.5 text-xs text-rose-700 dark:text-rose-300">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>Type WIPE below to confirm erasing your encrypted vault.</span>
            </div>
            <input
              type="text"
              value={wipeConfirmText}
              onChange={(e) => setWipeConfirmText(e.target.value)}
              placeholder="Type WIPE"
              className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setWipeModalOpen(false)}
                className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-600 dark:text-slate-300"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={wipeConfirmText.trim().toUpperCase() !== 'WIPE'}
                onClick={handleWipeConfirm}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-medium disabled:opacity-40"
              >
                Wipe Vault
              </button>
            </div>
          </div>
        </Modal>
      </div>
    );
  }

  // 3. Unlocked Vault View
  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl sm:text-2xl font-semibold text-slate-900 dark:text-slate-100">
              Private Vault
            </h1>
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300">
              <Unlock className="w-3 h-3" />
              AES-256 Unlocked
            </span>
          </div>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            Auto-locks after 5 minutes of inactivity. Encrypted locally in your browser.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setChangePwError(null);
              setChangePwModalOpen(true);
            }}
            className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            Change Password
          </button>
          <button
            type="button"
            onClick={() => setWipeModalOpen(true)}
            className="px-3 py-2 rounded-xl border border-rose-200 dark:border-rose-500/30 text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10"
          >
            Reset Vault
          </button>
          <button
            type="button"
            onClick={onLockVault}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-medium hover:opacity-90"
          >
            <Lock className="w-3.5 h-3.5" />
            <span>Lock Now</span>
          </button>
          <button
            type="button"
            onClick={openNewItemModal}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl accent-bg text-white text-xs sm:text-sm font-medium"
          >
            <Plus className="w-4 h-4" />
            <span>Add Secret</span>
          </button>
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search vault items by title, username, or notes..."
            className="w-full pl-10 pr-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/50 text-sm text-slate-900 dark:text-slate-100 accent-ring"
          />
        </div>

        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setCategoryFilter('all')}
            className={`px-3 py-1.5 rounded-xl text-xs font-medium transition-colors ${
              categoryFilter === 'all'
                ? 'accent-bg text-white'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
            }`}
          >
            All ({vaultItems.length})
          </button>
          {VAULT_CATEGORIES.map((cat) => {
            const Icon = cat.icon;
            const count = vaultItems.filter((i) => i.category === cat.id).length;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setCategoryFilter(cat.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium transition-colors ${
                  categoryFilter === cat.id
                    ? 'accent-bg text-white'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>
                  {cat.label} ({count})
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Vault Items Grid */}
      {filteredItems.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-12 text-center">
          <Shield className="w-8 h-8 mx-auto text-slate-400 mb-3" />
          <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
            {vaultItems.length === 0 ? 'Your encrypted vault is empty.' : 'No vault items match your search.'}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 mb-4">
            Store passwords, Wi-Fi PINs, recovery codes, or sensitive notes securely offline.
          </p>
          <button
            type="button"
            onClick={openNewItemModal}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl accent-bg text-white text-xs font-medium"
          >
            <Plus className="w-4 h-4" />
            Add First Secret
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredItems.map((item) => {
            const cat = VAULT_CATEGORIES.find((c) => c.id === item.category) ?? VAULT_CATEGORIES[0];
            const CatIcon = cat.icon;
            const revealed = Boolean(revealedIds[item.id]);

            return (
              <div
                key={item.id}
                className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs space-y-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-9 h-9 rounded-xl accent-soft-bg accent-text flex items-center justify-center shrink-0">
                      <CatIcon className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                        {item.title}
                      </h3>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">{cat.label}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => openEditItemModal(item)}
                      title="Edit secret"
                      className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteItem(item)}
                      title="Delete secret"
                      className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/10"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {item.username && (
                  <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/50 text-xs">
                    <div className="min-w-0">
                      <span className="text-slate-400 mr-2">Account:</span>
                      <span className="font-medium text-slate-800 dark:text-slate-200 break-all">
                        {item.username}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => onCopyText(item.username, 'Account')}
                      className="p-1 rounded text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 shrink-0"
                      title="Copy account"
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}

                <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/50 text-xs">
                  <div className="min-w-0 flex-1">
                    <span className="text-slate-400 mr-2">Secret:</span>
                    <span className="font-mono text-slate-800 dark:text-slate-200 break-all">
                      {revealed ? item.secret : '••••••••••••'}
                    </span>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        setRevealedIds((prev) => ({ ...prev, [item.id]: !prev[item.id] }))
                      }
                      className="p-1 rounded text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                      title={revealed ? 'Hide secret' : 'Show secret'}
                    >
                      {revealed ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => onCopyText(item.secret, 'Secret')}
                      className="p-1 rounded text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                      title="Copy secret"
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {item.notes && (
                  <p className="text-xs text-slate-500 dark:text-slate-400 whitespace-pre-wrap pt-1">
                    {item.notes}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Add / Edit Vault Item Modal */}
      <Modal
        open={itemModalOpen}
        onClose={() => setItemModalOpen(false)}
        title={editingItemId ? 'Edit Encrypted Item' : 'Add Encrypted Item'}
        maxWidthClass="max-w-lg"
      >
        <form onSubmit={handleSaveItem} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Title
              </label>
              <input
                type="text"
                required
                value={itemTitle}
                onChange={(e) => setItemTitle(e.target.value)}
                placeholder="e.g., GitHub Recovery or Home Wi-Fi"
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/60 text-sm accent-ring"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Category
              </label>
              <select
                value={itemCategory}
                onChange={(e) => setItemCategory(e.target.value as VaultCategory)}
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/60 text-sm accent-ring"
              >
                {VAULT_CATEGORIES.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              Username / Account / Label (Optional)
            </label>
            <input
              type="text"
              value={itemUsername}
              onChange={(e) => setItemUsername(e.target.value)}
              placeholder="e.g., user@example.com or SSID"
              className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/60 text-sm accent-ring"
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                Secret Value / Password / PIN
              </label>
              <button
                type="button"
                onClick={() => setGeneratorOpen((o) => !o)}
                className="inline-flex items-center gap-1 text-xs font-medium accent-text hover:underline"
              >
                <Wand2 className="w-3.5 h-3.5" />
                <span>{generatorOpen ? 'Hide Generator' : 'Password Generator'}</span>
              </button>
            </div>
            <div className="relative">
              <input
                type={showItemSecret ? 'text' : 'password'}
                required
                value={itemSecret}
                onChange={(e) => setItemSecret(e.target.value)}
                placeholder="Enter secret value"
                className="w-full pl-3.5 pr-10 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/60 text-sm font-mono accent-ring"
              />
              <button
                type="button"
                onClick={() => setShowItemSecret((s) => !s)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
              >
                {showItemSecret ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {/* Built-in Strong Password Generator */}
          {generatorOpen && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/80 dark:bg-slate-800/50 p-3.5 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                  Length: {genLength} characters
                </span>
                <button
                  type="button"
                  onClick={handleGeneratePasswordIntoField}
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg accent-bg text-white text-xs font-medium"
                >
                  <RefreshCw className="w-3 h-3" />
                  <span>Generate & Fill</span>
                </button>
              </div>
              <input
                type="range"
                min={10}
                max={40}
                value={genLength}
                onChange={(e) => setGenLength(Number(e.target.value))}
                className="w-full"
              />
              <div className="flex flex-wrap gap-3 text-xs text-slate-600 dark:text-slate-300">
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={genUpper}
                    onChange={(e) => setGenUpper(e.target.checked)}
                  />
                  <span>A-Z</span>
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={genLower}
                    onChange={(e) => setGenLower(e.target.checked)}
                  />
                  <span>a-z</span>
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={genNumbers}
                    onChange={(e) => setGenNumbers(e.target.checked)}
                  />
                  <span>0-9</span>
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={genSymbols}
                    onChange={(e) => setGenSymbols(e.target.checked)}
                  />
                  <span>Symbols</span>
                </label>
              </div>
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              Extra Notes (Optional)
            </label>
            <textarea
              rows={3}
              value={itemNotes}
              onChange={(e) => setItemNotes(e.target.value)}
              placeholder="Recovery hints, security questions, or details..."
              className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/60 text-sm accent-ring"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setItemModalOpen(false)}
              className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-600 dark:text-slate-300"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-xl accent-bg text-white text-sm font-medium"
            >
              {editingItemId ? 'Save Encrypted' : 'Add to Vault'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Change Master Password Modal */}
      <Modal
        open={changePwModalOpen}
        onClose={() => setChangePwModalOpen(false)}
        title="Change Master Password"
        description="Re-encrypts all vault items with a fresh random salt and AES-256-GCM key."
        maxWidthClass="max-w-sm"
      >
        <form onSubmit={handleChangeMasterPasswordSubmit} className="space-y-3.5">
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              Current Master Password
            </label>
            <input
              type="password"
              required
              value={currentPwInput}
              onChange={(e) => setCurrentPwInput(e.target.value)}
              className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm accent-ring"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              New Master Password
            </label>
            <input
              type="password"
              required
              value={newPwInput}
              onChange={(e) => setNewPwInput(e.target.value)}
              placeholder="Minimum 6 characters"
              className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm accent-ring"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              Confirm New Password
            </label>
            <input
              type="password"
              required
              value={confirmNewPwInput}
              onChange={(e) => setConfirmNewPwInput(e.target.value)}
              className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm accent-ring"
            />
          </div>

          {changePwError && (
            <div className="rounded-xl bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/30 px-3 py-2 text-xs text-rose-700 dark:text-rose-300">
              {changePwError}
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setChangePwModalOpen(false)}
              className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-600 dark:text-slate-300"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={changePwBusy}
              className="px-4 py-2 rounded-xl accent-bg text-white text-sm font-medium disabled:opacity-50"
            >
              {changePwBusy ? 'Re-encrypting...' : 'Update Password'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Wipe & Reset Vault Confirmation */}
      <Modal
        open={wipeModalOpen}
        onClose={() => setWipeModalOpen(false)}
        title="Wipe & Reset Private Vault?"
        description="This permanently erases all encrypted vault items and removes your Master Password."
        maxWidthClass="max-w-sm"
      >
        <div className="space-y-4">
          <div className="rounded-xl bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/30 p-3 flex items-start gap-2.5 text-xs text-rose-700 dark:text-rose-300">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>Type WIPE below to confirm erasing all secrets in your Private Vault.</span>
          </div>
          <input
            type="text"
            value={wipeConfirmText}
            onChange={(e) => setWipeConfirmText(e.target.value)}
            placeholder="Type WIPE"
            className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setWipeModalOpen(false)}
              className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-600 dark:text-slate-300"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={wipeConfirmText.trim().toUpperCase() !== 'WIPE'}
              onClick={handleWipeConfirm}
              className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-medium disabled:opacity-40"
            >
              Wipe Vault
            </button>
          </div>
        </div>
      </Modal>

      {/* Delete Item Confirmation */}
      <Modal
        open={confirmDeleteItem !== null}
        onClose={() => setConfirmDeleteItem(null)}
        title="Delete Vault Item?"
        maxWidthClass="max-w-sm"
      >
        <p className="text-sm text-slate-600 dark:text-slate-300 mb-5">
          Remove{' '}
          <span className="font-semibold text-slate-900 dark:text-slate-100">
            {confirmDeleteItem?.title}
          </span>{' '}
          from your encrypted vault?
        </p>
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={() => setConfirmDeleteItem(null)}
            className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-600 dark:text-slate-300"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={async () => {
              if (confirmDeleteItem) {
                await onSaveVaultItems(vaultItems.filter((i) => i.id !== confirmDeleteItem.id));
              }
              setConfirmDeleteItem(null);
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
