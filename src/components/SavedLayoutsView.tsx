import React, { useEffect, useState } from 'react';
import {
  FolderOpen,
  HardDrive,
  Info,
  Save,
  Trash2,
  AlertCircle,
  CheckCircle2,
} from 'lucide-react';
import {
  CanvasItem,
  PaperConfig,
  SavedProjectMeta,
  XeroxDocument,
} from '../types/xerox';
import { ProjectManager } from '../modules/ProjectManager';

export interface SavedLayoutsViewProps {
  currentProjectId: string;
  currentProjectName: string;
  documents: XeroxDocument[];
  canvasItems: CanvasItem[];
  paperConfig: PaperConfig;
  pageCount: number;
  onRestoreProject: (data: {
    id: string;
    name: string;
    documents: XeroxDocument[];
    canvasItems: CanvasItem[];
    paperConfig: PaperConfig;
    pageCount: number;
  }) => void;
  onUpdateProjectName: (name: string) => void;
}

export const SavedLayoutsView: React.FC<SavedLayoutsViewProps> = ({
  currentProjectId,
  currentProjectName,
  documents,
  canvasItems,
  paperConfig,
  pageCount,
  onRestoreProject,
  onUpdateProjectName,
}) => {
  const [projects, setProjects] = useState<SavedProjectMeta[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const refreshList = async () => {
    setIsLoading(true);
    setErrorMessage(null);
    try {
      const list = await ProjectManager.listProjects();
      setProjects(list);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Unable to read local browser projects.'
      );
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    void refreshList();
  }, []);

  const handleSaveCurrent = async () => {
    if (documents.length === 0) {
      setErrorMessage('Upload at least one document before saving a project locally.');
      return;
    }
    setIsSaving(true);
    setStatusMessage(null);
    setErrorMessage(null);
    try {
      await ProjectManager.saveProject(
        currentProjectId,
        currentProjectName,
        documents,
        canvasItems,
        paperConfig,
        pageCount
      );
      setStatusMessage(
        `Saved "${currentProjectName}" locally in browser IndexedDB (including cropped images).`
      );
      await refreshList();
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Failed to save project locally.'
      );
    } finally {
      setIsSaving(false);
    }
  };

  const handleLoad = async (id: string) => {
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const restored = await ProjectManager.loadProject(id);
      onRestoreProject({ id, ...restored });
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Failed to load saved project.'
      );
    }
  };

  const handleDelete = async (id: string) => {
    setErrorMessage(null);
    try {
      await ProjectManager.deleteProject(id);
      setStatusMessage('Removed saved project from local browser storage.');
      await refreshList();
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Failed to delete saved project.'
      );
    }
  };

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-6 space-y-6">
      <div className="border-b border-slate-200 pb-4">
        <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
          Saved Layouts (Optional Local Storage)
        </h1>
        <p className="text-sm text-slate-600 mt-0.5">
          Documents stay in temporary session memory by default. Save here only when you want to reopen a project later on this device.
        </p>
      </div>

      {/* Disclosure Banner */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 flex items-start gap-3">
        <Info className="w-5 h-5 text-blue-700 shrink-0 mt-0.5" />
        <div className="text-xs text-slate-600 space-y-1">
          <p className="font-semibold text-slate-900">
            How Local Project Saving Works
          </p>
          <p>
            Saved projects are stored exclusively inside your browser&apos;s local IndexedDB on this device. Nothing is uploaded to any server. Browser storage may be cleared by your browser or OS if disk space is low, so keep original files or exported PDFs for long-term archival.
          </p>
        </div>
      </div>

      {/* Save Current Workspace Card */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5 space-y-3">
        <h2 className="text-sm font-semibold text-slate-900">
          Save Current Workspace Locally
        </h2>
        <div className="flex flex-col sm:flex-row gap-2.5">
          <input
            type="text"
            value={currentProjectName}
            onChange={(e) => onUpdateProjectName(e.target.value)}
            placeholder="Project name (e.g. Customer Aadhaar Sheet)"
            className="flex-1 h-11 rounded-lg border border-slate-300 px-3 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
          <button
            type="button"
            onClick={handleSaveCurrent}
            disabled={isSaving || documents.length === 0}
            className="min-h-[44px] px-5 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-sm font-medium flex items-center justify-center gap-2 disabled:opacity-50 whitespace-nowrap"
          >
            <Save className="w-4 h-4" />
            <span>{isSaving ? 'Saving...' : 'Save to This Browser'}</span>
          </button>
        </div>
        <p className="text-xs text-slate-500 font-mono-num">
          Active session: {documents.length} {documents.length === 1 ? 'document' : 'documents'} ·{' '}
          {canvasItems.length} placed items · {pageCount} {pageCount === 1 ? 'page' : 'pages'}
        </p>

        {statusMessage && (
          <div className="rounded-lg bg-emerald-50 border border-emerald-200 px-3 py-2 text-xs text-emerald-800 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{statusMessage}</span>
          </div>
        )}

        {errorMessage && (
          <div className="rounded-lg bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-800 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMessage}</span>
          </div>
        )}
      </div>

      {/* Saved Projects List */}
      <div className="space-y-3">
        <h2 className="text-sm font-semibold text-slate-900">
          Saved on This Device ({projects.length})
        </h2>

        {isLoading ? (
          <div className="rounded-xl border border-slate-200 bg-white p-6 text-center text-xs text-slate-500">
            Checking local IndexedDB storage...
          </div>
        ) : projects.length === 0 ? (
          <div className="rounded-xl border border-slate-200 bg-white p-8 text-center space-y-2">
            <HardDrive className="w-6 h-6 text-slate-400 mx-auto" />
            <p className="text-sm font-medium text-slate-800">
              No locally saved projects
            </p>
            <p className="text-xs text-slate-500">
              Save an active workspace above to reopen its cropped images and A4 arrangement later.
            </p>
          </div>
        ) : (
          <div className="space-y-2.5">
            {projects.map((p) => (
              <div
                key={p.id}
                className="rounded-xl border border-slate-200 bg-white p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div>
                  <p className="text-sm font-semibold text-slate-900">{p.name}</p>
                  <p className="text-xs text-slate-500 font-mono-num mt-0.5">
                    {p.documentCount} docs · {p.pageCount} pages · Updated{' '}
                    {new Date(p.updatedAt).toLocaleString()}
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => void handleLoad(p.id)}
                    className="min-h-[42px] px-4 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium flex items-center gap-1.5"
                  >
                    <FolderOpen className="w-3.5 h-3.5" />
                    <span>Open in Editor</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDelete(p.id)}
                    aria-label={`Delete ${p.name}`}
                    className="min-h-[42px] min-w-[42px] rounded-lg border border-slate-200 hover:bg-red-50 hover:border-red-200 text-slate-600 hover:text-red-700 flex items-center justify-center"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
