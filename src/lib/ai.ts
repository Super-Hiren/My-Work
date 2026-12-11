import type { AiConversation, AiMessage, AiMode, AiSourceReference } from '../types/workspace';
import { createId } from './storage';

export interface SuggestedPromptItem {
  id: string;
  area: 'Notes' | 'Tasks' | 'Projects' | 'Calendar' | 'Finance';
  label: string;
  prompt: string;
}

export const SUGGESTED_PROMPTS: SuggestedPromptItem[] = [
  {
    id: 'prompt_notes',
    area: 'Notes',
    label: 'Summarize Notes',
    prompt: 'Summarize the key takeaways and open checklist items in my Work & Memory notes.',
  },
  {
    id: 'prompt_tasks',
    area: 'Tasks',
    label: 'Prioritize Tasks',
    prompt: 'Review my active tasks and suggest an order of execution by priority and due date.',
  },
  {
    id: 'prompt_projects',
    area: 'Projects',
    label: 'Project Status',
    prompt: 'Give me a milestone progress check across my active and paused projects.',
  },
  {
    id: 'prompt_calendar',
    area: 'Calendar',
    label: 'Weekly Schedule',
    prompt: 'What calendar events, meetings, and deadlines do I have coming up this week?',
  },
  {
    id: 'prompt_finance',
    area: 'Finance',
    label: 'Finance Check',
    prompt: 'Analyze my monthly income, expenses, savings rate, and category budgets.',
  },
];

export function deriveConversationTitle(firstPrompt: string): string {
  const clean = firstPrompt.replace(/\s+/g, ' ').trim();
  if (!clean) return 'New Conversation';
  return clean.length > 42 ? `${clean.slice(0, 42)}...` : clean;
}

export function createConversation(
  title: string = 'New Conversation',
  mode: AiMode = 'local'
): AiConversation {
  const now = new Date().toISOString();
  return {
    id: createId('ai'),
    title: title.trim() || 'New Conversation',
    mode,
    messages: [],
    createdAt: now,
    updatedAt: now,
  };
}

export function createUserMessage(content: string): AiMessage {
  return {
    id: createId('msg'),
    role: 'user',
    content: content.trim(),
    createdAt: new Date().toISOString(),
  };
}

export function createAssistantMessage(
  content: string,
  sources: AiSourceReference[] = []
): AiMessage {
  return {
    id: createId('msg'),
    role: 'assistant',
    content,
    createdAt: new Date().toISOString(),
    referencedIds: sources.map((s) => s.id),
    sources,
  };
}

export function sortConversations(conversations: AiConversation[]): AiConversation[] {
  return [...conversations].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export function formatMessageTimestamp(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
}
