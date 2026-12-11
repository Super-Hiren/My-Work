import type {
  AiSourceKind,
  AiSourceReference,
  CalendarEvent,
  FinanceBudget,
  FinanceTransaction,
  Folder,
  Note,
  Project,
  Task,
} from '../types/workspace';
import { formatEventTimeRange, getEventsInDateRange, sortEventsByTime } from './calendar';
import {
  calculateMonthlySummary,
  calculateSpendingByCategory,
  evaluateCategoryBudgets,
  formatCurrency,
  getMonthKey,
  getTransactionNotes,
  getTransactionTitle,
} from './finance';
import { calculateProjectProgress, sortProjects } from './projects';
import { addDaysKey, getTodayKey } from './storage';

/**
 * Strictly non-sensitive workspace context passed to the AI provider.
 * Private Vault records and Master Passwords are never included here.
 */
export interface LocalAiWorkspaceContext {
  folders: Folder[];
  notes: Note[];
  tasks: Task[];
  projects: Project[];
  events: CalendarEvent[];
  transactions: FinanceTransaction[];
  budgets: FinanceBudget[];
  currency: string;
  referenceDate?: Date;
}

export interface AiAssistantResponse {
  content: string;
  sources: AiSourceReference[];
  referencedIds: string[];
}

export interface AiAssistantProvider {
  readonly id: string;
  readonly label: string;
  answer(query: string, context: LocalAiWorkspaceContext): Promise<AiAssistantResponse>;
}

const STOP_WORDS = new Set([
  'a',
  'active',
  'an',
  'and',
  'any',
  'are',
  'as',
  'at',
  'about',
  'across',
  'all',
  'analyze',
  'be',
  'by',
  'can',
  'categories',
  'category',
  'check',
  'coming',
  'completed',
  'create',
  'daily',
  'date',
  'do',
  'due',
  'execution',
  'find',
  'for',
  'from',
  'get',
  'give',
  'had',
  'has',
  'have',
  'how',
  'i',
  'if',
  'in',
  'into',
  'is',
  'it',
  'item',
  'items',
  'key',
  'list',
  'make',
  'many',
  'me',
  'monthly',
  'much',
  'my',
  'of',
  'on',
  'open',
  'or',
  'order',
  'paused',
  'please',
  'rate',
  'review',
  'search',
  'show',
  'so',
  'some',
  'status',
  'suggest',
  'summarize',
  'summary',
  'tell',
  'that',
  'the',
  'their',
  'them',
  'there',
  'these',
  'they',
  'this',
  'those',
  'to',
  'up',
  'weekly',
  'what',
  'when',
  'where',
  'which',
  'who',
  'why',
  'with',
  'you',
  'your',
]);

const DOMAIN_KEYWORDS: Record<AiSourceKind | 'overview', string[]> = {
  note: ['note', 'notes', 'memory', 'memories', 'folder', 'folders', 'checklist', 'tag', 'tags', 'takeaway', 'takeaways'],
  task: ['task', 'tasks', 'todo', 'todos', 'priority', 'priorities', 'prioritize', 'execution', 'overdue'],
  project: ['project', 'projects', 'milestone', 'milestones', 'progress', 'roadmap', 'deliverable'],
  event: ['calendar', 'event', 'events', 'schedule', 'meeting', 'meetings', 'appointment', 'deadline', 'deadlines', 'upcoming', 'week'],
  transaction: ['finance', 'money', 'income', 'expense', 'expenses', 'spending', 'spent', 'budget', 'budgets', 'savings', 'balance', 'cashflow', 'transaction', 'transactions'],
  overview: ['overview', 'briefing', 'status', 'everything', 'today'],
};

const VAULT_PRIVACY_PATTERN =
  /\b(private\s+vault|vault|master\s+password|password|passwords|passcode|pin\s+code|wi-?fi\s+pin|secret|secrets|api\s+key|recovery\s+code)\b/i;

function tokenizeQuery(query: string): string[] {
  return query
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ')
    .split(/\s+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 2 && !STOP_WORDS.has(t));
}

function scoreTextMatch(haystack: string, tokens: string[], domainKeywords: Set<string>): number {
  if (!haystack) return 0;
  const lower = haystack.toLowerCase();
  let score = 0;
  for (const token of tokens) {
    if (domainKeywords.has(token)) continue;
    if (lower.includes(token)) {
      score += token.length >= 4 ? 3 : 2;
    }
  }
  return score;
}

function detectIntents(rawQuery: string, tokens: string[]): Set<AiSourceKind | 'overview'> {
  const intents = new Set<AiSourceKind | 'overview'>();
  const tokenSet = new Set(tokens);
  const lower = rawQuery.toLowerCase();

  (Object.keys(DOMAIN_KEYWORDS) as (AiSourceKind | 'overview')[]).forEach((domain) => {
    for (const kw of DOMAIN_KEYWORDS[domain]) {
      if (tokenSet.has(kw) || lower.includes(kw)) {
        intents.add(domain);
        break;
      }
    }
  });

  return intents;
}

function addUniqueSource(
  sources: AiSourceReference[],
  seen: Set<string>,
  ref: AiSourceReference
): void {
  const key = `${ref.kind}:${ref.id}`;
  if (seen.has(key)) return;
  seen.add(key);
  sources.push(ref);
}

export function runLocalWorkspaceQuery(
  rawQuery: string,
  context: LocalAiWorkspaceContext
): AiAssistantResponse {
  const query = rawQuery.trim();
  if (!query) {
    return {
      content: 'Please enter a question or pick a suggested prompt so I can search your workspace.',
      sources: [],
      referencedIds: [],
    };
  }

  // Strict privacy guard: never access or answer about Private Vault / secrets
  if (VAULT_PRIVACY_PATTERN.test(query)) {
    return {
      content:
        'For your security, the AI Assistant never accesses Private Vault items, passwords, PINs, or Master Passwords. Only your non-sensitive workspace data (Notes, Tasks, Projects, Calendar Events, and Finance) is searchable here.',
      sources: [],
      referencedIds: [],
    };
  }

  const refDate = context.referenceDate ?? new Date();
  const todayKey = getTodayKey(refDate);
  const weekEndKey = addDaysKey(7, refDate);
  const monthKey = getMonthKey(refDate);
  const currency = context.currency || '$';

  const tokens = tokenizeQuery(query);
  const allDomainKeywords = new Set(Object.values(DOMAIN_KEYWORDS).flat());
  const contentTokens = tokens.filter((t) => !allDomainKeywords.has(t));
  const intents = detectIntents(query, tokens);

  const folderMap = new Map(context.folders.map((f) => [f.id, f]));

  // Score keyword matches across all 5 modules
  const matchedNotes = context.notes
    .map((note) => {
      const folder = folderMap.get(note.folderId);
      const text = [
        note.title,
        note.body,
        note.tags.join(' '),
        note.checklist.map((c) => c.text).join(' '),
        folder?.name ?? '',
      ].join(' ');
      return { note, score: scoreTextMatch(text, contentTokens, allDomainKeywords) };
    })
    .filter((m) => m.score > 0)
    .sort((a, b) => b.score - a.score);

  const matchedTasks = context.tasks
    .map((task) => ({
      task,
      score: scoreTextMatch(
        `${task.title} ${task.priority} ${task.dueDate ?? ''}`,
        contentTokens,
        allDomainKeywords
      ),
    }))
    .filter((m) => m.score > 0)
    .sort((a, b) => b.score - a.score);

  const matchedProjects = context.projects
    .map((project) => ({
      project,
      score: scoreTextMatch(
        `${project.name} ${project.description} ${project.status} ${project.milestones.map((ms) => ms.title).join(' ')}`,
        contentTokens,
        allDomainKeywords
      ),
    }))
    .filter((m) => m.score > 0)
    .sort((a, b) => b.score - a.score);

  const matchedEvents = context.events
    .map((ev) => ({
      ev,
      score: scoreTextMatch(
        `${ev.title} ${ev.notes} ${ev.category} ${ev.date}`,
        contentTokens,
        allDomainKeywords
      ),
    }))
    .filter((m) => m.score > 0)
    .sort((a, b) => b.score - a.score);

  const matchedTransactions = context.transactions
    .map((tx) => ({
      tx,
      score: scoreTextMatch(
        `${getTransactionTitle(tx)} ${tx.category} ${getTransactionNotes(tx)} ${tx.date} ${tx.type}`,
        contentTokens,
        allDomainKeywords
      ),
    }))
    .filter((m) => m.score > 0)
    .sort((a, b) => b.score - a.score);

  const hasKeywordMatches =
    matchedNotes.length > 0 ||
    matchedTasks.length > 0 ||
    matchedProjects.length > 0 ||
    matchedEvents.length > 0 ||
    matchedTransactions.length > 0;

  // If user supplied specific search keywords (not just domain words) and nothing matched across any module
  if (contentTokens.length > 0 && !hasKeywordMatches && !intents.has('overview')) {
    return {
      content: `I searched your Notes, Tasks, Projects, Calendar Events, and Finance transactions for "${contentTokens.join(' ')}", but found no matching records in your local workspace.`,
      sources: [],
      referencedIds: [],
    };
  }

  const sections: string[] = [];
  const sources: AiSourceReference[] = [];
  const seenSources = new Set<string>();

  const includeAllOverview =
    intents.has('overview') || (intents.size === 0 && !hasKeywordMatches);

  // 1. Notes Section
  if (intents.has('note') || matchedNotes.length > 0 || includeAllOverview) {
    const notesToUse =
      matchedNotes.length > 0
        ? matchedNotes.slice(0, 4).map((m) => m.note)
        : [...context.notes]
            .sort((a, b) => Number(b.pinned) - Number(a.pinned))
            .slice(0, 4);

    if (notesToUse.length === 0) {
      if (intents.has('note')) {
        sections.push('Notes: There are no notes saved in your Work & Memory Hub yet.');
      }
    } else {
      const openChecklistCount = notesToUse.reduce(
        (sum, n) => sum + n.checklist.filter((c) => !c.done).length,
        0
      );
      const lines = notesToUse.map((n) => {
        const folder = folderMap.get(n.folderId);
        const openItems = n.checklist.filter((c) => !c.done).length;
        const snippet = n.body ? n.body.split('\n')[0].slice(0, 90) : 'No body text';
        addUniqueSource(sources, seenSources, {
          id: n.id,
          kind: 'note',
          title: n.title,
          subtitle: folder ? `${folder.emoji} ${folder.name}` : 'Memory',
        });
        return `- ${n.title} (${folder?.name ?? 'Memory'}${openItems ? `, ${openItems} open checklist item(s)` : ''}): ${snippet}`;
      });
      sections.push(
        `Notes (${notesToUse.length} shown of ${context.notes.length} total, ${openChecklistCount} open checklist items):\n${lines.join('\n')}`
      );
    }
  }

  // 2. Tasks Section
  if (intents.has('task') || matchedTasks.length > 0 || includeAllOverview) {
    const priorityRank = { high: 0, medium: 1, low: 2 };
    const tasksToUse =
      matchedTasks.length > 0
        ? matchedTasks.slice(0, 5).map((m) => m.task)
        : [...context.tasks]
            .filter((t) => !t.done)
            .sort((a, b) => {
              if (priorityRank[a.priority] !== priorityRank[b.priority]) {
                return priorityRank[a.priority] - priorityRank[b.priority];
              }
              if (a.dueDate && b.dueDate) return a.dueDate.localeCompare(b.dueDate);
              if (a.dueDate) return -1;
              if (b.dueDate) return 1;
              return 0;
            })
            .slice(0, 5);

    if (tasksToUse.length === 0) {
      if (intents.has('task')) {
        const completedCount = context.tasks.filter((t) => t.done).length;
        sections.push(
          completedCount > 0
            ? `Tasks: All ${completedCount} task(s) are currently completed.`
            : 'Tasks: No tasks are recorded in your workspace yet.'
        );
      }
    } else {
      const lines = tasksToUse.map((t) => {
        addUniqueSource(sources, seenSources, {
          id: t.id,
          kind: 'task',
          title: t.title,
          subtitle: `${t.priority.toUpperCase()}${t.dueDate ? ` • Due ${t.dueDate}` : ''}`,
        });
        return `- [${t.done ? 'Done' : t.priority.toUpperCase()}] ${t.title}${t.dueDate ? ` (due ${t.dueDate})` : ''}`;
      });
      sections.push(
        `Tasks (${context.tasks.filter((t) => !t.done).length} active, ${context.tasks.filter((t) => t.done).length} completed):\n${lines.join('\n')}`
      );
    }
  }

  // 3. Projects Section
  if (intents.has('project') || matchedProjects.length > 0 || includeAllOverview) {
    const projectsToUse =
      matchedProjects.length > 0
        ? matchedProjects.slice(0, 4).map((m) => m.project)
        : sortProjects(context.projects).slice(0, 4);

    if (projectsToUse.length === 0) {
      if (intents.has('project')) {
        sections.push('Projects: There are no projects created in your workspace yet.');
      }
    } else {
      const lines = projectsToUse.map((p) => {
        const prog = calculateProjectProgress(p.milestones);
        addUniqueSource(sources, seenSources, {
          id: p.id,
          kind: 'project',
          title: p.name,
          subtitle: `${p.status} • ${prog.percent}% milestones`,
        });
        return `- ${p.emoji} ${p.name} [${p.status}] — ${prog.percent}% (${prog.completed}/${prog.total} milestones)${p.targetDate ? `, target ${p.targetDate}` : ''}`;
      });
      sections.push(`Projects (${context.projects.length} total):\n${lines.join('\n')}`);
    }
  }

  // 4. Calendar Events Section
  if (intents.has('event') || matchedEvents.length > 0 || includeAllOverview) {
    const upcomingEvents = getEventsInDateRange(context.events, todayKey, weekEndKey);
    const eventsToUse =
      matchedEvents.length > 0
        ? matchedEvents.slice(0, 5).map((m) => m.ev)
        : upcomingEvents.length > 0
          ? upcomingEvents.slice(0, 5)
          : sortEventsByTime(context.events).slice(0, 4);

    if (eventsToUse.length === 0) {
      if (intents.has('event')) {
        sections.push('Calendar: No calendar events are scheduled in your workspace yet.');
      }
    } else {
      const lines = eventsToUse.map((ev) => {
        const timeStr = formatEventTimeRange(ev);
        addUniqueSource(sources, seenSources, {
          id: ev.id,
          kind: 'event',
          title: ev.title,
          subtitle: `${ev.date} • ${timeStr}`,
        });
        return `- ${ev.date} (${timeStr}) [${ev.category}] ${ev.title}${ev.notes ? ` — ${ev.notes}` : ''}`;
      });
      sections.push(
        `Calendar (${upcomingEvents.length} event(s) in next 7 days, ${context.events.length} total):\n${lines.join('\n')}`
      );
    }
  }

  // 5. Finance Section
  if (intents.has('transaction') || matchedTransactions.length > 0 || includeAllOverview) {
    const monthTxs = context.transactions.filter((tx) => tx.date.startsWith(monthKey));
    const hasBudgets = context.budgets.length > 0;

    if (context.transactions.length === 0 && !hasBudgets) {
      if (intents.has('transaction')) {
        sections.push(
          'Finance: No income or expense transactions or category budgets are recorded yet.'
        );
      }
    } else {
      const summary = calculateMonthlySummary(context.transactions, monthKey);
      const topCategories = calculateSpendingByCategory(context.transactions, monthKey).slice(0, 3);
      const budgetEvals = evaluateCategoryBudgets(context.budgets, context.transactions, monthKey);

      const txsToCite =
        matchedTransactions.length > 0
          ? matchedTransactions.slice(0, 4).map((m) => m.tx)
          : monthTxs.slice(0, 3);

      txsToCite.forEach((tx) => {
        addUniqueSource(sources, seenSources, {
          id: tx.id,
          kind: 'transaction',
          title: getTransactionTitle(tx),
          subtitle: `${tx.type === 'income' ? '+' : '-'}${formatCurrency(tx.amount, currency)} • ${tx.category} (${tx.date})`,
        });
      });

      const financeLines = [
        `Income: ${formatCurrency(summary.totalIncome, currency)}, Expenses: ${formatCurrency(summary.totalExpenses, currency)}, Balance: ${formatCurrency(summary.balance, currency)}, Savings Rate: ${summary.savingsRate}%.`,
      ];

      if (topCategories.length > 0) {
        financeLines.push(
          `Top spending categories (${monthKey}): ${topCategories
            .map((c) => `${c.category} (${formatCurrency(c.amount, currency)}, ${c.percent}%)`)
            .join(', ')}.`
        );
      }

      if (budgetEvals.length > 0) {
        financeLines.push(
          `Budgets: ${budgetEvals
            .map(
              (b) =>
                `${b.budget.category} ${formatCurrency(b.spent, currency)}/${formatCurrency(b.budget.monthlyLimit, currency)}${b.isOver ? ' [OVER]' : ''}`
            )
            .join('; ')}.`
        );
      }

      if (matchedTransactions.length > 0) {
        financeLines.push(
          `Matching transactions:\n${matchedTransactions
            .slice(0, 4)
            .map(
              ({ tx }) =>
                `- ${tx.date}: ${getTransactionTitle(tx)} (${tx.type}, ${formatCurrency(tx.amount, currency)}, ${tx.category})`
            )
            .join('\n')}`
        );
      }

      sections.push(`Finance (${monthKey}):\n${financeLines.join('\n')}`);
    }
  }

  if (sections.length === 0) {
    return {
      content:
        'Your local workspace does not have enough records for that query yet. Add notes, tasks, projects, calendar events, or finance entries and try again.',
      sources: [],
      referencedIds: [],
    };
  }

  return {
    content: sections.join('\n\n'),
    sources,
    referencedIds: sources.map((s) => s.id),
  };
}

export function createLocalDeterministicAiProvider(): AiAssistantProvider {
  return {
    id: 'local-deterministic',
    label: 'Local Offline AI',
    async answer(query: string, context: LocalAiWorkspaceContext): Promise<AiAssistantResponse> {
      return runLocalWorkspaceQuery(query, context);
    },
  };
}
