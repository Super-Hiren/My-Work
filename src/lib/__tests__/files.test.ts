import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  calculateTotalFilesSize,
  filterAndSortFiles,
  formatFileSize,
  getFileCategory,
  isPreviewableFile,
  type FileBlobStore,
} from '../files';
import {
  WORKSPACE_STORAGE_KEY,
  createStarterWorkspaceData,
  loadWorkspaceData,
  saveWorkspaceData,
} from '../storage';
import { FilesView } from '../../components/FilesView';
import type { FileMetadata } from '../../types/workspace';

function makeFileMeta(overrides: Partial<FileMetadata> = {}): FileMetadata {
  return {
    id: 'file_1',
    name: 'notes.txt',
    mimeType: 'text/plain',
    size: 1024,
    folderId: null,
    tags: [],
    createdAt: '2026-12-11T10:00:00.000Z',
    updatedAt: '2026-12-11T10:00:00.000Z',
    ...overrides,
  };
}

function createInMemoryBlobStore(initial: Record<string, Blob> = {}): {
  store: FileBlobStore;
  blobs: Map<string, Blob>;
} {
  const blobs = new Map<string, Blob>(Object.entries(initial));
  const store: FileBlobStore = {
    isAvailable: () => true,
    putBlob: async (id, blob) => {
      blobs.set(id, blob);
      return true;
    },
    getBlob: async (id) => blobs.get(id) ?? null,
    deleteBlob: async (id) => {
      blobs.delete(id);
      return true;
    },
    getEstimate: async () => ({
      supported: true,
      usageBytes: Array.from(blobs.values()).reduce((s, b) => s + b.size, 0),
      quotaBytes: 50 * 1024 * 1024,
    }),
  };
  return { store, blobs };
}

describe('Files Utilities & Metadata Persistence', () => {
  it('classifies file types, previewability, and formats file sizes', () => {
    expect(getFileCategory('image/png', 'photo.png')).toBe('image');
    expect(getFileCategory('application/pdf', 'doc.pdf')).toBe('pdf');
    expect(getFileCategory('text/markdown', 'readme.md')).toBe('text');
    expect(getFileCategory('application/octet-stream', 'notes.json')).toBe('text');
    expect(getFileCategory('application/zip', 'archive.zip')).toBe('other');

    expect(isPreviewableFile('image/jpeg', 'a.jpg')).toBe(true);
    expect(isPreviewableFile('application/pdf', 'a.pdf')).toBe(true);
    expect(isPreviewableFile('text/plain', 'a.txt')).toBe(true);
    expect(isPreviewableFile('application/zip', 'a.zip')).toBe(false);

    expect(formatFileSize(0)).toBe('0 B');
    expect(formatFileSize(512)).toBe('512 B');
    expect(formatFileSize(1536)).toBe('1.5 KB');
    expect(formatFileSize(2 * 1024 * 1024)).toBe('2 MB');
  });

  it('filters by folder, type, search and sorts by newest, name, or size', () => {
    const files: FileMetadata[] = [
      makeFileMeta({ id: 'f1', name: 'zebra.txt', mimeType: 'text/plain', size: 100, folderId: 'folder_work', updatedAt: '2026-12-10T00:00:00.000Z' }),
      makeFileMeta({ id: 'f2', name: 'alpha.png', mimeType: 'image/png', size: 5000, folderId: 'folder_work', updatedAt: '2026-12-11T00:00:00.000Z' }),
      makeFileMeta({ id: 'f3', name: 'manual.pdf', mimeType: 'application/pdf', size: 2500, folderId: null, updatedAt: '2026-12-09T00:00:00.000Z' }),
    ];

    expect(calculateTotalFilesSize(files)).toBe(7600);

    expect(
      filterAndSortFiles(files, {
        folderId: 'folder_work',
        typeFilter: 'all',
        search: '',
        sortBy: 'name',
      }).map((f) => f.id)
    ).toEqual(['f2', 'f1']);

    expect(
      filterAndSortFiles(files, {
        folderId: 'unfiled',
        typeFilter: 'pdf',
        search: 'manual',
        sortBy: 'newest',
      }).map((f) => f.id)
    ).toEqual(['f3']);

    expect(
      filterAndSortFiles(files, {
        folderId: 'all',
        typeFilter: 'all',
        search: '',
        sortBy: 'size',
      }).map((f) => f.id)
    ).toEqual(['f2', 'f3', 'f1']);
  });

  it('stores only file metadata in localStorage (never binary data)', () => {
    localStorage.clear();
    const ws = createStarterWorkspaceData();
    const meta = makeFileMeta({ id: 'file_meta_1', name: 'secret-doc.txt', size: 4096 });
    ws.files.push(meta);

    expect(saveWorkspaceData(ws)).toBe(true);
    const raw = localStorage.getItem(WORKSPACE_STORAGE_KEY)!;
    expect(raw).toContain('secret-doc.txt');
    expect(raw).not.toContain('BINARY_FILE_PAYLOAD');

    const reloaded = loadWorkspaceData();
    expect(reloaded.files).toHaveLength(1);
    expect(reloaded.files[0].id).toBe('file_meta_1');
  });
});

describe('FilesView UI & Error Handling', () => {
  const originalCreateObjectURL = URL.createObjectURL;
  const originalRevokeObjectURL = URL.revokeObjectURL;

  beforeEach(() => {
    (globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    URL.createObjectURL = vi.fn(() => 'blob:mock-preview-url');
    URL.revokeObjectURL = vi.fn();
  });

  afterEach(() => {
    URL.createObjectURL = originalCreateObjectURL;
    URL.revokeObjectURL = originalRevokeObjectURL;
  });

  it('uploads via drag-and-drop, previews text/image/pdf, renames, moves, and deletes', async () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    const ws = createStarterWorkspaceData();
    const textBlob = new Blob(['Hello Local File'], { type: 'text/plain' });
    const imgBlob = new Blob(['fake-png-bytes'], { type: 'image/png' });
    const { store, blobs } = createInMemoryBlobStore({
      f_txt: textBlob,
      f_img: imgBlob,
    });

    const files: FileMetadata[] = [
      makeFileMeta({ id: 'f_txt', name: 'notes.txt', mimeType: 'text/plain', size: textBlob.size }),
      makeFileMeta({ id: 'f_img', name: 'diagram.png', mimeType: 'image/png', size: imgBlob.size }),
      makeFileMeta({ id: 'f_missing', name: 'lost.pdf', mimeType: 'application/pdf', size: 1200 }),
    ];

    const onAddFiles = vi.fn();
    const onRenameFile = vi.fn();
    const onMoveFile = vi.fn();
    const onDeleteFile = vi.fn();
    const onNotify = vi.fn();

    await act(async () => {
      root.render(
        React.createElement(FilesView, {
          files,
          folders: ws.folders,
          blobStore: store,
          onAddFiles,
          onRenameFile,
          onMoveFile,
          onDeleteFile,
          onNotify,
        })
      );
    });

    // Storage usage displayed
    expect(container.textContent).toContain('3 Files');

    // Drag and drop upload
    const dropzone = container.querySelector('[data-testid="files-dropzone"]')!;
    const droppedFile = new File(['abc'], 'dropped.txt', { type: 'text/plain' });
    await act(async () => {
      const dropEvent = new Event('drop', { bubbles: true, cancelable: true });
      Object.defineProperty(dropEvent, 'dataTransfer', {
        value: { files: [droppedFile] },
      });
      dropzone.dispatchEvent(dropEvent);
    });

    expect(onAddFiles).toHaveBeenCalledTimes(1);
    const uploadedId = onAddFiles.mock.calls[0][0][0].id;
    expect(blobs.has(uploadedId)).toBe(true);

    // Preview text file
    const previewBtns = Array.from(container.querySelectorAll('button[title="Preview file"]'));
    expect(previewBtns).toHaveLength(3);
    await act(async () => {
      (previewBtns[0] as HTMLButtonElement).click();
    });
    expect(container.textContent).toContain('Hello Local File');

    // Close preview
    const closeBtn = Array.from(container.querySelectorAll('button')).find(
      (b) => b.textContent?.trim() === 'Close'
    );
    await act(async () => {
      closeBtn!.click();
    });

    // Preview missing blob safely shows error message without crashing
    await act(async () => {
      (previewBtns[2] as HTMLButtonElement).click();
    });
    expect(container.textContent).toContain('File content could not be found in IndexedDB storage.');
    const closeMissingBtn = Array.from(container.querySelectorAll('button')).find(
      (b) => b.textContent?.trim() === 'Close'
    );
    await act(async () => {
      closeMissingBtn!.click();
    });

    // Download missing blob triggers error toast safely
    const downloadBtns = container.querySelectorAll('button[title="Download file"]');
    await act(async () => {
      (downloadBtns[2] as HTMLButtonElement).click();
    });
    expect(onNotify).toHaveBeenCalledWith(
      'error',
      'Missing File Data',
      '"lost.pdf" could not be found in IndexedDB storage.'
    );

    // Rename file
    const renameBtn = container.querySelector('button[title="Rename file"]') as HTMLButtonElement;
    await act(async () => {
      renameBtn.click();
    });
    const renameInput = container.querySelector('#rename-file-input') as HTMLInputElement;
    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
      setter?.call(renameInput, 'renamed.txt');
      renameInput.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await act(async () => {
      renameInput.closest('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    });
    expect(onRenameFile).toHaveBeenCalledWith('f_txt', 'renamed.txt');

    // Move file to Work folder
    const moveBtn = container.querySelector('button[title="Move file"]') as HTMLButtonElement;
    await act(async () => {
      moveBtn.click();
    });
    const moveSelect = container.querySelector('#move-file-folder') as HTMLSelectElement;
    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')?.set;
      setter?.call(moveSelect, ws.folders[0].id);
      moveSelect.dispatchEvent(new Event('change', { bubbles: true }));
    });
    await act(async () => {
      moveSelect.closest('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    });
    expect(onMoveFile).toHaveBeenCalledWith('f_txt', ws.folders[0].id);

    // Delete file removes blob from IndexedDB store and calls onDeleteFile
    const deleteBtn = container.querySelector('button[title="Delete file"]') as HTMLButtonElement;
    await act(async () => {
      deleteBtn.click();
    });
    const confirmDeleteBtn = Array.from(container.querySelectorAll('button')).find(
      (b) => b.textContent?.trim() === 'Delete'
    );
    await act(async () => {
      confirmDeleteBtn!.click();
    });
    expect(blobs.has('f_txt')).toBe(false);
    expect(onDeleteFile).toHaveBeenCalledWith('f_txt');

    await act(async () => {
      root.unmount();
    });
    container.remove();
  });

  it('handles IndexedDB putBlob storage failure safely without adding orphaned metadata', async () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    const failingStore: FileBlobStore = {
      isAvailable: () => true,
      putBlob: async () => false,
      getBlob: async () => null,
      deleteBlob: async () => false,
      getEstimate: async () => ({ supported: false, usageBytes: null, quotaBytes: null }),
    };

    const onAddFiles = vi.fn();
    const onNotify = vi.fn();

    await act(async () => {
      root.render(
        React.createElement(FilesView, {
          files: [],
          folders: [],
          blobStore: failingStore,
          onAddFiles,
          onRenameFile: vi.fn(),
          onMoveFile: vi.fn(),
          onDeleteFile: vi.fn(),
          onNotify,
        })
      );
    });

    const dropzone = container.querySelector('[data-testid="files-dropzone"]')!;
    const file = new File(['data'], 'fail.txt', { type: 'text/plain' });
    await act(async () => {
      const dropEvent = new Event('drop', { bubbles: true, cancelable: true });
      Object.defineProperty(dropEvent, 'dataTransfer', {
        value: { files: [file] },
      });
      dropzone.dispatchEvent(dropEvent);
    });

    expect(onAddFiles).not.toHaveBeenCalled();
    expect(onNotify).toHaveBeenCalledWith(
      'error',
      'Some Uploads Failed',
      '1 file(s) could not be saved to IndexedDB storage.'
    );

    await act(async () => {
      root.unmount();
    });
    container.remove();
  });
});
