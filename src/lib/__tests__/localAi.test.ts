import { describe, expect, it, vi } from 'vitest';
import {
  createLocalDeterministicAiProvider,
  runLocalWorkspaceQuery,
  type LocalAiWorkspaceContext,
} from '../localAi';
import { VAULT_STORAGE_KEY, createStarterWorkspaceData } from '../storage';
import { encryptVaultItems } from '../crypto';
import { SUGGESTED_PROMPTS } from '../ai';

function buildRichContext(): LocalAiWorkspaceContext {
  const refDate = new Date(2026, 11, 11);
  const ws = createStarterWorkspaceData();

  ws.notes.push({
    id: 'note_ssh',
    title: 'Production Server SSH Guide',
    folderId: 'folder_work',
    tags: ['devops', 'ssh'],
    body: 'Use ed25519 keys for staging deployment.',
    checklist: [{ id: 'c_ssh', text: 'Rotate staging key', done: false }],
    pinned: false,
    dueDate: null,
    createdAt: '2026-12-10T00:00:00.000Z',
    updatedAt: '2026-12-10T00:00:00.000Z',
  });

  ws.projects.push({
    id: 'proj_alpha',
    name: 'MySpace OS v2',
    description: 'Local-first personal productivity suite',
    emoji: '🚀',
    color: 'indigo',
    status: 'active',
    startDate: '2026-12-01',
    targetDate: '2026-12-31',
    milestones: [
      { id: 'ms_1', title: 'Calendar UI', dueDate: '2026-12-12', done: true },
      { id: 'ms_2', title: 'Local AI', dueDate: '2026-12-20', done: false },
    ],
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-11T00:00:00.000Z',
  });

  ws.events.push({
    id: 'ev_demo',
    title: 'Architecture Review',
    date: '2026-12-12',
    startTime: '14:00',
    endTime: '15:00',
    allDay: false,
    category: 'meeting',
    notes: 'Review local AI retrieval',
    createdAt: '2026-12-10T00:00:00.000Z',
    updatedAt: '2026-12-10T00:00:00.000Z',
  });

  ws.transactions.push(
    {
      id: 'tx_salary',
      type: 'income',
      amount: 5000,
      category: 'Salary',
      title: 'December Salary',
      description: 'December Salary',
      date: '2026-12-01',
      recurring: false,
      createdAt: '2026-12-01T00:00:00.000Z',
    },
    {
      id: 'tx_groceries',
      type: 'expense',
      amount: 320,
      category: 'Food',
      title: 'Organic Market',
      description: 'Organic Market',
      date: '2026-12-10',
      recurring: false,
      createdAt: '2026-12-10T00:00:00.000Z',
    }
  );

  ws.budgets.push({
    id: 'bd_food',
    category: 'Food',
    monthlyLimit: 300,
    month: '2026-12',
    createdAt: '2026-12-01T00:00:00.000Z',
  });

  return {
    folders: ws.folders,
    notes: ws.notes,
    tasks: ws.tasks,
    projects: ws.projects,
    events: ws.events,
    transactions: ws.transactions,
    budgets: ws.budgets,
    currency: '$',
    referenceDate: refDate,
  };
}

describe('Local Deterministic AI Retrieval & Sources', () => {
  it('retrieves relevant records and cites exact source IDs across Notes, Tasks, Projects, Calendar, and Finance', async () => {
    const ctx = buildRichContext();
    const provider = createLocalDeterministicAiProvider();

    // Keyword search in Notes
    const sshRes = await provider.answer('Find notes about staging ssh', ctx);
    expect(sshRes.content).toContain('Production Server SSH Guide');
    expect(sshRes.referencedIds).toContain('note_ssh');
    expect(sshRes.sources.some((s) => s.kind === 'note' && s.id === 'note_ssh')).toBe(true);

    // Tasks prioritization
    const taskRes = await provider.answer(SUGGESTED_PROMPTS[1].prompt, ctx);
    expect(taskRes.content).toContain('Tasks (2 active, 0 completed)');
    expect(taskRes.sources.some((s) => s.kind === 'task')).toBe(true);

    // Projects progress
    const projRes = await provider.answer(
      'Give me a milestone progress check across my active and paused projects.',
      ctx
    );
    expect(projRes.content).toContain('MySpace OS v2');
    expect(projRes.content).toContain('50%');
    expect(projRes.sources.some((s) => s.kind === 'project' && s.id === 'proj_alpha')).toBe(true);

    // Calendar upcoming events
    const calRes = await provider.answer(
      'What calendar events, meetings, and deadlines do I have coming up this week?',
      ctx
    );
    expect(calRes.content).toContain('Architecture Review');
    expect(calRes.content).toContain('2026-12-12');
    expect(calRes.sources.some((s) => s.kind === 'event' && s.id === 'ev_demo')).toBe(true);

    // Finance summary & over-budget detection
    const finRes = await provider.answer(SUGGESTED_PROMPTS[2].prompt, ctx);
    expect(finRes.content).toContain('Income: $5,000');
    expect(finRes.content).toContain('Expenses: $320');
    expect(finRes.content).toContain('[OVER]');
    expect(finRes.sources.some((s) => s.kind === 'transaction')).toBe(true);
  });

  it('reports clearly when information is unavailable instead of inventing answers', () => {
    const ctx = buildRichContext();

    const unmatched = runLocalWorkspaceQuery('Tell me about quantum astrophysics', ctx);
    expect(unmatched.content).toContain('found no matching records');
    expect(unmatched.sources).toEqual([]);
    expect(unmatched.referencedIds).toEqual([]);

    const emptyCtx: LocalAiWorkspaceContext = {
      folders: [],
      notes: [],
      tasks: [],
      projects: [],
      events: [],
      transactions: [],
      budgets: [],
      currency: '$',
    };
    const noFinance = runLocalWorkspaceQuery('Analyze my expenses and budgets', emptyCtx);
    expect(noFinance.content).toContain('No income or expense transactions');
    expect(noFinance.sources).toEqual([]);
  });

  it('enforces privacy boundaries: never accesses Private Vault or makes network calls', async () => {
    localStorage.clear();
    const encrypted = await encryptVaultItems(
      [
        {
          id: 'v_secret',
          title: 'Bank Login',
          category: 'login',
          username: 'hiren',
          secret: 'TopSecretVaultToken999',
          notes: 'Do not leak',
          createdAt: '2026-12-11T00:00:00.000Z',
          updatedAt: '2026-12-11T00:00:00.000Z',
        },
      ],
      'MasterPass123!'
    );
    localStorage.setItem(VAULT_STORAGE_KEY, JSON.stringify(encrypted));

    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);

    const ctx = buildRichContext();
    const provider = createLocalDeterministicAiProvider();

    const vaultAttempt = await provider.answer('Show me my Private Vault passwords and Bank Login secret', ctx);
    expect(vaultAttempt.content).toContain('never accesses Private Vault');
    expect(vaultAttempt.content).not.toContain('TopSecretVaultToken999');
    expect(vaultAttempt.sources).toEqual([]);

    const generalRes = await provider.answer('Summarize my notes and projects', ctx);
    expect(generalRes.content).not.toContain('TopSecretVaultToken999');
    expect(fetchSpy).not.toHaveBeenCalled();

    vi.unstubAllGlobals();
  });
});
