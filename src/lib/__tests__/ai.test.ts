import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  SUGGESTED_PROMPTS,
  createAssistantMessage,
  createConversation,
  createUserMessage,
  deriveConversationTitle,
  sortConversations,
} from '../ai';
import {
  createStarterWorkspaceData,
  loadWorkspaceData,
  saveWorkspaceData,
} from '../storage';
import { AiView } from '../../components/AiView';
import type { AiConversation } from '../../types/workspace';

describe('AI Conversation Helpers & Persistence', () => {
  it('provides suggested prompts for Notes, Tasks, Projects, Calendar, and Finance', () => {
    const areas = SUGGESTED_PROMPTS.map((p) => p.area);
    expect(areas).toEqual(['Notes', 'Tasks', 'Projects', 'Calendar', 'Finance']);
  });

  it('creates, titles, sorts, and persists user + assistant messages with sources in localStorage', () => {
    localStorage.clear();
    const conv1 = createConversation('First Thread');
    conv1.updatedAt = '2026-12-10T10:00:00.000Z';
    const conv2 = createConversation(deriveConversationTitle('Analyze my monthly expenses and savings'));
    conv2.updatedAt = '2026-12-11T10:00:00.000Z';
    conv2.messages.push(
      createUserMessage('Analyze my monthly expenses and savings'),
      createAssistantMessage('Finance (2026-12): Income: $5,000, Expenses: $1,200', [
        { id: 'tx_1', kind: 'transaction', title: 'Salary', subtitle: '+$5,000' },
      ])
    );

    expect(sortConversations([conv1, conv2]).map((c) => c.id)).toEqual([conv2.id, conv1.id]);

    const ws = createStarterWorkspaceData();
    ws.aiConversations.push(conv2);
    expect(saveWorkspaceData(ws)).toBe(true);

    const reloaded = loadWorkspaceData();
    expect(reloaded.aiConversations).toHaveLength(1);
    expect(reloaded.aiConversations[0].messages).toHaveLength(2);
    expect(reloaded.aiConversations[0].messages[0].role).toBe('user');
    expect(reloaded.aiConversations[0].messages[1].role).toBe('assistant');
    expect(reloaded.aiConversations[0].messages[1].referencedIds).toEqual(['tx_1']);
    expect(reloaded.aiConversations[0].messages[1].sources?.[0].title).toBe('Salary');
  });
});

describe('AiView UI', () => {
  beforeEach(() => {
    (globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  });

  it('renders local AI status, user/assistant messages, clickable sources, suggested prompts, and error/loading states', async () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    const conversations: AiConversation[] = [
      {
        id: 'ai_1',
        title: 'Weekly Review',
        mode: 'local',
        messages: [
          {
            id: 'm1',
            role: 'user',
            content: 'Summarize my notes',
            createdAt: '2026-12-11T10:00:00.000Z',
          },
          {
            id: 'm2',
            role: 'assistant',
            content: 'Notes: Welcome to MySpace OS',
            createdAt: '2026-12-11T10:01:00.000Z',
            referencedIds: ['note_welcome'],
            sources: [
              {
                id: 'note_welcome',
                kind: 'note',
                title: 'Welcome to MySpace OS',
                subtitle: "🧠 Don't Forget",
              },
            ],
          },
        ],
        createdAt: '2026-12-11T10:00:00.000Z',
        updatedAt: '2026-12-11T10:01:00.000Z',
      },
    ];

    const onCreateConversation = vi.fn(() => createConversation('New Conversation'));
    const onRenameConversation = vi.fn();
    const onDeleteConversation = vi.fn();
    const onSendMessage = vi.fn(async () => 'ai_1');
    const onNavigateSource = vi.fn();

    await act(async () => {
      root.render(
        React.createElement(AiView, {
          conversations,
          autoCreateConversation: false,
          onConsumeAutoCreateConversation: vi.fn(),
          onCreateConversation,
          onRenameConversation,
          onDeleteConversation,
          onSendMessage,
          onNavigateSource,
        })
      );
    });

    expect(container.textContent).toContain('Local Offline AI');
    expect(container.textContent).toContain('Private Vault is never accessed');
    expect(container.textContent).toContain('Summarize my notes');
    expect(container.textContent).toContain('Notes: Welcome to MySpace OS');
    expect(container.textContent).toContain('Sources (1)');

    // Click source pill to jump to module
    const sourceBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Welcome to MySpace OS')
    );
    expect(sourceBtn).toBeDefined();
    await act(async () => {
      sourceBtn!.click();
    });
    expect(onNavigateSource).toHaveBeenCalledWith('notes');

    // Click suggested prompt for Finance
    const financePromptBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Finance:')
    );
    expect(financePromptBtn).toBeDefined();
    await act(async () => {
      financePromptBtn!.click();
    });

    const textarea = container.querySelector('textarea[aria-label="Message input"]') as HTMLTextAreaElement;
    const expectedPrompt = textarea.value;
    expect(expectedPrompt).toContain('Analyze my monthly income');

    // Send prompt
    await act(async () => {
      textarea.closest('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    });
    expect(onSendMessage).toHaveBeenCalledWith('ai_1', expectedPrompt);
    expect(textarea.value).toBe('');

    // Create, rename, and delete conversations
    const newConvBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('New Conversation')
    );
    await act(async () => {
      newConvBtn!.click();
    });
    expect(onCreateConversation).toHaveBeenCalledTimes(1);

    const renameBtn = container.querySelector('button[title="Rename conversation"]') as HTMLButtonElement;
    await act(async () => {
      renameBtn.click();
    });
    const renameInput = container.querySelector('#rename-conv-input') as HTMLInputElement;
    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
      setter?.call(renameInput, 'Renamed Thread');
      renameInput.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await act(async () => {
      renameInput.closest('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    });
    expect(onRenameConversation).toHaveBeenCalledWith('ai_1', 'Renamed Thread');

    const deleteBtn = container.querySelector('button[title="Delete conversation"]') as HTMLButtonElement;
    await act(async () => {
      deleteBtn.click();
    });
    const confirmDeleteBtn = Array.from(container.querySelectorAll('button')).find(
      (b) => b.textContent?.trim() === 'Delete'
    );
    await act(async () => {
      confirmDeleteBtn!.click();
    });
    expect(onDeleteConversation).toHaveBeenCalledWith('ai_1');

    // Error state when provider rejects
    const failingSend = vi.fn(async () => {
      throw new Error('Local query failed');
    });
    await act(async () => {
      root.render(
        React.createElement(AiView, {
          conversations,
          autoCreateConversation: false,
          onConsumeAutoCreateConversation: vi.fn(),
          onCreateConversation,
          onRenameConversation,
          onDeleteConversation,
          onSendMessage: failingSend,
        })
      );
    });
    const errTextarea = container.querySelector('textarea[aria-label="Message input"]') as HTMLTextAreaElement;
    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')?.set;
      setter?.call(errTextarea, 'Test error');
      errTextarea.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await act(async () => {
      errTextarea.closest('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    });
    expect(container.querySelector('[role="alert"]')?.textContent).toContain('Local query failed');

    // Loading state disables Send button
    await act(async () => {
      root.render(
        React.createElement(AiView, {
          conversations,
          autoCreateConversation: false,
          onConsumeAutoCreateConversation: vi.fn(),
          onCreateConversation,
          onRenameConversation,
          onDeleteConversation,
          onSendMessage,
          isLoading: true,
        })
      );
    });
    expect(container.querySelector('[aria-label="Loading AI response"]')).not.toBeNull();
    const sendBtn = Array.from(container.querySelectorAll('button[type="submit"]')).find((b) =>
      b.textContent?.includes('Send')
    ) as HTMLButtonElement;
    expect(sendBtn.disabled).toBe(true);

    await act(async () => {
      root.unmount();
    });
    container.remove();
  });
});
