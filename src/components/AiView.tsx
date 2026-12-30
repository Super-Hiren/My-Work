import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Bot,
  Cpu,
  Edit3,
  CheckSquare,
  Loader2,
  MessageSquarePlus,
  Send,
  Settings,
  ShieldCheck,
  Sparkles,
  Trash2,
  User,
  Wallet,
} from 'lucide-react';
import type {
  AiConversation,
  AiMessage,
  AiSourceKind,
  AiSourceReference,
  AppView,
} from '../types/workspace';
import {
  SUGGESTED_PROMPTS,
  formatMessageTimestamp,
  sortConversations,
} from '../lib/ai';
import {
  DEFAULT_BYOK_MODELS,
  type ByokAiConfig,
  type ByokProviderId,
} from '../lib/byokAi';
import { Modal } from './Modal';

interface AiViewProps {
  conversations: AiConversation[];
  autoCreateConversation: boolean;
  onConsumeAutoCreateConversation: () => void;
  onCreateConversation: (title?: string) => AiConversation;
  onRenameConversation: (conversationId: string, newTitle: string) => void;
  onDeleteConversation: (conversationId: string) => void;
  onSendMessage: (conversationId: string | null, content: string) => Promise<string> | string;
  onNavigateSource?: (view: AppView) => void;
  isLoading?: boolean;
  providerLabel?: string;
  byokConfig?: ByokAiConfig;
  onSaveByokConfig?: (config: ByokAiConfig) => void;
}

const SOURCE_KIND_META: Partial<
  Record<
    AiSourceKind,
    { label: string; view: AppView; icon: React.ComponentType<{ className?: string }> }
  >
> = {
  note: { label: 'Note', view: 'notes', icon: BookOpen },
  task: { label: 'Task', view: 'tasks', icon: CheckSquare },
  transaction: { label: 'Finance', view: 'finance', icon: Wallet },
};

export const AiView: React.FC<AiViewProps> = ({
  conversations,
  autoCreateConversation,
  onConsumeAutoCreateConversation,
  onCreateConversation,
  onRenameConversation,
  onDeleteConversation,
  onSendMessage,
  onNavigateSource,
  isLoading = false,
  providerLabel = 'Local Offline AI',
  byokConfig,
  onSaveByokConfig,
}) => {
  const sortedConversations = useMemo(
    () => sortConversations(conversations),
    [conversations]
  );

  const [activeConversationId, setActiveConversationId] = useState<string | null>(
    sortedConversations[0]?.id ?? null
  );
  const [messageInput, setMessageInput] = useState('');
  const [internalSending, setInternalSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);

  // Rename Modal state
  const [renamingConv, setRenamingConv] = useState<AiConversation | null>(null);
  const [renameInput, setRenameInput] = useState('');

  // Delete Confirmation Modal state
  const [confirmDeleteConv, setConfirmDeleteConv] = useState<AiConversation | null>(null);

  // AI Provider Settings Modal state (optional BYOK Gemini / Groq)
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [cfgProvider, setCfgProvider] = useState<ByokProviderId>(byokConfig?.provider ?? 'local');
  const [cfgApiKey, setCfgApiKey] = useState(byokConfig?.apiKey ?? '');
  const [cfgModel, setCfgModel] = useState(byokConfig?.model ?? '');

  const inputRef = useRef<HTMLTextAreaElement>(null);

  // Keep activeConversationId valid when conversations list changes
  useEffect(() => {
    if (
      activeConversationId &&
      sortedConversations.some((c) => c.id === activeConversationId)
    ) {
      return;
    }
    setActiveConversationId(sortedConversations[0]?.id ?? null);
  }, [sortedConversations, activeConversationId]);

  useEffect(() => {
    if (autoCreateConversation) {
      const created = onCreateConversation();
      setActiveConversationId(created.id);
      setSendError(null);
      onConsumeAutoCreateConversation();
      window.setTimeout(() => inputRef.current?.focus(), 30);
    }
  }, [autoCreateConversation]);

  const activeConversation = useMemo(
    () => sortedConversations.find((c) => c.id === activeConversationId) ?? null,
    [sortedConversations, activeConversationId]
  );

  const busy = isLoading || internalSending;

  const handleNewConversation = () => {
    const created = onCreateConversation();
    setActiveConversationId(created.id);
    setSendError(null);
    window.setTimeout(() => inputRef.current?.focus(), 30);
  };

  const handleSelectSuggestedPrompt = (promptText: string) => {
    setMessageInput(promptText);
    setSendError(null);
    window.setTimeout(() => inputRef.current?.focus(), 20);
  };

  const handleSendSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const content = messageInput.trim();
    if (!content || busy) return;

    setSendError(null);
    setMessageInput('');
    setInternalSending(true);
    try {
      const targetId = await onSendMessage(activeConversation?.id ?? null, content);
      setActiveConversationId(targetId);
    } catch (err) {
      setSendError(
        err instanceof Error
          ? err.message
          : 'Unable to process your local workspace query.'
      );
    } finally {
      setInternalSending(false);
    }
  };

  const handleRenameSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!renamingConv) return;
    const clean = renameInput.trim();
    if (!clean) return;
    onRenameConversation(renamingConv.id, clean);
    setRenamingConv(null);
  };

  const renderSourceBadge = (src: AiSourceReference) => {
    const meta = SOURCE_KIND_META[src.kind];
    if (!meta) return null;
    const Icon = meta.icon;
    return (
      <button
        key={`${src.kind}-${src.id}`}
        type="button"
        onClick={() => onNavigateSource?.(meta.view)}
        title={src.subtitle ? `${meta.label}: ${src.title} (${src.subtitle})` : src.title}
        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-slate-300 dark:hover:border-slate-600 text-[11px] text-slate-700 dark:text-slate-200 transition-colors"
      >
        <Icon className="w-3 h-3 accent-text shrink-0" />
        <span className="font-semibold">{meta.label}:</span>
        <span className="truncate max-w-[160px]">{src.title}</span>
      </button>
    );
  };

  const renderMessageBubble = (msg: AiMessage) => {
    const timestamp = formatMessageTimestamp(msg.createdAt);

    if (msg.role === 'user') {
      return (
        <div key={msg.id} className="flex justify-end">
          <div className="max-w-[85%] sm:max-w-[75%] rounded-2xl rounded-tr-sm accent-bg text-white px-4 py-3 shadow-xs space-y-1">
            <div className="flex items-center justify-between gap-3 text-[11px] opacity-85">
              <span className="inline-flex items-center gap-1 font-medium">
                <User className="w-3 h-3" />
                You
              </span>
              {timestamp && <span>{timestamp}</span>}
            </div>
            <p className="text-xs sm:text-sm whitespace-pre-wrap break-words leading-relaxed">
              {msg.content}
            </p>
          </div>
        </div>
      );
    }

    if (msg.role === 'assistant') {
      const sources = msg.sources ?? [];
      return (
        <div key={msg.id} className="flex justify-start">
          <div className="max-w-[90%] sm:max-w-[80%] rounded-2xl rounded-tl-sm border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 text-slate-900 dark:text-slate-100 px-4 py-3 shadow-xs space-y-2.5">
            <div className="flex items-center justify-between gap-3 text-[11px] text-slate-500 dark:text-slate-400">
              <span className="inline-flex items-center gap-1 font-medium accent-text">
                <Bot className="w-3.5 h-3.5" />
                Assistant
              </span>
              {timestamp && <span>{timestamp}</span>}
            </div>
            <p className="text-xs sm:text-sm whitespace-pre-wrap break-words leading-relaxed">
              {msg.content}
            </p>

            {sources.length > 0 && (
              <div className="pt-2 border-t border-slate-200/70 dark:border-slate-700/70 space-y-1.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  Sources ({sources.length})
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {sources.map(renderSourceBadge)}
                </div>
              </div>
            )}
          </div>
        </div>
      );
    }

    return (
      <div key={msg.id} className="flex justify-center">
        <div className="max-w-md rounded-xl border border-amber-200 dark:border-amber-500/30 bg-amber-50/80 dark:bg-amber-500/10 px-3.5 py-2 text-xs text-amber-800 dark:text-amber-200 text-center">
          <span>{msg.content}</span>
          {timestamp && <span className="ml-2 opacity-70">({timestamp})</span>}
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <h1 className="text-xl sm:text-2xl font-semibold text-slate-900 dark:text-slate-100">
              AI Assistant
            </h1>
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300">
              <Cpu className="w-3 h-3" />
              {providerLabel}
            </span>
          </div>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            Deterministic, offline retrieval across your Notes, Tasks, Projects, Calendar, and Finance.
          </p>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          {onSaveByokConfig && (
            <button
              type="button"
              onClick={() => {
                setCfgProvider(byokConfig?.provider ?? 'local');
                setCfgApiKey(byokConfig?.apiKey ?? '');
                setCfgModel(byokConfig?.model ?? '');
                setSettingsOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <Settings className="w-4 h-4" />
              <span>AI Settings</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleNewConversation}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl accent-bg text-white text-xs sm:text-sm font-medium"
          >
            <MessageSquarePlus className="w-4 h-4" />
            <span>New Conversation</span>
          </button>
        </div>
      </div>

      {/* Offline & Privacy Guarantee Banner */}
      <div
        role="status"
        className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-3 flex items-start gap-2.5 text-xs sm:text-sm text-slate-600 dark:text-slate-300 shadow-xs"
      >
        <ShieldCheck className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
        <div>
          <span className="font-semibold text-slate-900 dark:text-slate-100">
            100% Local &amp; Private:
          </span>{' '}
          Answers are generated deterministically on your device with source links. No external APIs are called, and your Private Vault is never accessed.
        </div>
      </div>

      {/* Main Split: Conversations List + Chat Panel */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Conversation History Sidebar */}
        <aside className="lg:col-span-4 xl:col-span-3">
          <div className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 space-y-2 shadow-xs">
            <div className="flex items-center justify-between px-2 py-1">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Conversations ({sortedConversations.length})
              </span>
            </div>

            {sortedConversations.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-800 p-5 text-center text-xs text-slate-500 dark:text-slate-400">
                No conversations yet. Start a new thread or send a prompt.
              </div>
            ) : (
              <div className="space-y-1 max-h-[320px] lg:max-h-[480px] overflow-y-auto pr-1">
                {sortedConversations.map((conv) => {
                  const active = conv.id === activeConversation?.id;
                  return (
                    <div
                      key={conv.id}
                      className={`group flex items-center justify-between gap-1 rounded-xl px-2.5 py-2 transition-colors ${
                        active
                          ? 'accent-soft-bg accent-text'
                          : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/60'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setActiveConversationId(conv.id);
                          setSendError(null);
                        }}
                        className="flex-1 min-w-0 text-left"
                      >
                        <div className="text-xs sm:text-sm font-medium truncate">
                          {conv.title}
                        </div>
                        <div className="text-[11px] opacity-70 truncate">
                          {conv.messages.length}{' '}
                          {conv.messages.length === 1 ? 'message' : 'messages'}
                        </div>
                      </button>

                      <div className="flex items-center gap-0.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setRenamingConv(conv);
                            setRenameInput(conv.title);
                          }}
                          title="Rename conversation"
                          className="p-1 rounded hover:bg-white/70 dark:hover:bg-slate-700 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteConv(conv)}
                          title="Delete conversation"
                          className="p-1 rounded hover:bg-white/70 dark:hover:bg-slate-700 text-slate-400 hover:text-rose-600"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </aside>

        {/* Chat Area */}
        <section className="lg:col-span-8 xl:col-span-9 rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs flex flex-col min-h-[520px]">
          {/* Active Conversation Header */}
          <div className="px-5 py-3.5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <Sparkles className="w-4 h-4 accent-text shrink-0" />
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                {activeConversation ? activeConversation.title : 'New Conversation'}
              </h2>
            </div>
            {activeConversation && (
              <span className="text-[11px] text-slate-400 shrink-0">
                Updated {new Date(activeConversation.updatedAt).toLocaleDateString()}
              </span>
            )}
          </div>

          {/* Suggested Prompts Bar */}
          <div className="px-5 py-3 border-b border-slate-100 dark:border-slate-800/80 bg-slate-50/50 dark:bg-slate-800/20">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-2">
              Suggested Prompts
            </div>
            <div className="flex flex-wrap gap-1.5">
              {SUGGESTED_PROMPTS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSelectSuggestedPrompt(item.prompt)}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-slate-300 dark:hover:border-slate-600 text-xs text-slate-700 dark:text-slate-200 transition-colors"
                >
                  <span className="font-semibold accent-text">{item.area}:</span>
                  <span>{item.label}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Messages Container */}
          <div className="flex-1 p-5 space-y-4 overflow-y-auto max-h-[380px]">
            {!activeConversation || activeConversation.messages.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center py-8 px-4">
                <div className="w-11 h-11 rounded-2xl accent-soft-bg accent-text flex items-center justify-center mb-3">
                  <Bot className="w-5 h-5" />
                </div>
                <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                  Ask about your local workspace
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-md">
                  Pick a suggested prompt above for Notes, Tasks, Projects, Calendar, or Finance, or search by keyword below.
                </p>
              </div>
            ) : (
              activeConversation.messages.map(renderMessageBubble)
            )}

            {busy && (
              <div
                role="status"
                aria-label="Loading AI response"
                className="flex justify-start"
              >
                <div className="inline-flex items-center gap-2 rounded-2xl rounded-tl-sm border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 px-4 py-2.5 text-xs text-slate-600 dark:text-slate-300">
                  <Loader2 className="w-3.5 h-3.5 animate-spin accent-text" />
                  <span>Searching local workspace...</span>
                </div>
              </div>
            )}

            {sendError && (
              <div
                role="alert"
                className="rounded-xl border border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-500/10 px-3.5 py-2.5 flex items-start gap-2 text-xs text-rose-700 dark:text-rose-300"
              >
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{sendError}</span>
              </div>
            )}
          </div>

          {/* Message Input Form */}
          <form
            onSubmit={(e) => void handleSendSubmit(e)}
            className="p-4 border-t border-slate-100 dark:border-slate-800 flex items-end gap-2.5"
          >
            <textarea
              ref={inputRef}
              rows={2}
              value={messageInput}
              onChange={(e) => setMessageInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  void handleSendSubmit(e);
                }
              }}
              placeholder="Ask about notes, tasks, projects, schedule, or spending... (Enter to send)"
              aria-label="Message input"
              className="flex-1 resize-none px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/60 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 accent-ring"
            />
            <button
              type="submit"
              disabled={!messageInput.trim() || busy}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl accent-bg text-white text-sm font-medium disabled:opacity-45 disabled:cursor-not-allowed shrink-0"
            >
              {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
              <span>Send</span>
            </button>
          </form>
        </section>
      </div>

      {/* Rename Conversation Modal */}
      <Modal
        open={renamingConv !== null}
        onClose={() => setRenamingConv(null)}
        title="Rename Conversation"
        maxWidthClass="max-w-sm"
      >
        <form onSubmit={handleRenameSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="rename-conv-input"
              className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1"
            >
              Conversation Title
            </label>
            <input
              id="rename-conv-input"
              type="text"
              required
              value={renameInput}
              onChange={(e) => setRenameInput(e.target.value)}
              className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/60 text-sm accent-ring"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setRenamingConv(null)}
              className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-600 dark:text-slate-300"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-xl accent-bg text-white text-sm font-medium"
            >
              Save
            </button>
          </div>
        </form>
      </Modal>

      {/* AI Provider Settings Modal */}
      <Modal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        title="AI Assistant Provider"
        description="Use Local Offline AI (default) or optionally connect your own free Gemini / Groq API key. Key stays on this device only and is never synced."
        maxWidthClass="max-w-md"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            onSaveByokConfig?.({
              provider: cfgProvider,
              apiKey: cfgApiKey.trim(),
              model: cfgModel.trim(),
            });
            setSettingsOpen(false);
          }}
          className="space-y-4"
        >
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
              Mode
            </label>
            <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-slate-800">
              {(
                [
                  { id: 'local', label: 'Local Offline' },
                  { id: 'gemini', label: 'Gemini' },
                  { id: 'groq', label: 'Groq' },
                ] as { id: ByokProviderId; label: string }[]
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    setCfgProvider(opt.id);
                    if (opt.id !== 'local' && !cfgModel) {
                      setCfgModel(DEFAULT_BYOK_MODELS[opt.id]);
                    }
                  }}
                  className={`py-2 rounded-lg text-xs font-medium transition-colors ${
                    cfgProvider === opt.id
                      ? 'accent-bg text-white'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-white/60 dark:hover:bg-slate-700'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {cfgProvider !== 'local' && (
            <>
              <div>
                <label
                  htmlFor="ai-api-key"
                  className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1"
                >
                  {cfgProvider === 'gemini' ? 'Google Gemini API Key' : 'Groq API Key'}
                </label>
                <input
                  id="ai-api-key"
                  type="password"
                  value={cfgApiKey}
                  onChange={(e) => setCfgApiKey(e.target.value)}
                  placeholder={cfgProvider === 'gemini' ? 'AIza...' : 'gsk_...'}
                  autoComplete="off"
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/60 text-sm accent-ring"
                />
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                  Stored only in this browser&apos;s localStorage. Private Vault data is never sent.
                </p>
              </div>
              <div>
                <label
                  htmlFor="ai-model-name"
                  className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1"
                >
                  Model (Optional)
                </label>
                <input
                  id="ai-model-name"
                  type="text"
                  value={cfgModel}
                  onChange={(e) => setCfgModel(e.target.value)}
                  placeholder={DEFAULT_BYOK_MODELS[cfgProvider]}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/60 text-sm accent-ring"
                />
              </div>
            </>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setSettingsOpen(false)}
              className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-600 dark:text-slate-300"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-xl accent-bg text-white text-sm font-medium"
            >
              Save AI Settings
            </button>
          </div>
        </form>
      </Modal>

      {/* Delete Conversation Confirmation Modal */}
      <Modal
        open={confirmDeleteConv !== null}
        onClose={() => setConfirmDeleteConv(null)}
        title="Delete Conversation?"
        maxWidthClass="max-w-sm"
      >
        <p className="text-sm text-slate-600 dark:text-slate-300 mb-5">
          Permanently delete conversation{' '}
          <span className="font-semibold text-slate-900 dark:text-slate-100">
            {confirmDeleteConv?.title}
          </span>
          ?
        </p>
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={() => setConfirmDeleteConv(null)}
            className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-600 dark:text-slate-300"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => {
              if (confirmDeleteConv) onDeleteConversation(confirmDeleteConv.id);
              setConfirmDeleteConv(null);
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
