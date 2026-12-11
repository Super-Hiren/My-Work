import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  calculateProjectProgress,
  getProjectLinkedNotes,
  getProjectLinkedTasks,
  sortProjects,
} from '../projects';
import {
  createStarterWorkspaceData,
  loadWorkspaceData,
  saveWorkspaceData,
} from '../storage';
import { ProjectsView } from '../../components/ProjectsView';
import type { Project } from '../../types/workspace';

function makeProject(overrides: Partial<Project> = {}): Project {
  return {
    id: 'proj_1',
    name: 'Launch Website',
    description: 'Build and deploy portfolio',
    emoji: '🚀',
    color: 'indigo',
    status: 'active',
    startDate: '2026-12-01',
    targetDate: '2026-12-31',
    milestones: [
      { id: 'ms_1', title: 'Wireframes', dueDate: '2026-12-05', done: true },
      { id: 'ms_2', title: 'Frontend', dueDate: '2026-12-20', done: false },
    ],
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-10T00:00:00.000Z',
    ...overrides,
  };
}

describe('Projects Utilities & Persistence', () => {
  it('calculates milestone progress percentage accurately', () => {
    expect(calculateProjectProgress([])).toEqual({ completed: 0, total: 0, percent: 0 });
    expect(
      calculateProjectProgress([
        { id: 'm1', title: 'A', dueDate: null, done: true },
        { id: 'm2', title: 'B', dueDate: null, done: false },
        { id: 'm3', title: 'C', dueDate: null, done: true },
      ])
    ).toEqual({ completed: 2, total: 3, percent: 67 });
    expect(
      calculateProjectProgress([{ id: 'm1', title: 'Done', dueDate: null, done: true }])
    ).toEqual({ completed: 1, total: 1, percent: 100 });
  });

  it('sorts projects by status priority and resolves linked notes and tasks', () => {
    const pCompleted = makeProject({ id: 'p_comp', status: 'completed' });
    const pPaused = makeProject({ id: 'p_pause', status: 'paused' });
    const pActive = makeProject({ id: 'p_act', status: 'active' });

    expect(sortProjects([pCompleted, pPaused, pActive]).map((p) => p.id)).toEqual([
      'p_act',
      'p_pause',
      'p_comp',
    ]);

    const ws = createStarterWorkspaceData();
    ws.notes[0].projectId = 'p_act';
    ws.tasks[0].projectId = 'p_act';

    expect(getProjectLinkedNotes(ws.notes, 'p_act')).toHaveLength(1);
    expect(getProjectLinkedTasks(ws.tasks, 'p_act')).toHaveLength(1);
  });

  it('persists projects and linked projectIds in localStorage', () => {
    localStorage.clear();
    const ws = createStarterWorkspaceData();
    const project = makeProject({ id: 'proj_saved', name: 'Local OS Upgrade' });
    ws.projects.push(project);
    ws.notes[0].projectId = 'proj_saved';
    ws.tasks[0].projectId = 'proj_saved';

    expect(saveWorkspaceData(ws)).toBe(true);

    const reloaded = loadWorkspaceData();
    expect(reloaded.projects).toHaveLength(1);
    expect(reloaded.projects[0].name).toBe('Local OS Upgrade');
    expect(reloaded.projects[0].startDate).toBe('2026-12-01');
    expect(reloaded.notes[0].projectId).toBe('proj_saved');
    expect(reloaded.tasks[0].projectId).toBe('proj_saved');
  });
});

describe('ProjectsView UI', () => {
  beforeEach(() => {
    (globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  });

  it('renders projects, filters by status, creates projects, links items, and deletes', async () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    const ws = createStarterWorkspaceData();
    const activeProj = makeProject({ id: 'p1', name: 'Alpha Build', status: 'active' });
    const pausedProj = makeProject({ id: 'p2', name: 'Beta Research', status: 'paused', milestones: [] });

    const onSaveProject = vi.fn();
    const onDeleteProject = vi.fn();
    const onToggleMilestone = vi.fn();
    const onUpdateProjectLinks = vi.fn();
    const onOpenNote = vi.fn();
    const onToggleTask = vi.fn();

    await act(async () => {
      root.render(
        React.createElement(ProjectsView, {
          projects: [activeProj, pausedProj],
          notes: ws.notes,
          tasks: ws.tasks,
          autoOpenNewProject: false,
          onConsumeAutoOpenNewProject: vi.fn(),
          onSaveProject,
          onDeleteProject,
          onToggleMilestone,
          onUpdateProjectLinks,
          onOpenNote,
          onToggleTask,
        })
      );
    });

    expect(container.textContent).toContain('Alpha Build');
    expect(container.textContent).toContain('Beta Research');
    expect(container.textContent).toContain('50%');

    const progressBar = container.querySelector('[role="progressbar"]');
    expect(progressBar?.getAttribute('aria-valuenow')).toBe('50');

    // Filter to Paused
    const pausedTab = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Paused (1)')
    );
    expect(pausedTab).toBeDefined();
    await act(async () => {
      pausedTab!.click();
    });
    expect(container.textContent).toContain('Beta Research');
    expect(container.textContent).not.toContain('Alpha Build');

    // Reset filter to All
    const allTab = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('All (2)')
    );
    await act(async () => {
      allTab!.click();
    });

    // Toggle milestone on Alpha Build
    const milestoneBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Frontend')
    );
    expect(milestoneBtn).toBeDefined();
    await act(async () => {
      milestoneBtn!.click();
    });
    expect(onToggleMilestone).toHaveBeenCalledWith('p1', 'ms_2');

    // Open New Project modal and create project
    const newProjBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('New Project')
    );
    await act(async () => {
      newProjBtn!.click();
    });

    const nameInput = container.querySelector('#proj-name') as HTMLInputElement;
    expect(nameInput).not.toBeNull();
    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
      setter?.call(nameInput, 'Gamma Mobile');
      nameInput.dispatchEvent(new Event('input', { bubbles: true }));
    });

    const form = nameInput.closest('form')!;
    await act(async () => {
      form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    });
    expect(onSaveProject).toHaveBeenCalledTimes(1);
    expect(onSaveProject.mock.calls[0][0]).toMatchObject({
      name: 'Gamma Mobile',
      status: 'active',
    });

    // Link Notes & Tasks modal
    const linkBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Link items')
    );
    await act(async () => {
      linkBtn!.click();
    });

    const checkboxes = container.querySelectorAll('input[type="checkbox"]');
    expect(checkboxes.length).toBeGreaterThan(1);
    await act(async () => {
      (checkboxes[0] as HTMLInputElement).click();
    });

    const saveLinksBtn = Array.from(container.querySelectorAll('button')).find(
      (b) => b.textContent?.trim() === 'Save Links'
    );
    await act(async () => {
      saveLinksBtn!.closest('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    });
    expect(onUpdateProjectLinks).toHaveBeenCalledWith('p1', [ws.notes[0].id], []);

    // Delete Project confirmation
    const deleteIconBtn = container.querySelector('button[title="Delete project"]') as HTMLButtonElement;
    await act(async () => {
      deleteIconBtn.click();
    });

    const confirmDeleteBtn = Array.from(container.querySelectorAll('button')).find(
      (b) => b.textContent?.trim() === 'Delete'
    );
    await act(async () => {
      confirmDeleteBtn!.click();
    });
    expect(onDeleteProject).toHaveBeenCalledWith('p1');

    await act(async () => {
      root.unmount();
    });
    container.remove();
  });
});
