import React, { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  Calendar,
  Check,
  CheckSquare,
  Edit3,
  FolderKanban,
  Link2,
  PauseCircle,
  Plus,
  Search,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import type {
  AccentColor,
  Note,
  Project,
  ProjectMilestone,
  ProjectStatus,
  Task,
} from '../types/workspace';
import { ACCENT_PALETTES } from '../lib/theme';
import {
  calculateProjectProgress,
  getProjectLinkedNotes,
  getProjectLinkedTasks,
  getProjectStatusMeta,
  sortProjects,
} from '../lib/projects';
import { createId, formatDueBadge } from '../lib/storage';
import { Modal } from './Modal';

export type ProjectInput = Omit<Project, 'id' | 'createdAt' | 'updatedAt'> & {
  id?: string;
};

interface ProjectsViewProps {
  projects: Project[];
  notes: Note[];
  tasks: Task[];
  autoOpenNewProject: boolean;
  onConsumeAutoOpenNewProject: () => void;
  onSaveProject: (project: ProjectInput) => void;
  onDeleteProject: (projectId: string) => void;
  onToggleMilestone: (projectId: string, milestoneId: string) => void;
  onUpdateProjectLinks: (
    projectId: string,
    linkedNoteIds: string[],
    linkedTaskIds: string[]
  ) => void;
  onOpenNote: (noteId: string) => void;
  onToggleTask: (taskId: string) => void;
}

const PROJECT_EMOJIS = ['🚀', '💼', '🎯', '🛠️', '📱', '📚', '🧠', '💡', '⚡', '🏗️'];

export const ProjectsView: React.FC<ProjectsViewProps> = ({
  projects,
  notes,
  tasks,
  autoOpenNewProject,
  onConsumeAutoOpenNewProject,
  onSaveProject,
  onDeleteProject,
  onToggleMilestone,
  onUpdateProjectLinks,
  onOpenNote,
  onToggleTask,
}) => {
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'paused' | 'completed'>('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Create / Edit Project Modal state
  const [projectModalOpen, setProjectModalOpen] = useState(false);
  const [editingProjectId, setEditingProjectId] = useState<string | null>(null);
  const [formName, setFormName] = useState('');
  const [formDescription, setFormDescription] = useState('');
  const [formEmoji, setFormEmoji] = useState('🚀');
  const [formColor, setFormColor] = useState<AccentColor>('indigo');
  const [formStatus, setFormStatus] = useState<ProjectStatus>('active');
  const [formStartDate, setFormStartDate] = useState('');
  const [formTargetDate, setFormTargetDate] = useState('');
  const [formMilestones, setFormMilestones] = useState<ProjectMilestone[]>([]);
  const [newMilestoneTitle, setNewMilestoneTitle] = useState('');
  const [newMilestoneDue, setNewMilestoneDue] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  // Link Notes & Tasks Modal state
  const [linkingProject, setLinkingProject] = useState<Project | null>(null);
  const [linkSearch, setLinkSearch] = useState('');
  const [selectedNoteIds, setSelectedNoteIds] = useState<Set<string>>(new Set());
  const [selectedTaskIds, setSelectedTaskIds] = useState<Set<string>>(new Set());

  // Delete Confirmation Modal
  const [confirmDeleteProject, setConfirmDeleteProject] = useState<Project | null>(null);

  const openNewProjectModal = () => {
    setEditingProjectId(null);
    setFormName('');
    setFormDescription('');
    setFormEmoji('🚀');
    setFormColor('indigo');
    setFormStatus(statusFilter === 'all' ? 'active' : statusFilter);
    setFormStartDate('');
    setFormTargetDate('');
    setFormMilestones([]);
    setNewMilestoneTitle('');
    setNewMilestoneDue('');
    setFormError(null);
    setProjectModalOpen(true);
  };

  const openEditProjectModal = (proj: Project) => {
    setEditingProjectId(proj.id);
    setFormName(proj.name);
    setFormDescription(proj.description);
    setFormEmoji(proj.emoji || '🚀');
    setFormColor(proj.color || 'indigo');
    setFormStatus(proj.status);
    setFormStartDate(proj.startDate ?? '');
    setFormTargetDate(proj.targetDate ?? '');
    setFormMilestones(proj.milestones.map((m) => ({ ...m })));
    setNewMilestoneTitle('');
    setNewMilestoneDue('');
    setFormError(null);
    setProjectModalOpen(true);
  };

  useEffect(() => {
    if (autoOpenNewProject) {
      openNewProjectModal();
      onConsumeAutoOpenNewProject();
    }
  }, [autoOpenNewProject]);

  const openLinkModal = (proj: Project) => {
    setLinkingProject(proj);
    setLinkSearch('');
    setSelectedNoteIds(new Set(notes.filter((n) => n.projectId === proj.id).map((n) => n.id)));
    setSelectedTaskIds(new Set(tasks.filter((t) => t.projectId === proj.id).map((t) => t.id)));
  };

  const counts = useMemo(
    () => ({
      active: projects.filter((p) => p.status === 'active').length,
      paused: projects.filter((p) => p.status === 'paused').length,
      completed: projects.filter((p) => p.status === 'completed').length,
    }),
    [projects]
  );

  const filteredProjects = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return sortProjects(
      projects.filter((p) => {
        if (statusFilter !== 'all' && p.status !== statusFilter) return false;
        if (!q) return true;
        return (
          p.name.toLowerCase().includes(q) ||
          p.description.toLowerCase().includes(q) ||
          p.milestones.some((m) => m.title.toLowerCase().includes(q))
        );
      })
    );
  }, [projects, statusFilter, searchQuery]);

  const handleAddMilestoneToForm = () => {
    const title = newMilestoneTitle.trim();
    if (!title) return;
    setFormMilestones((prev) => [
      ...prev,
      {
        id: createId('ms'),
        title,
        dueDate: newMilestoneDue || null,
        done: false,
      },
    ]);
    setNewMilestoneTitle('');
    setNewMilestoneDue('');
  };

  const handleSaveProjectSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const name = formName.trim();
    if (!name) {
      setFormError('Project name is required.');
      return;
    }
    if (formStartDate && formTargetDate && formTargetDate < formStartDate) {
      setFormError('Target date must be on or after the start date.');
      return;
    }

    onSaveProject({
      id: editingProjectId ?? undefined,
      name,
      description: formDescription.trim(),
      emoji: formEmoji || '🚀',
      color: formColor,
      status: formStatus,
      startDate: formStartDate || null,
      targetDate: formTargetDate || null,
      milestones: formMilestones,
    });
    setProjectModalOpen(false);
  };

  const handleSaveLinksSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!linkingProject) return;
    onUpdateProjectLinks(
      linkingProject.id,
      Array.from(selectedNoteIds),
      Array.from(selectedTaskIds)
    );
    setLinkingProject(null);
  };

  const projectMap = useMemo(() => new Map(projects.map((p) => [p.id, p])), [projects]);

  const filteredLinkNotes = useMemo(() => {
    const q = linkSearch.trim().toLowerCase();
    if (!q) return notes;
    return notes.filter((n) => n.title.toLowerCase().includes(q));
  }, [notes, linkSearch]);

  const filteredLinkTasks = useMemo(() => {
    const q = linkSearch.trim().toLowerCase();
    if (!q) return tasks;
    return tasks.filter((t) => t.title.toLowerCase().includes(q));
  }, [tasks, linkSearch]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-semibold text-slate-900 dark:text-slate-100">
            Projects
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            Organize multi-step initiatives, milestones, and linked notes &amp; tasks.
          </p>
        </div>

        <button
          type="button"
          onClick={openNewProjectModal}
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl accent-bg text-white text-xs sm:text-sm font-medium self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          <span>New Project</span>
        </button>
      </div>

      {/* Status Summary Cards */}
      <section className="grid grid-cols-3 gap-3 sm:gap-4">
        <button
          type="button"
          onClick={() => setStatusFilter(statusFilter === 'active' ? 'all' : 'active')}
          className={`text-left rounded-2xl border p-4 transition-colors ${
            statusFilter === 'active'
              ? 'accent-border accent-soft-bg'
              : 'border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-slate-300 dark:hover:border-slate-700'
          }`}
        >
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 mb-1">
            <span className="text-xs font-medium">Active</span>
            <FolderKanban className="w-4 h-4 text-emerald-500" />
          </div>
          <div className="text-xl sm:text-2xl font-semibold text-slate-900 dark:text-slate-100">
            {counts.active}
          </div>
        </button>

        <button
          type="button"
          onClick={() => setStatusFilter(statusFilter === 'paused' ? 'all' : 'paused')}
          className={`text-left rounded-2xl border p-4 transition-colors ${
            statusFilter === 'paused'
              ? 'accent-border accent-soft-bg'
              : 'border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-slate-300 dark:hover:border-slate-700'
          }`}
        >
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 mb-1">
            <span className="text-xs font-medium">Paused</span>
            <PauseCircle className="w-4 h-4 text-amber-500" />
          </div>
          <div className="text-xl sm:text-2xl font-semibold text-slate-900 dark:text-slate-100">
            {counts.paused}
          </div>
        </button>

        <button
          type="button"
          onClick={() => setStatusFilter(statusFilter === 'completed' ? 'all' : 'completed')}
          className={`text-left rounded-2xl border p-4 transition-colors ${
            statusFilter === 'completed'
              ? 'accent-border accent-soft-bg'
              : 'border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-slate-300 dark:hover:border-slate-700'
          }`}
        >
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 mb-1">
            <span className="text-xs font-medium">Completed</span>
            <Check className="w-4 h-4 accent-text" />
          </div>
          <div className="text-xl sm:text-2xl font-semibold text-slate-900 dark:text-slate-100">
            {counts.completed}
          </div>
        </button>
      </section>

      {/* Filter Tabs & Search */}
      <div className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 flex-wrap">
          {(
            [
              { id: 'all', label: `All (${projects.length})` },
              { id: 'active', label: `Active (${counts.active})` },
              { id: 'paused', label: `Paused (${counts.paused})` },
              { id: 'completed', label: `Completed (${counts.completed})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-medium transition-colors ${
                statusFilter === tab.id
                  ? 'accent-bg text-white'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search projects..."
            className="w-full pl-9 pr-3.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/50 text-xs sm:text-sm text-slate-900 dark:text-slate-100 accent-ring"
          />
        </div>
      </div>

      {/* Projects Grid */}
      {filteredProjects.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-12 text-center">
          <FolderKanban className="w-8 h-8 mx-auto text-slate-400 mb-3" />
          <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
            {projects.length === 0
              ? 'No projects created yet.'
              : 'No projects match your current filter.'}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 mb-4">
            Track milestones, deadlines, and connect your Notes and Tasks in one place.
          </p>
          <button
            type="button"
            onClick={openNewProjectModal}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl accent-bg text-white text-xs font-medium"
          >
            <Plus className="w-4 h-4" />
            <span>Create Project</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filteredProjects.map((project) => {
            const statusMeta = getProjectStatusMeta(project.status);
            const progress = calculateProjectProgress(project.milestones);
            const linkedNotes = getProjectLinkedNotes(notes, project.id);
            const linkedTasks = getProjectLinkedTasks(tasks, project.id);
            const palette = ACCENT_PALETTES[project.color] ?? ACCENT_PALETTES.indigo;
            const targetDue =
              project.targetDate && project.status !== 'completed'
                ? formatDueBadge(project.targetDate)
                : null;

            return (
              <article
                key={project.id}
                className="flex flex-col rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs space-y-4"
              >
                {/* Card Header */}
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-start gap-2.5 min-w-0">
                    <span
                      className="w-10 h-10 rounded-xl flex items-center justify-center text-lg shrink-0 text-white shadow-xs"
                      style={{ backgroundColor: palette.swatch }}
                    >
                      {project.emoji || '🚀'}
                    </span>
                    <div className="min-w-0">
                      <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 truncate">
                        {project.name}
                      </h2>
                      <div className="flex items-center gap-1.5 flex-wrap mt-0.5">
                        <span
                          className={`px-2 py-0.5 rounded-md text-[11px] font-medium ${statusMeta.badgeClass}`}
                        >
                          {statusMeta.label}
                        </span>
                        {targetDue && (
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium ${
                              targetDue.isUrgent
                                ? 'bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300'
                                : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                            }`}
                          >
                            <Calendar className="w-3 h-3" />
                            {targetDue.text}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => openLinkModal(project)}
                      title="Link Notes & Tasks"
                      className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      <Link2 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => openEditProjectModal(project)}
                      title="Edit project"
                      className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteProject(project)}
                      title="Delete project"
                      className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/10"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {project.description && (
                  <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 line-clamp-2">
                    {project.description}
                  </p>
                )}

                {/* Dates Row */}
                {(project.startDate || project.targetDate) && (
                  <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-800/40 rounded-xl px-3 py-1.5">
                    <span>Start: {project.startDate || '—'}</span>
                    <span>Target: {project.targetDate || '—'}</span>
                  </div>
                )}

                {/* Progress Bar based on Completed Milestones */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-600 dark:text-slate-300">
                      Milestones ({progress.completed}/{progress.total})
                    </span>
                    <span className="font-semibold text-slate-900 dark:text-slate-100">
                      {progress.percent}%
                    </span>
                  </div>
                  <div
                    role="progressbar"
                    aria-valuenow={progress.percent}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    className="w-full h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden"
                  >
                    <div
                      className="h-full rounded-full transition-all duration-300"
                      style={{
                        width: `${progress.percent}%`,
                        backgroundColor: palette.swatch,
                      }}
                    />
                  </div>
                </div>

                {/* Interactive Milestones */}
                {project.milestones.length > 0 && (
                  <div className="space-y-1.5 pt-1 border-t border-slate-100 dark:border-slate-800">
                    {project.milestones.map((ms) => (
                      <button
                        key={ms.id}
                        type="button"
                        onClick={() => onToggleMilestone(project.id, ms.id)}
                        className="w-full flex items-center justify-between gap-2 text-left text-xs py-0.5 group"
                      >
                        <span className="flex items-center gap-2 min-w-0">
                          {ms.done ? (
                            <CheckSquare className="w-4 h-4 accent-text shrink-0" />
                          ) : (
                            <Square className="w-4 h-4 text-slate-400 group-hover:text-slate-600 dark:group-hover:text-slate-200 shrink-0" />
                          )}
                          <span
                            className={`truncate ${
                              ms.done
                                ? 'line-through text-slate-400 dark:text-slate-500'
                                : 'text-slate-700 dark:text-slate-200'
                            }`}
                          >
                            {ms.title}
                          </span>
                        </span>
                        {ms.dueDate && (
                          <span className="text-[10px] text-slate-400 shrink-0">{ms.dueDate}</span>
                        )}
                      </button>
                    ))}
                  </div>
                )}

                {/* Linked Notes & Tasks Footer */}
                <div className="mt-auto pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2">
                  <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                    <span>
                      {linkedNotes.length} {linkedNotes.length === 1 ? 'note' : 'notes'} •{' '}
                      {linkedTasks.length} {linkedTasks.length === 1 ? 'task' : 'tasks'}
                    </span>
                    <button
                      type="button"
                      onClick={() => openLinkModal(project)}
                      className="inline-flex items-center gap-1 font-medium accent-text hover:underline"
                    >
                      <Link2 className="w-3 h-3" />
                      <span>Link items</span>
                    </button>
                  </div>

                  {(linkedNotes.length > 0 || linkedTasks.length > 0) && (
                    <div className="space-y-1">
                      {linkedNotes.slice(0, 2).map((note) => (
                        <button
                          key={note.id}
                          type="button"
                          onClick={() => onOpenNote(note.id)}
                          className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800/50 hover:bg-slate-100 dark:hover:bg-slate-800 text-left text-xs text-slate-700 dark:text-slate-200"
                        >
                          <BookOpen className="w-3.5 h-3.5 accent-text shrink-0" />
                          <span className="truncate">{note.title}</span>
                        </button>
                      ))}
                      {linkedTasks.slice(0, 2).map((task) => (
                        <button
                          key={task.id}
                          type="button"
                          onClick={() => onToggleTask(task.id)}
                          className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800/50 hover:bg-slate-100 dark:hover:bg-slate-800 text-left text-xs"
                        >
                          {task.done ? (
                            <CheckSquare className="w-3.5 h-3.5 accent-text shrink-0" />
                          ) : (
                            <Square className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          )}
                          <span
                            className={`truncate ${
                              task.done
                                ? 'line-through text-slate-400'
                                : 'text-slate-700 dark:text-slate-200'
                            }`}
                          >
                            {task.title}
                          </span>
                        </button>
                      ))}
                      {linkedNotes.length + linkedTasks.length > 4 && (
                        <div className="text-[11px] text-slate-400 px-1">
                          +{linkedNotes.length + linkedTasks.length - 4} more linked
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Create / Edit Project Modal */}
      <Modal
        open={projectModalOpen}
        onClose={() => setProjectModalOpen(false)}
        title={editingProjectId ? 'Edit Project' : 'New Project'}
        description="Define project timeline, status, and trackable milestones."
        maxWidthClass="max-w-2xl"
      >
        <form onSubmit={handleSaveProjectSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
            <div className="sm:col-span-8">
              <label
                htmlFor="proj-name"
                className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1"
              >
                Project Name
              </label>
              <input
                id="proj-name"
                type="text"
                required
                value={formName}
                onChange={(e) => setFormName(e.target.value)}
                placeholder="e.g., MySpace OS Launch"
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/60 text-sm text-slate-900 dark:text-slate-100 accent-ring"
              />
            </div>

            <div className="sm:col-span-4">
              <label
                htmlFor="proj-status"
                className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1"
              >
                Status
              </label>
              <select
                id="proj-status"
                value={formStatus}
                onChange={(e) => setFormStatus(e.target.value as ProjectStatus)}
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/60 text-sm text-slate-900 dark:text-slate-100 accent-ring"
              >
                <option value="active">Active</option>
                <option value="paused">Paused</option>
                <option value="completed">Completed</option>
              </select>
            </div>
          </div>

          <div>
            <label
              htmlFor="proj-desc"
              className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1"
            >
              Description
            </label>
            <textarea
              id="proj-desc"
              rows={2}
              value={formDescription}
              onChange={(e) => setFormDescription(e.target.value)}
              placeholder="Goals, scope, or key deliverables..."
              className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/60 text-sm text-slate-900 dark:text-slate-100 accent-ring"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="proj-start-date"
                className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1"
              >
                Start Date (Optional)
              </label>
              <input
                id="proj-start-date"
                type="date"
                value={formStartDate}
                onChange={(e) => setFormStartDate(e.target.value)}
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/60 text-sm text-slate-900 dark:text-slate-100 accent-ring"
              />
            </div>
            <div>
              <label
                htmlFor="proj-target-date"
                className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1"
              >
                Target Date (Optional)
              </label>
              <input
                id="proj-target-date"
                type="date"
                value={formTargetDate}
                onChange={(e) => setFormTargetDate(e.target.value)}
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/60 text-sm text-slate-900 dark:text-slate-100 accent-ring"
              />
            </div>
          </div>

          {/* Emoji & Color */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                Icon Emoji
              </label>
              <div className="flex flex-wrap gap-1.5">
                {PROJECT_EMOJIS.map((em) => (
                  <button
                    key={em}
                    type="button"
                    onClick={() => setFormEmoji(em)}
                    className={`w-8 h-8 rounded-lg flex items-center justify-center text-base border transition-colors ${
                      formEmoji === em
                        ? 'accent-soft-bg accent-border'
                        : 'border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    {em}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                Color Tag
              </label>
              <div className="flex flex-wrap gap-2">
                {Object.values(ACCENT_PALETTES).map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setFormColor(p.id)}
                    aria-label={`${p.label} project color`}
                    className={`w-8 h-8 rounded-xl flex items-center justify-center border-2 ${
                      formColor === p.id
                        ? 'border-slate-900 dark:border-white scale-105'
                        : 'border-transparent'
                    }`}
                    style={{ backgroundColor: p.swatch }}
                  >
                    {formColor === p.id && <Check className="w-4 h-4 text-white" />}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Milestones Builder */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 space-y-2.5">
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Milestones (Drives Project Progress Bar)
            </label>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={newMilestoneTitle}
                onChange={(e) => setNewMilestoneTitle(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddMilestoneToForm();
                  }
                }}
                placeholder="Milestone title..."
                className="flex-1 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs sm:text-sm text-slate-900 dark:text-slate-100 accent-ring"
              />
              <input
                type="date"
                value={newMilestoneDue}
                onChange={(e) => setNewMilestoneDue(e.target.value)}
                aria-label="Milestone due date"
                className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-700 dark:text-slate-200"
              />
              <button
                type="button"
                onClick={handleAddMilestoneToForm}
                className="px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700"
              >
                Add Milestone
              </button>
            </div>

            {formMilestones.length > 0 && (
              <div className="space-y-1.5 max-h-36 overflow-y-auto pt-1">
                {formMilestones.map((ms) => (
                  <div key={ms.id} className="flex items-center justify-between gap-2 text-xs">
                    <button
                      type="button"
                      onClick={() =>
                        setFormMilestones((prev) =>
                          prev.map((m) => (m.id === ms.id ? { ...m, done: !m.done } : m))
                        )
                      }
                      className="flex items-center gap-2 text-left flex-1 min-w-0"
                    >
                      {ms.done ? (
                        <CheckSquare className="w-4 h-4 accent-text shrink-0" />
                      ) : (
                        <Square className="w-4 h-4 text-slate-400 shrink-0" />
                      )}
                      <span className={`truncate ${ms.done ? 'line-through text-slate-400' : ''}`}>
                        {ms.title}
                      </span>
                      {ms.dueDate && (
                        <span className="text-[10px] text-slate-400 shrink-0">({ms.dueDate})</span>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setFormMilestones((prev) => prev.filter((m) => m.id !== ms.id))
                      }
                      aria-label="Remove milestone"
                      className="p-1 text-slate-400 hover:text-rose-500"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {formError && (
            <div className="rounded-xl bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/30 px-3.5 py-2 text-xs text-rose-700 dark:text-rose-300">
              {formError}
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setProjectModalOpen(false)}
              className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs sm:text-sm font-medium text-slate-600 dark:text-slate-300"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-xl accent-bg text-white text-xs sm:text-sm font-medium"
            >
              {editingProjectId ? 'Save Changes' : 'Create Project'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Link Notes & Tasks Modal */}
      <Modal
        open={linkingProject !== null}
        onClose={() => setLinkingProject(null)}
        title={`Link Items to ${linkingProject?.emoji ?? ''} ${linkingProject?.name ?? ''}`}
        description="Select existing Notes and Tasks to associate with this project via projectId."
        maxWidthClass="max-w-lg"
      >
        <form onSubmit={handleSaveLinksSubmit} className="space-y-4">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={linkSearch}
              onChange={(e) => setLinkSearch(e.target.value)}
              placeholder="Filter notes and tasks..."
              className="w-full pl-9 pr-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/60 text-xs sm:text-sm accent-ring"
            />
          </div>

          <div className="space-y-3 max-h-72 overflow-y-auto pr-1">
            <div>
              <h4 className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                Notes ({filteredLinkNotes.length})
              </h4>
              {filteredLinkNotes.length === 0 ? (
                <p className="text-xs text-slate-400">No matching notes.</p>
              ) : (
                <div className="space-y-1">
                  {filteredLinkNotes.map((note) => {
                    const checked = selectedNoteIds.has(note.id);
                    const otherProject =
                      note.projectId && note.projectId !== linkingProject?.id
                        ? projectMap.get(note.projectId)
                        : null;
                    return (
                      <label
                        key={note.id}
                        className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl border border-slate-200/80 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer text-xs"
                      >
                        <span className="flex items-center gap-2.5 min-w-0">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => {
                              setSelectedNoteIds((prev) => {
                                const next = new Set(prev);
                                if (next.has(note.id)) next.delete(note.id);
                                else next.add(note.id);
                                return next;
                              });
                            }}
                          />
                          <span className="truncate font-medium text-slate-800 dark:text-slate-200">
                            {note.title}
                          </span>
                        </span>
                        {otherProject && (
                          <span className="text-[10px] text-slate-400 shrink-0">
                            In: {otherProject.name}
                          </span>
                        )}
                      </label>
                    );
                  })}
                </div>
              )}
            </div>

            <div>
              <h4 className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                Tasks ({filteredLinkTasks.length})
              </h4>
              {filteredLinkTasks.length === 0 ? (
                <p className="text-xs text-slate-400">No matching tasks.</p>
              ) : (
                <div className="space-y-1">
                  {filteredLinkTasks.map((task) => {
                    const checked = selectedTaskIds.has(task.id);
                    const otherProject =
                      task.projectId && task.projectId !== linkingProject?.id
                        ? projectMap.get(task.projectId)
                        : null;
                    return (
                      <label
                        key={task.id}
                        className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl border border-slate-200/80 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer text-xs"
                      >
                        <span className="flex items-center gap-2.5 min-w-0">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => {
                              setSelectedTaskIds((prev) => {
                                const next = new Set(prev);
                                if (next.has(task.id)) next.delete(task.id);
                                else next.add(task.id);
                                return next;
                              });
                            }}
                          />
                          <span
                            className={`truncate font-medium ${
                              task.done
                                ? 'line-through text-slate-400'
                                : 'text-slate-800 dark:text-slate-200'
                            }`}
                          >
                            {task.title}
                          </span>
                        </span>
                        {otherProject && (
                          <span className="text-[10px] text-slate-400 shrink-0">
                            In: {otherProject.name}
                          </span>
                        )}
                      </label>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setLinkingProject(null)}
              className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs sm:text-sm font-medium text-slate-600 dark:text-slate-300"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-xl accent-bg text-white text-xs sm:text-sm font-medium"
            >
              Save Links
            </button>
          </div>
        </form>
      </Modal>

      {/* Delete Project Confirmation Modal */}
      <Modal
        open={confirmDeleteProject !== null}
        onClose={() => setConfirmDeleteProject(null)}
        title="Delete Project?"
        maxWidthClass="max-w-sm"
      >
        <p className="text-sm text-slate-600 dark:text-slate-300 mb-5">
          Delete{' '}
          <span className="font-semibold text-slate-900 dark:text-slate-100">
            {confirmDeleteProject?.emoji} {confirmDeleteProject?.name}
          </span>
          ? Linked notes and tasks will remain safe and simply be unlinked.
        </p>
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={() => setConfirmDeleteProject(null)}
            className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-600 dark:text-slate-300"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => {
              if (confirmDeleteProject) onDeleteProject(confirmDeleteProject.id);
              setConfirmDeleteProject(null);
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
