import type { AuthChangeEvent, Session, User } from '@supabase/supabase-js';
import type { EncryptedVaultRecord, WorkspaceData } from '../types/workspace';
import { hydrateWorkspaceData } from './storage';
import { getSupabaseClient } from './supabase';

export type CloudSyncStatus = 'unconfigured' | 'signed_out' | 'syncing' | 'synced' | 'error';

export interface CloudWorkspaceSnapshot {
  workspace: WorkspaceData;
  encryptedVault: EncryptedVaultRecord | null;
  updatedAt: string;
}

const TABLE_NAME = 'user_workspaces';
const LAST_SYNCED_META_KEY = 'myspace_os_cloud_synced_at_v1';
const PENDING_CHANGES_KEY = 'myspace_os_cloud_pending_v1';

export function getStoredCloudSyncedAt(userId: string): string | null {
  try {
    const raw = localStorage.getItem(LAST_SYNCED_META_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Record<string, string>;
    return typeof parsed?.[userId] === 'string' ? parsed[userId] : null;
  } catch {
    return null;
  }
}

export function setStoredCloudSyncedAt(userId: string, updatedAt: string): void {
  try {
    const raw = localStorage.getItem(LAST_SYNCED_META_KEY);
    const parsed = raw ? (JSON.parse(raw) as Record<string, string>) : {};
    parsed[userId] = updatedAt;
    localStorage.setItem(LAST_SYNCED_META_KEY, JSON.stringify(parsed));
  } catch {
    // Ignore storage quota errors
  }
}

export function getStoredPendingChanges(userId: string): boolean {
  try {
    const raw = localStorage.getItem(PENDING_CHANGES_KEY);
    if (!raw) return false;
    const parsed = JSON.parse(raw) as Record<string, boolean>;
    return Boolean(parsed?.[userId]);
  } catch {
    return false;
  }
}

export function setStoredPendingChanges(userId: string, pending: boolean): void {
  try {
    const raw = localStorage.getItem(PENDING_CHANGES_KEY);
    const parsed = raw ? (JSON.parse(raw) as Record<string, boolean>) : {};
    parsed[userId] = pending;
    localStorage.setItem(PENDING_CHANGES_KEY, JSON.stringify(parsed));
  } catch {
    // Ignore storage quota errors
  }
}

export function decideCloudPullAction(params: {
  cloudUpdatedAt: string;
  localLastSyncedAt: string | null;
  hasPendingLocalChanges: boolean;
  localIsFreshStarter: boolean;
}): 'replace_from_cloud' | 'merge_and_push' | 'push_local' | 'noop' {
  const { cloudUpdatedAt, localLastSyncedAt, hasPendingLocalChanges, localIsFreshStarter } = params;
  const cloudMs = Date.parse(cloudUpdatedAt);
  const localMs = localLastSyncedAt ? Date.parse(localLastSyncedAt) : NaN;
  const cloudIsNewer =
    !Number.isNaN(cloudMs) && (Number.isNaN(localMs) || cloudMs > localMs);

  // If this device has untouched starter data, always adopt cloud state cleanly
  if (localIsFreshStarter) {
    return 'replace_from_cloud';
  }

  // If cloud is newer and this device has no unsynced edits, replace cleanly
  // (ensures edits, opening balance changes, AND deletions from other devices reflect identically!)
  if (cloudIsNewer && !hasPendingLocalChanges) {
    return 'replace_from_cloud';
  }

  // If both sides changed (e.g. offline edits on this device + edits on PC), merge and push
  if (cloudIsNewer && hasPendingLocalChanges) {
    return 'merge_and_push';
  }

  // Cloud hasn't changed since last sync, but this device has unsynced edits
  if (hasPendingLocalChanges) {
    return 'push_local';
  }

  return 'noop';
}

function isValidVaultRecord(value: unknown): value is EncryptedVaultRecord {
  if (!value || typeof value !== 'object') return false;
  const v = value as Partial<EncryptedVaultRecord>;
  return (
    v.version === 1 &&
    v.algorithm === 'AES-GCM' &&
    typeof v.ciphertext === 'string' &&
    typeof v.salt === 'string' &&
    typeof v.iv === 'string'
  );
}

export async function getActiveSession(): Promise<Session | null> {
  const client = getSupabaseClient();
  if (!client) return null;
  const { data, error } = await client.auth.getSession();
  if (error) return null;
  return data.session ?? null;
}

export function subscribeAuthChanges(
  callback: (session: Session | null, user: User | null, event?: AuthChangeEvent) => void
): () => void {
  const client = getSupabaseClient();
  if (!client) return () => {};
  const { data } = client.auth.onAuthStateChange((event, session) => {
    callback(session, session?.user ?? null, event);
  });
  return () => data.subscription.unsubscribe();
}

export async function signInWithEmail(
  email: string,
  password: string
): Promise<{ user: User; session: Session | null }> {
  const client = getSupabaseClient();
  if (!client) {
    throw new Error('Cloud sync is not configured yet. Add Supabase credentials in .env.');
  }
  const { data, error } = await client.auth.signInWithPassword({
    email: email.trim(),
    password,
  });
  if (error) throw new Error(error.message);
  if (!data.user) throw new Error('Unable to sign in with these credentials.');
  return { user: data.user, session: data.session };
}

export async function signUpWithEmail(
  email: string,
  password: string
): Promise<{ user: User | null; needsEmailConfirmation: boolean }> {
  const client = getSupabaseClient();
  if (!client) {
    throw new Error('Cloud sync is not configured yet. Add Supabase credentials in .env.');
  }
  const { data, error } = await client.auth.signUp({
    email: email.trim(),
    password,
  });
  if (error) throw new Error(error.message);
  return {
    user: data.user,
    needsEmailConfirmation: !data.session,
  };
}

export function getAuthRedirectUrl(): string | undefined {
  const configuredPublicUrl = (import.meta.env?.VITE_NEWS_API_BASE_URL as string | undefined)?.trim();
  if (typeof window !== 'undefined') {
    const origin = window.location.origin;
    // Inside Capacitor APK origin is https://localhost (not reachable from email link)
    if (origin && !/^https?:\/\/localhost$/i.test(origin)) {
      return origin;
    }
  }
  if (configuredPublicUrl && /^https?:\/\//i.test(configuredPublicUrl)) {
    return configuredPublicUrl.replace(/\/+$/, '');
  }
  return undefined;
}

export async function sendPasswordResetEmail(email: string): Promise<void> {
  const client = getSupabaseClient();
  if (!client) {
    throw new Error('Cloud sync is not configured yet.');
  }
  const redirectTo = getAuthRedirectUrl();
  const { error } = await client.auth.resetPasswordForEmail(
    email.trim(),
    redirectTo ? { redirectTo } : undefined
  );
  if (error) throw new Error(error.message);
}

export async function updateAccountPassword(newPassword: string): Promise<void> {
  const client = getSupabaseClient();
  if (!client) {
    throw new Error('Cloud sync is not configured yet.');
  }
  const { error } = await client.auth.updateUser({ password: newPassword });
  if (error) throw new Error(error.message);
}

export async function signOutAccount(): Promise<void> {
  const client = getSupabaseClient();
  if (!client) return;
  const { error } = await client.auth.signOut();
  if (error) throw new Error(error.message);
}

export async function fetchCloudWorkspace(
  userId: string
): Promise<CloudWorkspaceSnapshot | null> {
  const client = getSupabaseClient();
  if (!client) return null;

  const { data, error } = await client
    .from(TABLE_NAME)
    .select('workspace, encrypted_vault, updated_at')
    .eq('user_id', userId)
    .maybeSingle();

  if (error) {
    throw new Error(`Cloud load failed: ${error.message}`);
  }
  if (!data || !data.workspace) return null;

  return {
    workspace: hydrateWorkspaceData(data.workspace as Partial<WorkspaceData>, {
      useStarterFallbacks: false,
    }),
    encryptedVault: isValidVaultRecord(data.encrypted_vault) ? data.encrypted_vault : null,
    updatedAt: typeof data.updated_at === 'string' ? data.updated_at : new Date().toISOString(),
  };
}

/**
 * Strips device-local data (Files metadata/blobs) so uploaded files NEVER sync to Supabase.
 * Each device keeps its own local folder/storage independently.
 */
export function stripLocalOnlyFieldsForCloud(workspace: WorkspaceData): WorkspaceData {
  return {
    ...workspace,
    files: [],
  };
}

export async function pushCloudWorkspace(
  userId: string,
  workspace: WorkspaceData,
  encryptedVault: EncryptedVaultRecord | null
): Promise<string> {
  const client = getSupabaseClient();
  if (!client) {
    throw new Error('Cloud sync is not configured.');
  }

  const updatedAt = new Date().toISOString();
  const cloudSafeWorkspace = stripLocalOnlyFieldsForCloud(workspace);
  const { error } = await client.from(TABLE_NAME).upsert(
    {
      user_id: userId,
      workspace: cloudSafeWorkspace,
      encrypted_vault: encryptedVault,
      updated_at: updatedAt,
    },
    { onConflict: 'user_id' }
  );

  if (error) {
    throw new Error(`Cloud sync failed: ${error.message}`);
  }
  return updatedAt;
}

/**
 * Checks whether a workspace still looks like untouched starter data so
 * signing into an existing cloud account cleanly loads cloud data instead of
 * overwriting it with starter notes/tasks.
 */
export function isFreshStarterWorkspace(ws: WorkspaceData): boolean {
  const hasOnlyStarterNotes = ws.notes.every((n) => n.id === 'note_welcome' || n.id === 'note_quick_links');
  const hasOnlyStarterTasks = ws.tasks.every((t) => t.id === 'task_1' || t.id === 'task_2');
  const hasCustomFinance =
    ws.transactions.length > 0 ||
    (ws.recurringBills?.length ?? 0) > 0 ||
    (ws.fuelLogs?.length ?? 0) > 0;
  const hasOpeningBalance =
    (ws.settings.financeOpeningBalances?.online ?? 0) !== 0 ||
    (ws.settings.financeOpeningBalances?.cash ?? 0) !== 0;
  const hasCustomAi = ws.aiConversations.length > 0;
  const hasCustomMarkets =
    (ws.marketHoldings?.length ?? 0) > 0 || (ws.marketJournal?.length ?? 0) > 0;
  return (
    hasOnlyStarterNotes &&
    hasOnlyStarterTasks &&
    !hasCustomFinance &&
    !hasOpeningBalance &&
    !hasCustomAi &&
    !hasCustomMarkets
  );
}
