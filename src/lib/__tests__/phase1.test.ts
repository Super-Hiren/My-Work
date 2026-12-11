import { beforeEach, describe, expect, it } from 'vitest';
import {
  buildBackupPayload,
  mergeWorkspaces,
  parseBackupFile,
} from '../backup';
import {
  WORKSPACE_STORAGE_KEY,
  createStarterWorkspaceData,
  getTodayKey,
  hydrateWorkspaceData,
  loadWorkspaceData,
} from '../storage';
import {
  clearAllFileBlobs,
  deleteFileBlob,
  getFileBlob,
  isIndexedDbAvailable,
  listStoredFileIds,
  putFileBlob,
} from '../filesDb';
import { encryptVaultItems } from '../crypto';

function createMockIndexedDbFactory(): IDBFactory {
  const stores = new Map<string, Map<string, unknown>>();

  function makeRequest<T>(executor: () => T): IDBRequest<T> {
    const req: Partial<IDBRequest<T>> = {
      onsuccess: null,
      onerror: null,
    };
    queueMicrotask(() => {
      try {
        (req as { result: T }).result = executor();
        req.onsuccess?.call(req as IDBRequest<T>, new Event('success'));
      } catch (err) {
        (req as { error: DOMException }).error =
          err instanceof DOMException ? err : new DOMException(String(err));
        req.onerror?.call(req as IDBRequest<T>, new Event('error'));
      }
    });
    return req as IDBRequest<T>;
  }

  const factory: Partial<IDBFactory> = {
    open(name: string) {
      if (!stores.has(name)) {
        stores.set(name, new Map());
      }
      const storeMap = stores.get(name)!;
      const openReq: Partial<IDBOpenDBRequest> = {
        onupgradeneeded: null,
        onsuccess: null,
        onerror: null,
      };

      const fakeDb: Partial<IDBDatabase> = {
        objectStoreNames: {
          contains: () => true,
        } as unknown as DOMStringList,
        createObjectStore: () => ({} as IDBObjectStore),
        close: () => {},
        transaction: () => {
          const tx: Partial<IDBTransaction> = {
            oncomplete: null,
            onerror: null,
            onabort: null,
            objectStore: () =>
              ({
                put: (value: { id: string }) => {
                  const req = makeRequest(() => {
                    storeMap.set(value.id, value);
                    return value.id as IDBValidKey;
                  });
                  queueMicrotask(() => tx.oncomplete?.call(tx as IDBTransaction, new Event('complete')));
                  return req;
                },
                get: (key: IDBValidKey) => {
                  const req = makeRequest(() => storeMap.get(String(key)));
                  queueMicrotask(() => tx.oncomplete?.call(tx as IDBTransaction, new Event('complete')));
                  return req;
                },
                delete: (key: IDBValidKey) => {
                  const req = makeRequest(() => {
                    storeMap.delete(String(key));
                    return undefined;
                  });
                  queueMicrotask(() => tx.oncomplete?.call(tx as IDBTransaction, new Event('complete')));
                  return req;
                },
                getAllKeys: () => {
                  const req = makeRequest(() => Array.from(storeMap.keys()) as IDBValidKey[]);
                  queueMicrotask(() => tx.oncomplete?.call(tx as IDBTransaction, new Event('complete')));
                  return req;
                },
                clear: () => {
                  const req = makeRequest(() => {
                    storeMap.clear();
                    return undefined;
                  });
                  queueMicrotask(() => tx.oncomplete?.call(tx as IDBTransaction, new Event('complete')));
                  return req;
                },
              }) as unknown as IDBObjectStore,
          };
          return tx as IDBTransaction;
        },
      };

      queueMicrotask(() => {
        (openReq as { result: IDBDatabase }).result = fakeDb as IDBDatabase;
        openReq.onupgradeneeded?.call(
          openReq as IDBOpenDBRequest,
          new Event('upgradeneeded') as IDBVersionChangeEvent
        );
        openReq.onsuccess?.call(openReq as IDBOpenDBRequest, new Event('success'));
      });

      return openReq as IDBOpenDBRequest;
    },
  };

  return factory as IDBFactory;
}

describe('Phase 1 Workspace Hydration & Migration', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('migrates legacy v1 localStorage data without losing existing user items and safely initializes new fields', () => {
    const legacyV1Payload = {
      folders: [{ id: 'f_custom', name: 'Personal', emoji: '🏠', createdAt: '2026-12-01T00:00:00.000Z' }],
      notes: [
        {
          id: 'n_custom',
          title: 'Existing User Note',
          folderId: 'f_custom',
          tags: ['important'],
          body: 'Keep this safe',
          checklist: [],
          pinned: true,
          dueDate: null,
          createdAt: '2026-12-01T00:00:00.000Z',
          updatedAt: '2026-12-01T00:00:00.000Z',
        },
      ],
      tasks: [
        {
          id: 't_custom',
          title: 'Existing User Task',
          priority: 'high',
          dueDate: '2026-12-12',
          done: false,
          createdAt: '2026-12-01T00:00:00.000Z',
          completedAt: null,
        },
      ],
      habits: [],
      focusStats: {
        date: '2026-12-01',
        completedCount: 3,
      },
      settings: {
        workspaceName: 'Hiren OS',
        userName: 'Hiren',
        theme: 'dark',
        accentColor: 'emerald',
      },
    };

    const rawBefore = JSON.stringify(legacyV1Payload);
    localStorage.setItem(WORKSPACE_STORAGE_KEY, rawBefore);

    const hydrated = loadWorkspaceData();

    // Preserves all existing user data
    expect(hydrated.folders).toHaveLength(1);
    expect(hydrated.folders[0].name).toBe('Personal');
    expect(hydrated.notes).toHaveLength(1);
    expect(hydrated.notes[0].title).toBe('Existing User Note');
    expect(hydrated.tasks).toHaveLength(1);
    expect(hydrated.tasks[0].title).toBe('Existing User Task');
    expect(hydrated.settings.workspaceName).toBe('Hiren OS');
    expect(hydrated.settings.theme).toBe('dark');
    expect(hydrated.settings.overviewWidgets.greetingAndDump).toBe(true);

    // Archives previous-day focus count into activityHistory
    expect(hydrated.focusStats).toEqual({ date: getTodayKey(), completedCount: 0 });
    expect(hydrated.activityHistory['2026-12-01']).toEqual({
      date: '2026-12-01',
      focusSessions: 3,
      focusMinutes: 75,
      tasksCompleted: 0,
      habitsCompleted: 0,
    });

    // Safe defaults for new Phase 1 module collections
    expect(hydrated.events).toEqual([]);
    expect(hydrated.projects).toEqual([]);
    expect(hydrated.transactions).toEqual([]);
    expect(hydrated.budgets).toEqual([]);
    expect(hydrated.files).toEqual([]);
    expect(hydrated.aiConversations).toEqual([]);

    // Did not overwrite existing localStorage payload during load
    expect(localStorage.getItem(WORKSPACE_STORAGE_KEY)).toBe(rawBefore);
  });

  it('handles corrupted non-array fields gracefully during hydration', () => {
    const corrupted = {
      folders: [],
      notes: 'invalid' as unknown as [],
      events: 123 as unknown as [],
      activityHistory: ['bad'] as unknown as Record<string, never>,
    };
    const hydrated = hydrateWorkspaceData(corrupted);
    expect(hydrated.folders.length).toBeGreaterThan(0);
    expect(Array.isArray(hydrated.notes)).toBe(true);
    expect(hydrated.events).toEqual([]);
    expect(hydrated.activityHistory).toEqual({});
  });
});

describe('Phase 1 v1 & v2 Backup Support', () => {
  it('parses legacy v1 backups cleanly and hydrates missing Phase 1 fields', async () => {
    const encrypted = await encryptVaultItems([], 'VaultPass#1');
    const v1Json = JSON.stringify({
      app: 'MySpace OS',
      schemaVersion: 1,
      exportedAt: '2026-12-05T10:00:00.000Z',
      workspace: {
        folders: [{ id: 'f_1', name: 'Work', emoji: '💼', createdAt: '2026-12-01T00:00:00.000Z' }],
        notes: [
          {
            id: 'n_1',
            title: 'V1 Note',
            folderId: 'f_1',
            tags: [],
            body: 'From v1',
            checklist: [],
            pinned: false,
            dueDate: null,
            createdAt: '2026-12-01T00:00:00.000Z',
            updatedAt: '2026-12-01T00:00:00.000Z',
          },
        ],
        tasks: [],
        habits: [],
      },
      encryptedVault: encrypted,
    });

    const parsed = parseBackupFile(v1Json);
    expect(parsed.schemaVersion).toBe(1);
    expect(parsed.workspace.notes[0].title).toBe('V1 Note');
    expect(parsed.workspace.events).toEqual([]);
    expect(parsed.workspace.projects).toEqual([]);
    expect(parsed.workspace.transactions).toEqual([]);
    expect(parsed.workspace.budgets).toEqual([]);
    expect(parsed.workspace.files).toEqual([]);
    expect(parsed.workspace.activityHistory).toEqual({});
    expect(parsed.workspace.aiConversations).toEqual([]);
    expect(parsed.encryptedVault?.ciphertext).toBe(encrypted.ciphertext);
  });

  it('exports v2 backups, round-trips all Phase 1 fields, and merges without losing local data', () => {
    const current = createStarterWorkspaceData();
    current.events.push({
      id: 'ev_local',
      title: 'Local Sync',
      date: '2026-12-12',
      startTime: '10:00',
      endTime: '10:30',
      allDay: false,
      category: 'meeting',
      notes: '',
      createdAt: '2026-12-10T00:00:00.000Z',
      updatedAt: '2026-12-10T00:00:00.000Z',
    });
    current.activityHistory['2026-12-10'] = {
      date: '2026-12-10',
      focusSessions: 4,
      focusMinutes: 100,
      tasksCompleted: 3,
      habitsCompleted: 2,
    };

    const incoming = createStarterWorkspaceData();
    incoming.projects.push({
      id: 'proj_1',
      name: 'MySpace v2',
      description: 'Core workspace',
      emoji: '🚀',
      color: 'indigo',
      status: 'active',
      targetDate: '2026-12-31',
      milestones: [{ id: 'ms_1', title: 'Phase 1', dueDate: null, done: true }],
      createdAt: '2026-12-10T00:00:00.000Z',
      updatedAt: '2026-12-10T00:00:00.000Z',
    });
    incoming.transactions.push({
      id: 'tx_1',
      type: 'expense',
      amount: 450,
      category: 'Food',
      description: 'Lunch',
      date: '2026-12-10',
      recurring: false,
      createdAt: '2026-12-10T00:00:00.000Z',
    });
    incoming.budgets.push({
      id: 'bd_1',
      category: 'Food',
      monthlyLimit: 5000,
      month: '2026-12',
      createdAt: '2026-12-10T00:00:00.000Z',
    });
    incoming.files.push({
      id: 'file_1',
      name: 'roadmap.pdf',
      mimeType: 'application/pdf',
      size: 2048,
      tags: ['docs'],
      createdAt: '2026-12-10T00:00:00.000Z',
      updatedAt: '2026-12-10T00:00:00.000Z',
    });
    incoming.aiConversations.push({
      id: 'ai_1',
      title: 'Planning',
      mode: 'local',
      messages: [
        {
          id: 'msg_1',
          role: 'user',
          content: 'What is due this week?',
          createdAt: '2026-12-10T00:00:00.000Z',
        },
      ],
      createdAt: '2026-12-10T00:00:00.000Z',
      updatedAt: '2026-12-10T00:00:00.000Z',
    });
    incoming.activityHistory['2026-12-10'] = {
      date: '2026-12-10',
      focusSessions: 2,
      focusMinutes: 50,
      tasksCompleted: 5,
      habitsCompleted: 1,
    };
    incoming.activityHistory['2026-12-09'] = {
      date: '2026-12-09',
      focusSessions: 1,
      focusMinutes: 25,
      tasksCompleted: 1,
      habitsCompleted: 1,
    };

    const payload = buildBackupPayload(incoming, null);
    expect(payload.schemaVersion).toBe(2);

    const parsed = parseBackupFile(JSON.stringify(payload));
    expect(parsed.schemaVersion).toBe(2);
    expect(parsed.workspace.projects).toHaveLength(1);
    expect(parsed.workspace.transactions).toHaveLength(1);
    expect(parsed.workspace.budgets).toHaveLength(1);
    expect(parsed.workspace.files).toHaveLength(1);
    expect(parsed.workspace.aiConversations).toHaveLength(1);

    const merged = mergeWorkspaces(current, parsed.workspace);
    expect(merged.events.some((e) => e.id === 'ev_local')).toBe(true);
    expect(merged.projects.some((p) => p.id === 'proj_1')).toBe(true);
    expect(merged.transactions.some((t) => t.id === 'tx_1')).toBe(true);
    expect(merged.budgets.some((b) => b.id === 'bd_1')).toBe(true);
    expect(merged.files.some((f) => f.id === 'file_1')).toBe(true);
    expect(merged.aiConversations.some((c) => c.id === 'ai_1')).toBe(true);
    expect(merged.activityHistory['2026-12-10']).toEqual({
      date: '2026-12-10',
      focusSessions: 4,
      focusMinutes: 100,
      tasksCompleted: 5,
      habitsCompleted: 2,
    });
    expect(merged.activityHistory['2026-12-09']?.focusSessions).toBe(1);
  });

  it('rejects unsupported schema versions and corrupted optional v2 arrays', () => {
    expect(() =>
      parseBackupFile(
        JSON.stringify({
          app: 'MySpace OS',
          schemaVersion: 3,
          workspace: createStarterWorkspaceData(),
        })
      )
    ).toThrow();

    expect(() =>
      parseBackupFile(
        JSON.stringify({
          app: 'MySpace OS',
          schemaVersion: 2,
          workspace: {
            ...createStarterWorkspaceData(),
            projects: 'not-an-array',
          },
        })
      )
    ).toThrow();
  });
});

describe('Phase 1 IndexedDB File Blob Storage', () => {
  it('stores, retrieves, lists, deletes, and clears file blobs using IndexedDB', async () => {
    const mockIdb = createMockIndexedDbFactory();
    expect(isIndexedDbAvailable(mockIdb)).toBe(true);

    const blob = new Blob(['hello myspace'], { type: 'text/plain' });
    const putOk = await putFileBlob('file_abc', blob, mockIdb);
    expect(putOk).toBe(true);

    const fetched = await getFileBlob('file_abc', mockIdb);
    expect(fetched).not.toBeNull();
    expect(fetched?.size).toBe(blob.size);

    const ids = await listStoredFileIds(mockIdb);
    expect(ids).toEqual(['file_abc']);

    const delOk = await deleteFileBlob('file_abc', mockIdb);
    expect(delOk).toBe(true);
    expect(await getFileBlob('file_abc', mockIdb)).toBeNull();

    await putFileBlob('file_1', blob, mockIdb);
    await putFileBlob('file_2', blob, mockIdb);
    expect(await listStoredFileIds(mockIdb)).toHaveLength(2);
    expect(await clearAllFileBlobs(mockIdb)).toBe(true);
    expect(await listStoredFileIds(mockIdb)).toEqual([]);
  });

  it('fails safely without throwing when IndexedDB is unavailable', async () => {
    expect(isIndexedDbAvailable(undefined)).toBe(false);
    const blob = new Blob(['test']);
    expect(await putFileBlob('f1', blob)).toBe(false);
    expect(await getFileBlob('f1')).toBeNull();
    expect(await listStoredFileIds()).toEqual([]);
    expect(await deleteFileBlob('f1')).toBe(false);
    expect(await clearAllFileBlobs()).toBe(false);
  });
});
