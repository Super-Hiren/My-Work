import type { Note, Project, ProjectMilestone, ProjectStatus, Task } from '../types/workspace';

export interface ProjectStatusMeta {
  id: ProjectStatus;
  label: string;
  badgeClass: string;
}

export const PROJECT_STATUSES: ProjectStatusMeta[] = [
  {
    id: 'active',
    label: 'Active',
    badgeClass: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300',
  },
  {
    id: 'paused',
    label: 'Paused',
    badgeClass: 'bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300',
  },
  {
    id: 'completed',
    label: 'Completed',
    badgeClass: 'bg-indigo-100 text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-300',
  },
  {
    id: 'archived',
    label: 'Archived',
    badgeClass: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400',
  },
];

export function getProjectStatusMeta(status: ProjectStatus): ProjectStatusMeta {
  return PROJECT_STATUSES.find((s) => s.id === status) ?? PROJECT_STATUSES[0];
}

export interface ProjectProgress {
  completed: number;
  total: number;
  percent: number;
}

export function calculateProjectProgress(milestones: ProjectMilestone[]): ProjectProgress {
  const total = milestones.length;
  if (total === 0) {
    return { completed: 0, total: 0, percent: 0 };
  }
  const completed = milestones.filter((m) => m.done).length;
  return {
    completed,
    total,
    percent: Math.round((completed / total) * 100),
  };
}

export function getProjectLinkedNotes(notes: Note[], projectId: string): Note[] {
  return notes.filter((n) => n.projectId === projectId);
}

export function getProjectLinkedTasks(tasks: Task[], projectId: string): Task[] {
  return tasks.filter((t) => t.projectId === projectId);
}

const STATUS_ORDER: Record<ProjectStatus, number> = {
  active: 0,
  paused: 1,
  completed: 2,
  archived: 3,
};

export function sortProjects(projects: Project[]): Project[] {
  return [...projects].sort((a, b) => {
    if (STATUS_ORDER[a.status] !== STATUS_ORDER[b.status]) {
      return STATUS_ORDER[a.status] - STATUS_ORDER[b.status];
    }
    return b.updatedAt.localeCompare(a.updatedAt);
  });
}
