import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Download,
  Edit3,
  Eye,
  File as FileIcon,
  FileImage,
  FileText,
  FolderCheck,
  FolderInput,
  FolderPlus,
  HardDrive,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import type { FileMetadata, Folder } from '../types/workspace';
import { createId } from '../lib/storage';
import type { StorageEstimateInfo } from '../lib/filesDb';
import {
  clearSavedDirectoryHandle,
  deleteFileFromLocalDirectory,
  isDirectoryPickerSupported,
  loadSavedDirectoryHandle,
  pickLocalDirectory,
  queryDirectoryPermission,
  readBlobFromLocalDirectory,
  requestDirectoryPermission,
  writeBlobToLocalDirectory,
  type DirectoryPermissionState,
  type ExtendedDirectoryHandle,
} from '../lib/localFolderDb';
import {
  NATIVE_FILES_SUBDIR,
  deleteBlobFromNativeFolder,
  isNativeAndroid,
  readBlobFromNativeFolder,
  writeBlobToNativeFolder,
} from '../lib/nativePlatform';
import {
  calculateTotalFilesSize,
  defaultFileBlobStore,
  filterAndSortFiles,
  formatFileSize,
  getFileCategory,
  isPreviewableFile,
  triggerBlobDownload,
  type FileBlobStore,
  type FileSortOption,
  type FileTypeCategory,
} from '../lib/files';
import { Modal } from './Modal';

interface FilesViewProps {
  files: FileMetadata[];
  folders: Folder[];
  blobStore?: FileBlobStore;
  onAddFiles: (newFiles: FileMetadata[]) => void;
  onRenameFile: (fileId: string, newName: string) => void;
  onMoveFile: (fileId: string, folderId: string | null) => void;
  onDeleteFile: (fileId: string) => void;
  onNotify: (type: 'success' | 'error' | 'info', title: string, description?: string) => void;
}

interface PreviewState {
  file: FileMetadata;
  category: Exclude<FileTypeCategory, 'all'>;
  objectUrl: string | null;
  textContent: string | null;
  error: string | null;
  loading: boolean;
}

const MAX_TEXT_PREVIEW_BYTES = 512 * 1024;

export const FilesView: React.FC<FilesViewProps> = ({
  files,
  folders,
  blobStore = defaultFileBlobStore,
  onAddFiles,
  onRenameFile,
  onMoveFile,
  onDeleteFile,
  onNotify,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [selectedFolderId, setSelectedFolderId] = useState<string | 'all' | 'unfiled'>('all');
  const [typeFilter, setTypeFilter] = useState<FileTypeCategory>('all');
  const [sortBy, setSortBy] = useState<FileSortOption>('newest');
  const [searchQuery, setSearchQuery] = useState('');
  const [dragActive, setDragActive] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [storageEstimate, setStorageEstimate] = useState<StorageEstimateInfo>({
    supported: false,
    usageBytes: null,
    quotaBytes: null,
  });

  // Preview Modal state
  const [preview, setPreview] = useState<PreviewState | null>(null);

  // Rename Modal state
  const [renamingFile, setRenamingFile] = useState<FileMetadata | null>(null);
  const [renameInput, setRenameInput] = useState('');

  // Move Modal state
  const [movingFile, setMovingFile] = useState<FileMetadata | null>(null);
  const [moveTargetFolderId, setMoveTargetFolderId] = useState<string>('unfiled');

  // Delete Confirmation Modal state
  const [confirmDeleteFile, setConfirmDeleteFile] = useState<FileMetadata | null>(null);

  // Local PC Folder state (File System Access API — Chrome / Edge; zero cloud sync)
  const dirPickerSupported = isDirectoryPickerSupported();
  const [dirHandle, setDirHandle] = useState<ExtendedDirectoryHandle | null>(null);
  const [dirPermission, setDirPermission] = useState<DirectoryPermissionState>('prompt');

  const idbAvailable = blobStore.isAvailable();

  useEffect(() => {
    let active = true;
    loadSavedDirectoryHandle().then(async (saved) => {
      if (!active || !saved) return;
      const perm = await queryDirectoryPermission(saved);
      if (!active) return;
      setDirHandle(saved);
      setDirPermission(perm);
    });
    return () => {
      active = false;
    };
  }, []);

  const handleChoosePcFolder = async () => {
    try {
      const picked = await pickLocalDirectory();
      if (!picked) return;
      setDirHandle(picked);
      setDirPermission('granted');
      onNotify(
        'success',
        'PC Folder Connected',
        `New uploads will save directly into "${picked.name}" on your device.`
      );
    } catch (err) {
      // User cancelled picker — ignore AbortError silently
      if (err instanceof DOMException && err.name === 'AbortError') return;
      onNotify(
        'error',
        'Could Not Open Folder',
        err instanceof Error ? err.message : 'Folder access was denied.'
      );
    }
  };

  const handleReconnectFolder = async () => {
    if (!dirHandle) return;
    const perm = await requestDirectoryPermission(dirHandle);
    setDirPermission(perm);
    if (perm === 'granted') {
      onNotify('success', 'Folder Reconnected', `Connected to "${dirHandle.name}".`);
    } else {
      onNotify('error', 'Permission Denied', 'Allow read/write access to use your PC folder.');
    }
  };

  const handleDisconnectFolder = async () => {
    await clearSavedDirectoryHandle();
    setDirHandle(null);
    setDirPermission('prompt');
    onNotify('info', 'Switched to Browser Storage', 'New uploads will use local IndexedDB.');
  };

  const usingNativeFolder = isNativeAndroid();
  const usingPcFolder = !usingNativeFolder && Boolean(dirHandle && dirPermission === 'granted');

  useEffect(() => {
    let active = true;
    blobStore.getEstimate().then((info) => {
      if (active) setStorageEstimate(info);
    });
    return () => {
      active = false;
    };
  }, [files.length, blobStore]);

  // Cleanup any active preview ObjectURL on unmount
  useEffect(() => {
    return () => {
      if (preview?.objectUrl) {
        URL.revokeObjectURL(preview.objectUrl);
      }
    };
  }, [preview]);

  const folderMap = useMemo(() => new Map(folders.map((f) => [f.id, f])), [folders]);

  const totalTrackedSize = useMemo(() => calculateTotalFilesSize(files), [files]);

  const filteredFiles = useMemo(
    () =>
      filterAndSortFiles(files, {
        folderId: selectedFolderId,
        typeFilter,
        search: searchQuery,
        sortBy,
      }),
    [files, selectedFolderId, typeFilter, searchQuery, sortBy]
  );

  const handleUploadFileList = async (incoming: FileList | File[]) => {
    const fileArray = Array.from(incoming);
    if (fileArray.length === 0) return;

    if (!usingNativeFolder && !usingPcFolder && !blobStore.isAvailable()) {
      onNotify(
        'error',
        'Storage Unavailable',
        'Choose a PC folder or use a browser with IndexedDB support.'
      );
      return;
    }

    setUploading(true);
    const targetFolder =
      selectedFolderId !== 'all' && selectedFolderId !== 'unfiled' ? selectedFolderId : null;

    const savedMetadata: FileMetadata[] = [];
    let failedCount = 0;

    for (const file of fileArray) {
      const id = createId('file');
      const now = new Date().toISOString();

      if (usingNativeFolder) {
        try {
          const localFileName = await writeBlobToNativeFolder(file.name || 'untitled', file);
          savedMetadata.push({
            id,
            name: file.name || 'untitled',
            mimeType: file.type || 'application/octet-stream',
            size: file.size,
            folderId: targetFolder,
            tags: [],
            storageBackend: 'native-folder',
            localFileName,
            createdAt: now,
            updatedAt: now,
          });
        } catch {
          failedCount += 1;
        }
        continue;
      }

      if (usingPcFolder && dirHandle) {
        try {
          const localFileName = await writeBlobToLocalDirectory(
            dirHandle,
            file.name || 'untitled',
            file
          );
          savedMetadata.push({
            id,
            name: file.name || 'untitled',
            mimeType: file.type || 'application/octet-stream',
            size: file.size,
            folderId: targetFolder,
            tags: [],
            storageBackend: 'local-folder',
            localFileName,
            createdAt: now,
            updatedAt: now,
          });
        } catch {
          failedCount += 1;
        }
        continue;
      }

      const ok = await blobStore.putBlob(id, file);
      if (!ok) {
        failedCount += 1;
        continue;
      }
      savedMetadata.push({
        id,
        name: file.name || 'untitled',
        mimeType: file.type || 'application/octet-stream',
        size: file.size,
        folderId: targetFolder,
        tags: [],
        storageBackend: 'indexeddb',
        createdAt: now,
        updatedAt: now,
      });
    }

    setUploading(false);

    if (savedMetadata.length > 0) {
      onAddFiles(savedMetadata);
      onNotify(
        'success',
        savedMetadata.length === 1 ? 'File Uploaded' : `${savedMetadata.length} Files Uploaded`,
        usingNativeFolder
          ? `Saved directly inside phone folder "Documents/${NATIVE_FILES_SUBDIR}" (not synced).`
          : usingPcFolder && dirHandle
            ? `Saved directly inside PC folder "${dirHandle.name}" (not synced).`
            : 'Stored locally on this device (not synced).'
      );
    }

    if (failedCount > 0) {
      onNotify(
        'error',
        'Some Uploads Failed',
        `${failedCount} file(s) could not be saved locally.`
      );
    }
  };

  const handleDrop = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    if (e.dataTransfer?.files && e.dataTransfer.files.length > 0) {
      await handleUploadFileList(e.dataTransfer.files);
    }
  };

  const closePreview = () => {
    if (preview?.objectUrl) {
      URL.revokeObjectURL(preview.objectUrl);
    }
    setPreview(null);
  };

  const readStoredBlob = async (file: FileMetadata): Promise<Blob | null> => {
    if (file.storageBackend === 'native-folder' && file.localFileName) {
      return readBlobFromNativeFolder(file.localFileName, file.mimeType);
    }
    if (file.storageBackend === 'local-folder' && file.localFileName) {
      if (!dirHandle || dirPermission !== 'granted') {
        return null;
      }
      return readBlobFromLocalDirectory(dirHandle, file.localFileName);
    }
    return blobStore.getBlob(file.id);
  };

  const handleOpenPreview = async (file: FileMetadata) => {
    const category = getFileCategory(file.mimeType, file.name);
    setPreview({
      file,
      category,
      objectUrl: null,
      textContent: null,
      error: null,
      loading: true,
    });

    const blob = await readStoredBlob(file);
    if (!blob) {
      setPreview({
        file,
        category,
        objectUrl: null,
        textContent: null,
        error:
          file.storageBackend === 'local-folder'
            ? dirHandle && dirPermission !== 'granted'
              ? `Click "Reconnect ${dirHandle.name}" above to allow access to your PC folder.`
              : 'File could not be found in your selected PC folder.'
            : 'File content could not be found in local device storage.',
        loading: false,
      });
      return;
    }

    try {
      if (category === 'text') {
        const slice =
          blob.size > MAX_TEXT_PREVIEW_BYTES ? blob.slice(0, MAX_TEXT_PREVIEW_BYTES) : blob;
        const text = await slice.text();
        const suffix =
          blob.size > MAX_TEXT_PREVIEW_BYTES
            ? '\n\n... [Preview truncated at 512 KB. Download file to view full contents.]'
            : '';
        setPreview({
          file,
          category,
          objectUrl: null,
          textContent: `${text}${suffix}`,
          error: null,
          loading: false,
        });
      } else if (category === 'image') {
        const objectUrl = URL.createObjectURL(blob);
        setPreview({
          file,
          category,
          objectUrl,
          textContent: null,
          error: null,
          loading: false,
        });
      } else if (category === 'pdf') {
        // Security check: verify PDF magic header so spoofed HTML files renamed to .pdf cannot execute
        const headerText = await blob.slice(0, 5).text();
        if (!headerText.startsWith('%PDF-')) {
          setPreview({
            file,
            category,
            objectUrl: null,
            textContent: null,
            error:
              'Blocked unsafe preview: this file does not have a valid PDF header. Download it to inspect safely.',
            loading: false,
          });
          return;
        }
        const safePdfBlob = new Blob([blob], { type: 'application/pdf' });
        const objectUrl = URL.createObjectURL(safePdfBlob);
        setPreview({
          file,
          category,
          objectUrl,
          textContent: null,
          error: null,
          loading: false,
        });
      } else {
        setPreview({
          file,
          category,
          objectUrl: null,
          textContent: null,
          error: 'Preview is supported for images, text files, and PDFs.',
          loading: false,
        });
      }
    } catch {
      setPreview({
        file,
        category,
        objectUrl: null,
        textContent: null,
        error: 'Failed to read file contents for preview.',
        loading: false,
      });
    }
  };

  const handleDownloadFile = async (file: FileMetadata) => {
    const blob = await readStoredBlob(file);
    if (!blob) {
      onNotify(
        'error',
        'Missing File Data',
        file.storageBackend === 'local-folder'
          ? `Could not access "${file.name}" — reconnect your PC folder first.`
          : `"${file.name}" could not be found in local storage.`
      );
      return;
    }
    triggerBlobDownload(blob, file.name);
  };

  const handleRenameSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!renamingFile) return;
    const clean = renameInput.trim();
    if (!clean) return;
    onRenameFile(renamingFile.id, clean);
    setRenamingFile(null);
  };

  const handleMoveSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!movingFile) return;
    onMoveFile(movingFile.id, moveTargetFolderId === 'unfiled' ? null : moveTargetFolderId);
    setMovingFile(null);
  };

  const handleConfirmDelete = async () => {
    if (!confirmDeleteFile) return;
    const target = confirmDeleteFile;
    setConfirmDeleteFile(null);
    if (target.storageBackend === 'native-folder' && target.localFileName) {
      await deleteBlobFromNativeFolder(target.localFileName);
    } else if (target.storageBackend === 'local-folder' && target.localFileName) {
      if (dirHandle && dirPermission === 'granted') {
        const deleted = await deleteFileFromLocalDirectory(dirHandle, target.localFileName);
        if (!deleted) {
          onNotify(
            'error',
            'Folder Warning',
            `Removed "${target.name}" from list, but it could not be removed from your PC folder.`
          );
        }
      }
    } else {
      const deletedBlob = await blobStore.deleteBlob(target.id);
      if (!deletedBlob) {
        onNotify(
          'error',
          'Storage Warning',
          `Removed "${target.name}" from list, but IndexedDB cleanup reported an error.`
        );
      }
    }
    onDeleteFile(target.id);
  };

  const renderFileIcon = (file: FileMetadata) => {
    const cat = getFileCategory(file.mimeType, file.name);
    if (cat === 'image') return <FileImage className="w-5 h-5 text-emerald-500" />;
    if (cat === 'pdf') return <FileText className="w-5 h-5 text-rose-500" />;
    if (cat === 'text') return <FileText className="w-5 h-5 accent-text" />;
    return <FileIcon className="w-5 h-5 text-slate-400" />;
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <h1 className="text-xl sm:text-2xl font-semibold text-slate-900 dark:text-slate-100">
              Files Manager
            </h1>
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300">
              Device Only • Not Synced
            </span>
          </div>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            Save files strictly on this device (your chosen PC folder or local storage) — never uploaded to cloud.
          </p>
        </div>

        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          disabled={uploading}
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl accent-bg text-white text-xs sm:text-sm font-medium self-start sm:self-auto disabled:opacity-50"
        >
          <Upload className="w-4 h-4" />
          <span>{uploading ? 'Uploading...' : 'Upload Files'}</span>
        </button>

        <input
          ref={fileInputRef}
          type="file"
          multiple
          onChange={(e) => {
            if (e.target.files) {
              void handleUploadFileList(e.target.files);
            }
            e.target.value = '';
          }}
          className="hidden"
          aria-label="Upload files"
        />
      </div>

      {/* IndexedDB unavailable warning */}
      {!idbAvailable && (
        <div className="rounded-2xl border border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-500/10 px-4 py-3 flex items-center gap-2.5 text-xs sm:text-sm text-rose-700 dark:text-rose-300">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>
            IndexedDB is unavailable in this environment. File uploads and previews require IndexedDB support.
          </span>
        </div>
      )}

      {/* Storage Location & Usage Strip */}
      <section className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 px-5 py-4 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div
            className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
              usingPcFolder
                ? 'bg-emerald-100 text-emerald-600 dark:bg-emerald-500/20 dark:text-emerald-400'
                : 'accent-soft-bg accent-text'
            }`}
          >
            {usingPcFolder ? <FolderCheck className="w-5 h-5" /> : <HardDrive className="w-5 h-5" />}
          </div>
          <div className="min-w-0">
            <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
              {usingNativeFolder
                ? `Phone Folder: Documents/${NATIVE_FILES_SUBDIR} • ${files.length} ${files.length === 1 ? 'File' : 'Files'} (${formatFileSize(totalTrackedSize)})`
                : usingPcFolder && dirHandle
                  ? `PC Folder: ${dirHandle.name} • ${files.length} ${files.length === 1 ? 'File' : 'Files'} (${formatFileSize(totalTrackedSize)})`
                  : `${files.length} ${files.length === 1 ? 'File' : 'Files'} • ${formatFileSize(totalTrackedSize)} used`}
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400">
              {usingNativeFolder
                ? `Saved directly to Documents/${NATIVE_FILES_SUBDIR} on your phone using local storage only.`
                : usingPcFolder
                ? 'Saved directly to your chosen folder on this PC using your full hard drive space.'
                : dirHandle && dirPermission !== 'granted'
                  ? `Saved folder "${dirHandle.name}" needs permission after restart. Click Reconnect.`
                  : storageEstimate.supported && storageEstimate.quotaBytes
                    ? `Browser storage: ${formatFileSize(storageEstimate.usageBytes ?? 0)} / ${formatFileSize(storageEstimate.quotaBytes)} (or pick a PC folder for full disk space)`
                    : 'Stored locally on this device only (never synced to Supabase cloud)'}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {dirHandle && dirPermission !== 'granted' && (
            <button
              type="button"
              onClick={() => void handleReconnectFolder()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-medium"
            >
              <FolderCheck className="w-3.5 h-3.5" />
              <span>Reconnect &ldquo;{dirHandle.name}&rdquo;</span>
            </button>
          )}
          {dirPickerSupported && (
            <button
              type="button"
              onClick={() => void handleChoosePcFolder()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200"
            >
              <FolderPlus className="w-3.5 h-3.5 accent-text" />
              <span>{dirHandle ? 'Change PC Folder' : 'Choose PC Folder'}</span>
            </button>
          )}
          {dirHandle && (
            <button
              type="button"
              onClick={() => void handleDisconnectFolder()}
              className="px-2.5 py-1.5 rounded-xl text-xs font-medium text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              Use Browser
            </button>
          )}
        </div>
      </section>

      {/* Drag & Drop Upload Zone */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragActive(true);
        }}
        onDragLeave={(e) => {
          e.preventDefault();
          setDragActive(false);
        }}
        onDrop={handleDrop}
        data-testid="files-dropzone"
        className={`rounded-2xl border-2 border-dashed p-6 text-center transition-colors ${
          dragActive
            ? 'accent-border accent-soft-bg'
            : 'border-slate-300 dark:border-slate-700 bg-white/70 dark:bg-slate-900/60 hover:border-slate-400 dark:hover:border-slate-600'
        }`}
      >
        <Upload className="w-6 h-6 mx-auto text-slate-400 mb-2" />
        <p className="text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-200">
          Drag and drop files here, or{' '}
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="accent-text font-semibold hover:underline"
          >
            browse from device
          </button>
        </p>
        <p className="text-[11px] text-slate-400 mt-1">
          Supports previewing images, text/code/markdown files, and PDFs.
        </p>
      </div>

      {/* Main Split: Folders + File List */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Folders Sidebar */}
        <aside className="lg:col-span-3">
          <div className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 space-y-1">
            <div className="px-2.5 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Folders
            </div>
            <button
              type="button"
              onClick={() => setSelectedFolderId('all')}
              className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs sm:text-sm font-medium transition-colors ${
                selectedFolderId === 'all'
                  ? 'accent-soft-bg accent-text'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/60'
              }`}
            >
              <span>🗂️ All Files</span>
              <span className="text-xs opacity-75">{files.length}</span>
            </button>
            <button
              type="button"
              onClick={() => setSelectedFolderId('unfiled')}
              className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs sm:text-sm font-medium transition-colors ${
                selectedFolderId === 'unfiled'
                  ? 'accent-soft-bg accent-text'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/60'
              }`}
            >
              <span>📄 Unfiled</span>
              <span className="text-xs opacity-75">{files.filter((f) => !f.folderId).length}</span>
            </button>

            {folders.map((folder) => {
              const count = files.filter((f) => f.folderId === folder.id).length;
              return (
                <button
                  key={folder.id}
                  type="button"
                  onClick={() => setSelectedFolderId(folder.id)}
                  className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs sm:text-sm font-medium transition-colors ${
                    selectedFolderId === folder.id
                      ? 'accent-soft-bg accent-text'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/60'
                  }`}
                >
                  <span className="truncate">
                    {folder.emoji} {folder.name}
                  </span>
                  <span className="text-xs opacity-75 shrink-0 ml-2">{count}</span>
                </button>
              );
            })}
          </div>
        </aside>

        {/* Files Content */}
        <div className="lg:col-span-9 space-y-4">
          {/* Search, Type Filters & Sort */}
          <div className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5 space-y-3">
            <div className="flex flex-col sm:flex-row gap-2.5">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search files by name or type..."
                  className="w-full pl-10 pr-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/50 text-sm text-slate-900 dark:text-slate-100 accent-ring"
                />
              </div>

              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as FileSortOption)}
                aria-label="Sort files"
                className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/50 text-xs sm:text-sm text-slate-700 dark:text-slate-200"
              >
                <option value="newest">Sort: Newest</option>
                <option value="name">Sort: Name (A–Z)</option>
                <option value="size">Sort: Largest</option>
              </select>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  { id: 'all', label: 'All Types' },
                  { id: 'image', label: 'Images' },
                  { id: 'pdf', label: 'PDFs' },
                  { id: 'text', label: 'Text' },
                  { id: 'other', label: 'Other' },
                ] as { id: FileTypeCategory; label: string }[]
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setTypeFilter(tab.id)}
                  className={`px-3 py-1 rounded-full text-xs font-medium transition-colors ${
                    typeFilter === tab.id
                      ? 'accent-bg text-white'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {/* File Items */}
          {filteredFiles.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-12 text-center">
              <FileIcon className="w-8 h-8 mx-auto text-slate-400 mb-3" />
              <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                {files.length === 0
                  ? 'No files uploaded yet.'
                  : 'No files match this folder or filter.'}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Drop files above or click Upload Files to store them locally in IndexedDB.
              </p>
            </div>
          ) : (
            <div className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-100 dark:divide-slate-800 shadow-xs">
              {filteredFiles.map((file) => {
                const folder = file.folderId ? folderMap.get(file.folderId) : null;
                const canPreview = isPreviewableFile(file.mimeType, file.name);
                return (
                  <div
                    key={file.id}
                    className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      <div className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center shrink-0">
                        {renderFileIcon(file)}
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {file.name}
                        </div>
                        <div className="flex items-center gap-2 flex-wrap text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                          <span>{formatFileSize(file.size)}</span>
                          <span>•</span>
                          <span className="uppercase text-[11px]">
                            {getFileCategory(file.mimeType, file.name)}
                          </span>
                          {(file.storageBackend === 'local-folder' ||
                            file.storageBackend === 'native-folder') && (
                            <>
                              <span>•</span>
                              <span className="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300 text-[10px] font-medium">
                                {file.storageBackend === 'native-folder'
                                  ? 'Phone Folder'
                                  : 'PC Folder'}
                              </span>
                            </>
                          )}
                          {folder && (
                            <>
                              <span>•</span>
                              <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[11px]">
                                {folder.emoji} {folder.name}
                              </span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0 self-end sm:self-center">
                      {canPreview && (
                        <button
                          type="button"
                          onClick={() => void handleOpenPreview(file)}
                          title="Preview file"
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg accent-soft-bg accent-text text-xs font-medium"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>Preview</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => void handleDownloadFile(file)}
                        title="Download file"
                        className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                      >
                        <Download className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setRenamingFile(file);
                          setRenameInput(file.name);
                        }}
                        title="Rename file"
                        className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setMovingFile(file);
                          setMoveTargetFolderId(file.folderId ?? 'unfiled');
                        }}
                        title="Move file"
                        className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                      >
                        <FolderInput className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteFile(file)}
                        title="Delete file"
                        className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/10"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* File Preview Modal */}
      <Modal
        open={preview !== null}
        onClose={closePreview}
        title={preview?.file.name ?? 'File Preview'}
        description={
          preview
            ? `${formatFileSize(preview.file.size)} • ${preview.file.mimeType}`
            : undefined
        }
        maxWidthClass="max-w-3xl"
      >
        {preview && (
          <div className="space-y-4">
            {preview.loading && (
              <div className="py-12 text-center text-sm text-slate-500 dark:text-slate-400">
                Loading file from IndexedDB...
              </div>
            )}

            {!preview.loading && preview.error && (
              <div className="rounded-xl bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/30 p-4 flex items-start gap-2.5 text-xs sm:text-sm text-rose-700 dark:text-rose-300">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{preview.error}</span>
              </div>
            )}

            {!preview.loading && !preview.error && preview.category === 'image' && preview.objectUrl && (
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3 flex justify-center">
                <img
                  src={preview.objectUrl}
                  alt={preview.file.name}
                  className="max-h-[60vh] w-auto object-contain rounded-lg"
                />
              </div>
            )}

            {!preview.loading && !preview.error && preview.category === 'text' && preview.textContent !== null && (
              <pre className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4 text-xs font-mono text-slate-800 dark:text-slate-200 overflow-auto max-h-[60vh] whitespace-pre-wrap break-words">
                {preview.textContent}
              </pre>
            )}

            {!preview.loading && !preview.error && preview.category === 'pdf' && preview.objectUrl && (
              <iframe
                src={preview.objectUrl}
                title={preview.file.name}
                referrerPolicy="no-referrer"
                className="w-full h-[65vh] rounded-xl border border-slate-200 dark:border-slate-800 bg-white"
              />
            )}

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => void handleDownloadFile(preview.file)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-200"
              >
                <Download className="w-4 h-4" />
                <span>Download</span>
              </button>
              <button
                type="button"
                onClick={closePreview}
                className="px-4 py-2 rounded-xl accent-bg text-white text-xs sm:text-sm font-medium"
              >
                Close
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* Rename File Modal */}
      <Modal
        open={renamingFile !== null}
        onClose={() => setRenamingFile(null)}
        title="Rename File"
        maxWidthClass="max-w-sm"
      >
        <form onSubmit={handleRenameSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="rename-file-input"
              className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1"
            >
              File Name
            </label>
            <input
              id="rename-file-input"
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
              onClick={() => setRenamingFile(null)}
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

      {/* Move File Modal */}
      <Modal
        open={movingFile !== null}
        onClose={() => setMovingFile(null)}
        title="Move File to Folder"
        maxWidthClass="max-w-sm"
      >
        <form onSubmit={handleMoveSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="move-file-folder"
              className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1"
            >
              Destination Folder
            </label>
            <select
              id="move-file-folder"
              value={moveTargetFolderId}
              onChange={(e) => setMoveTargetFolderId(e.target.value)}
              className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/60 text-sm accent-ring"
            >
              <option value="unfiled">📄 Unfiled</option>
              {folders.map((folder) => (
                <option key={folder.id} value={folder.id}>
                  {folder.emoji} {folder.name}
                </option>
              ))}
            </select>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setMovingFile(null)}
              className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-600 dark:text-slate-300"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-xl accent-bg text-white text-sm font-medium"
            >
              Move File
            </button>
          </div>
        </form>
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal
        open={confirmDeleteFile !== null}
        onClose={() => setConfirmDeleteFile(null)}
        title="Delete File?"
        maxWidthClass="max-w-sm"
      >
        <p className="text-sm text-slate-600 dark:text-slate-300 mb-5">
          Permanently delete{' '}
          <span className="font-semibold text-slate-900 dark:text-slate-100">
            {confirmDeleteFile?.name}
          </span>{' '}
          from IndexedDB storage?
        </p>
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={() => setConfirmDeleteFile(null)}
            className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-600 dark:text-slate-300"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => void handleConfirmDelete()}
            className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-medium"
          >
            Delete
          </button>
        </div>
      </Modal>
    </div>
  );
};
