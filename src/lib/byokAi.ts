import type { AiSourceReference, RecurringBill } from '../types/workspace';
import { formatCurrency, calculateWalletBalances, getMonthKey, calculateMonthlySummary } from './finance';
import type { AiAssistantResponse, LocalAiWorkspaceContext } from './localAi';

export type ByokProviderId = 'local' | 'gemini' | 'groq';

export interface ByokAiConfig {
  provider: ByokProviderId;
  apiKey: string;
  model: string;
}

export const BYOK_AI_CONFIG_KEY = 'myspace_os_byok_ai_config_v1';

export const DEFAULT_BYOK_MODELS: Record<Exclude<ByokProviderId, 'local'>, string> = {
  gemini: 'gemini-2.5-flash',
  groq: 'llama-3.3-70b-versatile',
};

const VAULT_PRIVACY_PATTERN =
  /\b(private\s+vault|vault|master\s+password|password|passwords|passcode|pin\s+code|wi-?fi\s+pin|secret|secrets|api\s+key|recovery\s+code)\b/i;

export function loadByokAiConfig(): ByokAiConfig {
  try {
    const raw = localStorage.getItem(BYOK_AI_CONFIG_KEY);
    if (!raw) return { provider: 'local', apiKey: '', model: '' };
    const parsed = JSON.parse(raw) as Partial<ByokAiConfig>;
    const provider: ByokProviderId =
      parsed.provider === 'gemini' || parsed.provider === 'groq' ? parsed.provider : 'local';
    return {
      provider,
      apiKey: typeof parsed.apiKey === 'string' ? parsed.apiKey : '',
      model: typeof parsed.model === 'string' ? parsed.model : '',
    };
  } catch {
    return { provider: 'local', apiKey: '', model: '' };
  }
}

export function saveByokAiConfig(config: ByokAiConfig): void {
  try {
    localStorage.setItem(BYOK_AI_CONFIG_KEY, JSON.stringify(config));
  } catch {
    // Ignore storage quota errors
  }
}

export function getAiProviderLabel(config: ByokAiConfig): string {
  if (config.provider === 'gemini' && config.apiKey.trim()) return 'Gemini AI (BYOK)';
  if (config.provider === 'groq' && config.apiKey.trim()) return 'Groq AI (BYOK)';
  return 'Local Offline AI';
}

export function buildSafeWorkspaceSummary(
  context: LocalAiWorkspaceContext & { recurringBills?: RecurringBill[] }
): { summaryText: string; sources: AiSourceReference[] } {
  const currency = context.currency || '₹';
  const monthKey = getMonthKey(context.referenceDate ?? new Date());
  const wallet = calculateWalletBalances(context.transactions);
  const monthly = calculateMonthlySummary(context.transactions, monthKey);
  const activeTasks = context.tasks.filter((t) => !t.done);
  const sources: AiSourceReference[] = [];

  const noteLines = context.notes.slice(0, 10).map((n) => {
    sources.push({ id: n.id, kind: 'note', title: n.title });
    const snippet = n.body.replace(/\s+/g, ' ').slice(0, 160);
    return `- ${n.title}${n.dueDate ? ` (due ${n.dueDate})` : ''}: ${snippet}`;
  });

  const taskLines = activeTasks.slice(0, 12).map((t) => {
    sources.push({ id: t.id, kind: 'task', title: t.title });
    return `- [${t.priority.toUpperCase()}] ${t.title}${t.dueDate ? ` (due ${t.dueDate}${t.dueTime ? ` ${t.dueTime}` : ''})` : ''}`;
  });

  const billLines = (context.recurringBills ?? []).slice(0, 10).map(
    (b) => `- ${b.title}: ${formatCurrency(b.amount, currency)} on day ${b.dueDay} (${b.lastPaidMonth === monthKey ? 'Paid' : 'Pending'})`
  );

  const summaryText = [
    `Workspace snapshot (Private Vault is NEVER included):`,
    `Finance (${monthKey}): Income ${formatCurrency(monthly.totalIncome, currency)}, Expenses ${formatCurrency(monthly.totalExpenses, currency)}, Net ${formatCurrency(monthly.balance, currency)}. Bank Net Δ ${formatCurrency(wallet.onlineBalance, currency)}, Cash Net Δ ${formatCurrency(wallet.cashBalance, currency)}.`,
    billLines.length > 0 ? `Recurring Bills/EMIs:\n${billLines.join('\n')}` : '',
    taskLines.length > 0 ? `Active Tasks (${activeTasks.length}):\n${taskLines.join('\n')}` : 'Active Tasks: None',
    noteLines.length > 0 ? `Notes (${context.notes.length} total, showing up to 10):\n${noteLines.join('\n')}` : 'Notes: None',
  ]
    .filter(Boolean)
    .join('\n\n');

  return { summaryText, sources };
}

export async function queryByokAi(
  query: string,
  config: ByokAiConfig,
  context: LocalAiWorkspaceContext & { recurringBills?: RecurringBill[] }
): Promise<AiAssistantResponse> {
  if (VAULT_PRIVACY_PATTERN.test(query)) {
    return {
      content:
        'For your security, the AI Assistant never sends or answers questions about Private Vault items, passwords, PINs, API keys, or Master Passwords.',
      sources: [],
      referencedIds: [],
    };
  }

  const apiKey = config.apiKey.trim();
  if (!apiKey) {
    throw new Error('Add your API key in AI Settings first, or switch back to Local Offline AI.');
  }

  const { summaryText, sources } = buildSafeWorkspaceSummary(context);
  const systemPrompt =
    'You are the personal assistant inside MySpace OS. Be concise, practical, and reply in the same language the user writes (including Gujarati in Latin script if they write that way). Never ask for or invent passwords or Private Vault data.\n\n' +
    summaryText;

  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), 20_000);

  try {
    if (config.provider === 'gemini') {
      const model = config.model.trim() || DEFAULT_BYOK_MODELS.gemini;
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemPrompt }] },
          contents: [{ role: 'user', parts: [{ text: query }] }],
        }),
        signal: controller.signal,
      });
      if (!res.ok) {
        throw new Error(`Gemini API error (${res.status}). Check your API key or model name.`);
      }
      const data = (await res.json()) as {
        candidates?: { content?: { parts?: { text?: string }[] } }[];
      };
      const text =
        data.candidates?.[0]?.content?.parts
          ?.map((p) => p.text ?? '')
          .join('')
          .trim() || '';
      if (!text) {
        throw new Error('Gemini returned an empty response.');
      }
      return {
        content: text,
        sources: sources.slice(0, 5),
        referencedIds: sources.slice(0, 5).map((s) => s.id),
      };
    }

    if (config.provider === 'groq') {
      const model = config.model.trim() || DEFAULT_BYOK_MODELS.groq;
      const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model,
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: query },
          ],
          temperature: 0.4,
        }),
        signal: controller.signal,
      });
      if (!res.ok) {
        throw new Error(`Groq API error (${res.status}). Check your API key or model name.`);
      }
      const data = (await res.json()) as {
        choices?: { message?: { content?: string } }[];
      };
      const text = data.choices?.[0]?.message?.content?.trim() || '';
      if (!text) {
        throw new Error('Groq returned an empty response.');
      }
      return {
        content: text,
        sources: sources.slice(0, 5),
        referencedIds: sources.slice(0, 5).map((s) => s.id),
      };
    }

    throw new Error('Unsupported AI provider.');
  } finally {
    window.clearTimeout(timeoutId);
  }
}
