import React, { useEffect, useMemo, useState } from 'react';
import {
  Plus,
  Search,
  Pin,
  Copy,
  Edit3,
  Trash2,
  FolderPlus,
  ExternalLink,
  CheckSquare,
  Square,
  Calendar,
  Bell,
  BellRing,
  Clock,
  Tag,
  X,
} from 'lucide-react';
import type { ChecklistItem, Folder, Note } from '../types/workspace';
import { createId, getTodayKey } from '../lib/storage';
import { formatTaskDueWithTime, formatTime12h } from '../lib/reminders';
import { Modal } from './Modal';

interface NotesHubViewProps {
  folders: Folder[];
  notes: Note[];
  selectedFolderId: string | 'all' | 'pinned';
  onSelectFolderId: (id: string | 'all' | 'pinned') => void;
  highlightedNoteId: string | null;
  onClearHighlightedNote: () => void;
  autoOpenNewNote: boolean;
  onConsumeAutoOpenNewNote: () => void;
  onCreateFolder: (name: string, emoji: string) => void;
  onRenameFolder: (folderId: string, name: string, emoji: string) => void;
  onDeleteFolder: (folderId: string) => void;
  onSaveNote: (note: Omit<Note, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }) => void;
  onDeleteNote: (noteId: string) => void;
  onTogglePinNote: (noteId: string) => void;
  onToggleChecklistItem: (noteId: string, itemId: string) => void;
  onCopyText: (text: string, label: string) => void;
}

const FOLDER_EMOJIS = ['💼', '🧠', '💡', '📌', '📚', '🚀', '🛠️', '📝', '🏠', '🎯'];

function renderBodyWithLinks(text: string): React.ReactNode {
  if (!text) return null;
  const urlRegex = /(https?:\/\/[^\s]+)/g;
  const parts = text.split(urlRegex);
  return parts.map((part, idx) => {
    if (part.match(/^https?:\/\/[^\s]+$/)) {
      const match = part.match(/^(https?:\/\/[^\s]+?)([.,;:!?)]+)$/);
      const cleanUrl = match ? match[1] : part;
      const trailing = match ? match[2] : '';
      return (
        <React.Fragment key={idx}>
          <a
            href={cleanUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(e) => e.stopPropagation()}
            className="inline-flex items-center gap-0.5 accent-text underline underline-offset-2 break-all hover:opacity-80"
          >
            <span>{cleanUrl}</span>
            <ExternalLink className="w-3 h-3 inline shrink-0" />
          </a>
          {trailing}
        </React.Fragment>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

export const NotesHubView: React.FC<NotesHubViewProps> = ({
  folders,
  notes,
  selectedFolderId,
  onSelectFolderId,
  highlightedNoteId,
  onClearHighlightedNote,
  autoOpenNewNote,
  onConsumeAutoOpenNewNote,
  onCreateFolder,
  onRenameFolder,
  onDeleteFolder,
  onSaveNote,
  onDeleteNote,
  onTogglePinNote,
  onToggleChecklistItem,
  onCopyText,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedTag, setSelectedTag] = useState<string | null>(null);

  // Note Editor Modal state
  const [noteModalOpen, setNoteModalOpen] = useState(false);
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [noteTitle, setNoteTitle] = useState('');
  const [noteFolderId, setNoteFolderId] = useState(folders[0]?.id ?? '');
  const [noteTagsInput, setNoteTagsInput] = useState('');
  const [noteBody, setNoteBody] = useState('');
  const [noteDueDate, setNoteDueDate] = useState('');
  const [noteDueTime, setNoteDueTime] = useState('');
  const [noteReminderEnabled, setNoteReminderEnabled] = useState(false);
  const [notePinned, setNotePinned] = useState(false);
  const [noteChecklist, setNoteChecklist] = useState<ChecklistItem[]>([]);
  const [newChecklistText, setNewChecklistText] = useState('');

  // Folder Modal state
  const [folderModalOpen, setFolderModalOpen] = useState(false);
  const [editingFolder, setEditingFolder] = useState<Folder | null>(null);
  const [folderName, setFolderName] = useState('');
  const [folderEmoji, setFolderEmoji] = useState('📁');

  // Delete confirmation modal state
  const [confirmDeleteNote, setConfirmDeleteNote] = useState<Note | null>(null);
  const [confirmDeleteFolder, setConfirmDeleteFolder] = useState<Folder | null>(null);

  const folderMap = useMemo(() => new Map(folders.map((f) => [f.id, f])), [folders]);

  const allTags = useMemo(() => {
    const tagSet = new Set<string>();
    notes.forEach((n) => n.tags.forEach((t) => tagSet.add(t)));
    return Array.from(tagSet).sort();
  }, [notes]);

  const openNewNoteModal = () => {
    setEditingNoteId(null);
    setNoteTitle('');
    setNoteFolderId(
      selectedFolderId !== 'all' && selectedFolderId !== 'pinned'
        ? selectedFolderId
        : folders[0]?.id ?? ''
    );
    setNoteTagsInput('');
    setNoteBody('');
    setNoteDueDate('');
    setNoteDueTime('');
    setNoteReminderEnabled(false);
    setNotePinned(selectedFolderId === 'pinned');
    setNoteChecklist([]);
    setNewChecklistText('');
    setNoteModalOpen(true);
  };

  const openEditNoteModal = (note: Note) => {
    setEditingNoteId(note.id);
    setNoteTitle(note.title);
    setNoteFolderId(note.folderId);
    setNoteTagsInput(note.tags.join(', '));
    setNoteBody(note.body);
    setNoteDueDate(note.dueDate ?? '');
    setNoteDueTime(note.dueTime ?? '');
    setNoteReminderEnabled(Boolean(note.reminderEnabled && note.dueDate));
    setNotePinned(note.pinned);
    setNoteChecklist(note.checklist.map((c) => ({ ...c })));
    setNewChecklistText('');
    setNoteModalOpen(true);
  };

  useEffect(() => {
    if (autoOpenNewNote) {
      openNewNoteModal();
      onConsumeAutoOpenNewNote();
    }
  }, [autoOpenNewNote]);

  useEffect(() => {
    if (highlightedNoteId) {
      const target = notes.find((n) => n.id === highlightedNoteId);
      if (target) {
        openEditNoteModal(target);
      }
      onClearHighlightedNote();
    }
  }, [highlightedNoteId, notes]);

  const filteredNotes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return notes
      .filter((note) => {
        if (selectedFolderId === 'pinned' && !note.pinned) return false;
        if (
          selectedFolderId !== 'all' &&
          selectedFolderId !== 'pinned' &&
          note.folderId !== selectedFolderId
        ) {
          return false;
        }
        if (selectedTag && !note.tags.includes(selectedTag)) return false;
        if (!q) return true;
        return (
          note.title.toLowerCase().includes(q) ||
          note.body.toLowerCase().includes(q) ||
          note.tags.some((t) => t.toLowerCase().includes(q)) ||
          note.checklist.some((c) => c.text.toLowerCase().includes(q))
        );
      })
      .sort((a, b) => {
        if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
        return b.updatedAt.localeCompare(a.updatedAt);
      });
  }, [notes, selectedFolderId, selectedTag, searchQuery]);

  const handleAddChecklistItem = () => {
    const text = newChecklistText.trim();
    if (!text) return;
    setNoteChecklist((prev) => [...prev, { id: createId('chk'), text, done: false }]);
    setNewChecklistText('');
  };

  const handleSaveNoteSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const tags = noteTagsInput
      .split(',')
      .map((t) => t.trim().replace(/^#/, ''))
      .filter(Boolean);

    const cleanDueDate = noteDueDate || null;
    const cleanDueTime = cleanDueDate && noteDueTime ? noteDueTime : null;
    const cleanReminderEnabled = Boolean(cleanDueDate && noteReminderEnabled);

    onSaveNote({
      id: editingNoteId ?? undefined,
      title: noteTitle.trim() || 'Untitled Memory',
      folderId: noteFolderId || folders[0]?.id || '',
      tags,
      body: noteBody,
      checklist: noteChecklist,
      pinned: notePinned,
      dueDate: cleanDueDate,
      dueTime: cleanDueTime,
      reminderEnabled: cleanReminderEnabled,
    });
    setNoteModalOpen(false);
  };

  const handleOpenNewFolder = () => {
    setEditingFolder(null);
    setFolderName('');
    setFolderEmoji('📁');
    setFolderModalOpen(true);
  };

  const handleOpenEditFolder = (folder: Folder) => {
    setEditingFolder(folder);
    setFolderName(folder.name);
    setFolderEmoji(folder.emoji);
    setFolderModalOpen(true);
  };

  const handleSaveFolderSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = folderName.trim();
    if (!cleanName) return;
    if (editingFolder) {
      onRenameFolder(editingFolder.id, cleanName, folderEmoji || '📁');
    } else {
      onCreateFolder(cleanName, folderEmoji || '📁');
    }
    setFolderModalOpen(false);
  };

  const handleCopyNote = (note: Note) => {
    const lines = [note.title];
    if (note.body) lines.push('', note.body);
    if (note.checklist.length > 0) {
      lines.push('', ...note.checklist.map((c) => `${c.done ? '[x]' : '[ ]'} ${c.text}`));
    }
    onCopyText(lines.join('\n'), 'Note');
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-semibold text-slate-900 dark:text-slate-100">
            Work & Memory Hub
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            Your &quot;Don&apos;t Forget&quot; knowledge base with folders, checklists, links, and tags.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleOpenNewFolder}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
          >
            <FolderPlus className="w-4 h-4" />
            <span>New Folder</span>
          </button>
          <button
            type="button"
            onClick={openNewNoteModal}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl accent-bg text-white text-xs sm:text-sm font-medium transition-colors"
          >
            <Plus className="w-4 h-4" />
            <span>New Memory</span>
          </button>
        </div>
      </div>

      {/* Main Split: Folders + Notes */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Folders Sidebar */}
        <div className="lg:col-span-3 space-y-4">
          <div className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 space-y-1">
            <div className="px-2.5 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Collections
            </div>
            <button
              type="button"
              onClick={() => onSelectFolderId('all')}
              className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs sm:text-sm font-medium transition-colors ${
                selectedFolderId === 'all'
                  ? 'accent-soft-bg accent-text'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/60'
              }`}
            >
              <span>🗂️ All Memories</span>
              <span className="text-xs opacity-75">{notes.length}</span>
            </button>
            <button
              type="button"
              onClick={() => onSelectFolderId('pinned')}
              className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs sm:text-sm font-medium transition-colors ${
                selectedFolderId === 'pinned'
                  ? 'accent-soft-bg accent-text'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/60'
              }`}
            >
              <span>📌 Pinned</span>
              <span className="text-xs opacity-75">{notes.filter((n) => n.pinned).length}</span>
            </button>

            <div className="pt-2 px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Folders
            </div>
            {folders.map((folder) => {
              const count = notes.filter((n) => n.folderId === folder.id).length;
              const active = selectedFolderId === folder.id;
              return (
                <div
                  key={folder.id}
                  className={`group flex items-center justify-between rounded-xl px-2 py-1 transition-colors ${
                    active
                      ? 'accent-soft-bg accent-text'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/60'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => onSelectFolderId(folder.id)}
                    className="flex-1 flex items-center gap-2 px-1 py-1 text-left text-xs sm:text-sm font-medium min-w-0"
                  >
                    <span>{folder.emoji}</span>
                    <span className="truncate">{folder.name}</span>
                  </button>
                  <div className="flex items-center gap-1 shrink-0">
                    <span className="text-xs opacity-70 px-1">{count}</span>
                    <button
                      type="button"
                      onClick={() => handleOpenEditFolder(folder)}
                      title="Rename folder"
                      className="opacity-0 group-hover:opacity-100 focus:opacity-100 p-1 rounded hover:bg-white/70 dark:hover:bg-slate-700 transition-opacity"
                    >
                      <Edit3 className="w-3 h-3" />
                    </button>
                    {folders.length > 1 && (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteFolder(folder)}
                        title="Delete folder"
                        className="opacity-0 group-hover:opacity-100 focus:opacity-100 p-1 rounded text-rose-500 hover:bg-white/70 dark:hover:bg-slate-700 transition-opacity"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Notes Content Area */}
        <div className="lg:col-span-9 space-y-4">
          {/* Search & Tags Bar */}
          <div className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5 space-y-3">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filter memories by title, body, checklist item, or #tag..."
                className="w-full pl-10 pr-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/50 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 accent-ring"
              />
            </div>

            {allTags.length > 0 && (
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-[11px] font-medium text-slate-400 flex items-center gap-1 mr-1">
                  <Tag className="w-3 h-3" /> Tags:
                </span>
                <button
                  type="button"
                  onClick={() => setSelectedTag(null)}
                  className={`px-2.5 py-1 rounded-full text-xs font-medium transition-colors ${
                    selectedTag === null
                      ? 'accent-bg text-white'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                  }`}
                >
                  All
                </button>
                {allTags.map((tag) => (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => setSelectedTag(selectedTag === tag ? null : tag)}
                    className={`px-2.5 py-1 rounded-full text-xs font-medium transition-colors ${
                      selectedTag === tag
                        ? 'accent-bg text-white'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                    }`}
                  >
                    #{tag}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Notes Grid */}
          {filteredNotes.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-12 text-center">
              <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                No memories match this filter yet.
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 mb-4">
                Create a note with checklists, links, and tags to keep important info handy.
              </p>
              <button
                type="button"
                onClick={openNewNoteModal}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl accent-bg text-white text-xs font-medium"
              >
                <Plus className="w-4 h-4" />
                Create Memory
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredNotes.map((note) => {
                const folder = folderMap.get(note.folderId);
                const due = note.dueDate ? formatTaskDueWithTime(note.dueDate, note.dueTime) : null;
                const hasActiveReminder = Boolean(
                  note.reminderEnabled && note.dueDate && !note.reminderNotifiedAt
                );
                const wasReminded = Boolean(
                  note.reminderEnabled && note.dueDate && note.reminderNotifiedAt
                );

                return (
                  <article
                    key={note.id}
                    className="flex flex-col rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs hover:border-slate-300 dark:hover:border-slate-700 transition-colors"
                  >
                    {/* Card Header */}
                    <div className="flex items-start justify-between gap-2 mb-2">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                          {folder ? `${folder.emoji} ${folder.name}` : 'Memory'}
                        </span>
                        {due && (
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium ${
                              due.isUrgent
                                ? 'bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300'
                                : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                            }`}
                          >
                            <Calendar className="w-3 h-3" />
                            {due.text}
                          </span>
                        )}
                        {hasActiveReminder && (
                          <span
                            title={`Reminder set for ${note.dueDate} at ${formatTime12h(note.dueTime) || '9:00 AM'}`}
                            className="inline-flex items-center px-1.5 py-0.5 rounded-md accent-soft-bg accent-text"
                          >
                            <BellRing className="w-3 h-3" />
                          </span>
                        )}
                        {wasReminded && (
                          <span className="px-1.5 py-0.5 rounded-md text-[10px] font-medium bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300">
                            Reminded
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => onTogglePinNote(note.id)}
                          title={note.pinned ? 'Unpin from Overview' : 'Pin to Overview'}
                          className={`p-1.5 rounded-lg transition-colors ${
                            note.pinned
                              ? 'accent-soft-bg accent-text'
                              : 'text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                          }`}
                        >
                          <Pin className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleCopyNote(note)}
                          title="Copy note"
                          className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                        >
                          <Copy className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditNoteModal(note)}
                          title="Edit note"
                          className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteNote(note)}
                          title="Delete note"
                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/10 transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100 mb-1.5">
                      {note.title}
                    </h3>

                    {note.body && (
                      <div className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 whitespace-pre-wrap leading-relaxed mb-3">
                        {renderBodyWithLinks(note.body)}
                      </div>
                    )}

                    {/* Inline Mini-Checklist */}
                    {note.checklist.length > 0 && (
                      <div className="space-y-1.5 mb-3 pt-2 border-t border-slate-100 dark:border-slate-800">
                        {note.checklist.map((item) => (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => onToggleChecklistItem(note.id, item.id)}
                            className="w-full flex items-start gap-2 text-left text-xs py-0.5 group"
                          >
                            {item.done ? (
                              <CheckSquare className="w-4 h-4 accent-text shrink-0 mt-0.5" />
                            ) : (
                              <Square className="w-4 h-4 text-slate-400 group-hover:text-slate-600 dark:group-hover:text-slate-200 shrink-0 mt-0.5" />
                            )}
                            <span
                              className={
                                item.done
                                  ? 'line-through text-slate-400 dark:text-slate-500'
                                  : 'text-slate-700 dark:text-slate-200'
                              }
                            >
                              {item.text}
                            </span>
                          </button>
                        ))}
                      </div>
                    )}

                    {/* Tags Footer */}
                    {note.tags.length > 0 && (
                      <div className="mt-auto pt-2 flex flex-wrap gap-1.5">
                        {note.tags.map((tag) => (
                          <button
                            key={tag}
                            type="button"
                            onClick={() => setSelectedTag(tag)}
                            className="text-[11px] font-medium px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 hover:accent-text"
                          >
                            #{tag}
                          </button>
                        ))}
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Note Editor Modal */}
      <Modal
        open={noteModalOpen}
        onClose={() => setNoteModalOpen(false)}
        title={editingNoteId ? 'Edit Memory' : 'New Memory'}
        description="Supports clickable URLs, tags, due reminders, and inline checklists."
        maxWidthClass="max-w-2xl"
      >
        <form onSubmit={handleSaveNoteSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Title
              </label>
              <input
                type="text"
                required
                value={noteTitle}
                onChange={(e) => setNoteTitle(e.target.value)}
                placeholder="e.g., Server SSH Cheat Sheet or Weekly Reading"
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/60 text-sm text-slate-900 dark:text-slate-100 accent-ring"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Folder
              </label>
              <select
                value={noteFolderId}
                onChange={(e) => setNoteFolderId(e.target.value)}
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/60 text-sm text-slate-900 dark:text-slate-100 accent-ring"
              >
                {folders.map((folder) => (
                  <option key={folder.id} value={folder.id}>
                    {folder.emoji} {folder.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Reminder Date (Optional)
              </label>
              <input
                type="date"
                aria-label="Note reminder date"
                value={noteDueDate}
                onChange={(e) => {
                  const next = e.target.value;
                  setNoteDueDate(next);
                  if (!next) {
                    setNoteDueTime('');
                    setNoteReminderEnabled(false);
                  }
                }}
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/60 text-sm text-slate-900 dark:text-slate-100 accent-ring"
              />
            </div>

            <div className="sm:col-span-2 flex flex-wrap items-center gap-2">
              <label className="inline-flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                <Clock className="w-3.5 h-3.5" />
                <input
                  type="time"
                  aria-label="Note reminder time"
                  value={noteDueTime}
                  onChange={(e) => {
                    const next = e.target.value;
                    setNoteDueTime(next);
                    if (next) {
                      if (!noteDueDate) setNoteDueDate(getTodayKey());
                      setNoteReminderEnabled(true);
                    }
                  }}
                  className="px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/60 text-xs text-slate-900 dark:text-slate-100 accent-ring"
                />
              </label>

              <button
                type="button"
                onClick={() => {
                  if (noteReminderEnabled) {
                    setNoteReminderEnabled(false);
                  } else {
                    if (!noteDueDate) setNoteDueDate(getTodayKey());
                    if (!noteDueTime) setNoteDueTime('09:00');
                    setNoteReminderEnabled(true);
                  }
                }}
                aria-pressed={noteReminderEnabled}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-medium transition-colors ${
                  noteReminderEnabled
                    ? 'border-transparent accent-soft-bg accent-text'
                    : 'border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/60 text-slate-600 dark:text-slate-300'
                }`}
              >
                {noteReminderEnabled ? (
                  <BellRing className="w-3.5 h-3.5" />
                ) : (
                  <Bell className="w-3.5 h-3.5" />
                )}
                <span>{noteReminderEnabled ? 'Reminder On' : 'Remind Me'}</span>
              </button>
              {noteReminderEnabled && noteDueDate && (
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  Alert: {formatTaskDueWithTime(noteDueDate, noteDueTime || '09:00').text}
                </span>
              )}
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Tags (comma-separated)
              </label>
              <input
                type="text"
                value={noteTagsInput}
                onChange={(e) => setNoteTagsInput(e.target.value)}
                placeholder="work, links, urgent"
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/60 text-sm text-slate-900 dark:text-slate-100 accent-ring"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              Body (URLs starting with https:// become clickable automatically)
            </label>
            <textarea
              rows={5}
              value={noteBody}
              onChange={(e) => setNoteBody(e.target.value)}
              placeholder="Write notes, paste helpful URLs, or key reminders..."
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/60 text-sm text-slate-900 dark:text-slate-100 accent-ring"
            />
          </div>

          {/* Inline Checklist Editor */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 space-y-2.5">
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Inline Mini-Checklist
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={newChecklistText}
                onChange={(e) => setNewChecklistText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddChecklistItem();
                  }
                }}
                placeholder="Add a checklist step..."
                className="flex-1 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs sm:text-sm text-slate-900 dark:text-slate-100 accent-ring"
              />
              <button
                type="button"
                onClick={handleAddChecklistItem}
                className="px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700"
              >
                Add Item
              </button>
            </div>
            {noteChecklist.length > 0 && (
              <div className="space-y-1.5 max-h-36 overflow-y-auto pt-1">
                {noteChecklist.map((item) => (
                  <div key={item.id} className="flex items-center justify-between gap-2 text-xs">
                    <button
                      type="button"
                      onClick={() =>
                        setNoteChecklist((prev) =>
                          prev.map((c) => (c.id === item.id ? { ...c, done: !c.done } : c))
                        )
                      }
                      className="flex items-center gap-2 text-left flex-1 min-w-0"
                    >
                      {item.done ? (
                        <CheckSquare className="w-4 h-4 accent-text shrink-0" />
                      ) : (
                        <Square className="w-4 h-4 text-slate-400 shrink-0" />
                      )}
                      <span className={`truncate ${item.done ? 'line-through text-slate-400' : ''}`}>
                        {item.text}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setNoteChecklist((prev) => prev.filter((c) => c.id !== item.id))
                      }
                      className="p-1 text-slate-400 hover:text-rose-500"
                      aria-label="Remove checklist item"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="flex items-center justify-between pt-2">
            <label className="inline-flex items-center gap-2 text-xs sm:text-sm text-slate-700 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={notePinned}
                onChange={(e) => setNotePinned(e.target.checked)}
                className="rounded border-slate-300"
              />
              <span>Pin to Overview Dashboard</span>
            </label>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setNoteModalOpen(false)}
                className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs sm:text-sm font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl accent-bg text-white text-xs sm:text-sm font-medium"
              >
                {editingNoteId ? 'Save Changes' : 'Create Memory'}
              </button>
            </div>
          </div>
        </form>
      </Modal>

      {/* Folder Create/Rename Modal */}
      <Modal
        open={folderModalOpen}
        onClose={() => setFolderModalOpen(false)}
        title={editingFolder ? 'Rename Folder' : 'New Folder'}
        maxWidthClass="max-w-sm"
      >
        <form onSubmit={handleSaveFolderSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
              Icon Emoji
            </label>
            <div className="flex flex-wrap gap-1.5 mb-2">
              {FOLDER_EMOJIS.map((em) => (
                <button
                  key={em}
                  type="button"
                  onClick={() => setFolderEmoji(em)}
                  className={`w-8 h-8 rounded-lg flex items-center justify-center text-base border transition-colors ${
                    folderEmoji === em
                      ? 'accent-soft-bg accent-border'
                      : 'border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  {em}
                </button>
              ))}
            </div>
            <input
              type="text"
              value={folderEmoji}
              onChange={(e) => setFolderEmoji(e.target.value)}
              maxLength={4}
              className="w-20 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-center text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              Folder Name
            </label>
            <input
              type="text"
              required
              value={folderName}
              onChange={(e) => setFolderName(e.target.value)}
              placeholder="e.g., Reading List"
              className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/60 text-sm text-slate-900 dark:text-slate-100 accent-ring"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setFolderModalOpen(false)}
              className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs sm:text-sm font-medium text-slate-600 dark:text-slate-300"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-xl accent-bg text-white text-xs sm:text-sm font-medium"
            >
              {editingFolder ? 'Save' : 'Create'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Delete Note Confirmation */}
      <Modal
        open={confirmDeleteNote !== null}
        onClose={() => setConfirmDeleteNote(null)}
        title="Delete Memory?"
        maxWidthClass="max-w-sm"
      >
        <p className="text-sm text-slate-600 dark:text-slate-300 mb-5">
          Are you sure you want to permanently delete{' '}
          <span className="font-semibold text-slate-900 dark:text-slate-100">
            {confirmDeleteNote?.title}
          </span>
          ?
        </p>
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={() => setConfirmDeleteNote(null)}
            className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-600 dark:text-slate-300"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => {
              if (confirmDeleteNote) onDeleteNote(confirmDeleteNote.id);
              setConfirmDeleteNote(null);
            }}
            className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-medium"
          >
            Delete
          </button>
        </div>
      </Modal>

      {/* Delete Folder Confirmation */}
      <Modal
        open={confirmDeleteFolder !== null}
        onClose={() => setConfirmDeleteFolder(null)}
        title="Delete Folder?"
        maxWidthClass="max-w-sm"
      >
        <p className="text-sm text-slate-600 dark:text-slate-300 mb-5">
          Delete folder{' '}
          <span className="font-semibold text-slate-900 dark:text-slate-100">
            {confirmDeleteFolder?.emoji} {confirmDeleteFolder?.name}
          </span>
          ? Notes inside it will be moved safely to your first remaining folder.
        </p>
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={() => setConfirmDeleteFolder(null)}
            className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-600 dark:text-slate-300"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => {
              if (confirmDeleteFolder) onDeleteFolder(confirmDeleteFolder.id);
              setConfirmDeleteFolder(null);
            }}
            className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-medium"
          >
            Delete Folder
          </button>
        </div>
      </Modal>
    </div>
  );
};
