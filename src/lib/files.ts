import type { FileMetadata } from '../types/workspace';
import {
  deleteFileBlob,
  getFileBlob,
  getStorageEstimate,
  isIndexedDbAvailable,
  putFileBlob,
  type StorageEstimateInfo,
} from './filesDb';

export type FileTypeCategory = 'all' | 'image' | 'pdf' | 'text' | 'other';
export type FileSortOption = 'newest' | 'name' | 'size';

export interface FileBlobStore {
  isAvailable: () => boolean;
  putBlob: (id: string, blob: Blob) => Promise<boolean>;
  getBlob: (id: string) => Promise<Blob | null>;
  deleteBlob: (id: string) => Promise<boolean>;
  getEstimate: () => Promise<StorageEstimateInfo>;
}

export const defaultFileBlobStore: FileBlobStore = {
  isAvailable: () => isIndexedDbAvailable(),
  putBlob: (id, blob) => putFileBlob(id, blob),
  getBlob: (id) => getFileBlob(id),
  deleteBlob: (id) => deleteFileBlob(id),
  getEstimate: () => getStorageEstimate(),
};

const TEXT_EXTENSIONS = new Set([
  'txt',
  'md',
  'markdown',
  'json',
  'csv',
  'log',
  'ts',
  'tsx',
  'js',
  'jsx',
  'html',
  'css',
  'xml',
  'yml',
  'yaml',
  'ini',
  'env',
]);

const IMAGE_EXTENSIONS = new Set(['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'bmp', 'ico']);

function getExtension(fileName: string): string {
  const parts = fileName.toLowerCase().split('.');
  return parts.length > 1 ? parts[parts.length - 1] : '';
}

export function getFileCategory(
  mimeType: string,
  fileName: string
): Exclude<FileTypeCategory, 'all'> {
  const mime = (mimeType || '').toLowerCase();
  const ext = getExtension(fileName);

  if (mime.startsWith('image/') || IMAGE_EXTENSIONS.has(ext)) {
    return 'image';
  }
  if (mime === 'application/pdf' || ext === 'pdf') {
    return 'pdf';
  }
  if (
    mime.startsWith('text/') ||
    mime === 'application/json' ||
    mime === 'application/xml' ||
    mime === 'application/javascript' ||
    TEXT_EXTENSIONS.has(ext)
  ) {
    return 'text';
  }
  return 'other';
}

export function isPreviewableFile(mimeType: string, fileName: string): boolean {
  return getFileCategory(mimeType, fileName) !== 'other';
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  let idx = 0;
  let value = bytes;
  while (value >= 1024 && idx < units.length - 1) {
    value /= 1024;
    idx += 1;
  }
  const formatted = idx === 0 ? String(Math.round(value)) : value.toFixed(1).replace(/\.0$/, '');
  return `${formatted} ${units[idx]}`;
}

export function calculateTotalFilesSize(files: FileMetadata[]): number {
  return files.reduce((sum, f) => sum + (Number.isFinite(f.size) ? Math.max(0, f.size) : 0), 0);
}

export function filterAndSortFiles(
  files: FileMetadata[],
  options: {
    folderId: string | 'all' | 'unfiled';
    typeFilter: FileTypeCategory;
    search: string;
    sortBy: FileSortOption;
  }
): FileMetadata[] {
  const q = options.search.trim().toLowerCase();

  return files
    .filter((f) => {
      if (options.folderId === 'unfiled' && f.folderId) return false;
      if (
        options.folderId !== 'all' &&
        options.folderId !== 'unfiled' &&
        f.folderId !== options.folderId
      ) {
        return false;
      }
      if (options.typeFilter !== 'all') {
        if (getFileCategory(f.mimeType, f.name) !== options.typeFilter) return false;
      }
      if (!q) return true;
      return (
        f.name.toLowerCase().includes(q) ||
        f.tags.some((t) => t.toLowerCase().includes(q)) ||
        f.mimeType.toLowerCase().includes(q)
      );
    })
    .sort((a, b) => {
      if (options.sortBy === 'name') return a.name.localeCompare(b.name);
      if (options.sortBy === 'size') return b.size - a.size;
      return b.updatedAt.localeCompare(a.updatedAt);
    });
}

export function triggerBlobDownload(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
