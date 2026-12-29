import type { Session, User } from '@supabase/supabase-js';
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
  callback: (session: Session | null, user: User | null) => void
): () => void {
  const client = getSupabaseClient();
  if (!client) return () => {};
  const { data } = client.auth.onAuthStateChange((_event, session) => {
    callback(session, session?.user ?? null);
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

export async function sendPasswordResetEmail(email: string): Promise<void> {
  const client = getSupabaseClient();
  if (!client) {
    throw new Error('Cloud sync is not configured yet.');
  }
  const { error } = await client.auth.resetPasswordForEmail(email.trim());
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
  const hasCustomFinance = ws.transactions.length > 0;
  const hasCustomAi = ws.aiConversations.length > 0;
  return (
    hasOnlyStarterNotes &&
    hasOnlyStarterTasks &&
    !hasCustomFinance &&
    !hasCustomAi
  );
}
