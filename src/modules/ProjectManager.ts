import {
  CanvasItem,
  CropCoordinates,
  FilterMode,
  PaperConfig,
  PerspectiveCorners,
  SavedProjectMeta,
  XeroxDocument,
} from '../types/xerox';
import { PrivacyManager } from './PrivacyManager';

const DB_NAME = 'smart_xerox_studio_db';
const DB_VERSION = 1;
const STORE_NAME = 'projects';

interface SerializedDocument {
  id: string;
  name: string;
  category: XeroxDocument['category'];
  presetId: string;
  side: XeroxDocument['side'];
  originalBlob: Blob;
  originalWidthPx: number;
  originalHeightPx: number;
  editedBlob: Blob;
  editedWidthPx: number;
  editedHeightPx: number;
  cropCoordinates: CropCoordinates;
  perspectiveCorners: PerspectiveCorners | null;
  usePerspective: boolean;
  rotation: number;
  fineAngle: number;
  brightness: number;
  contrast: number;
  filterMode: FilterMode;
  physicalWidthMm: number;
  physicalHeightMm: number;
  lockAspectRatio: boolean;
  xMm: number;
  yMm: number;
  createdAt: number;
  updatedAt: number;
}

export interface StoredProjectRecord {
  id: string;
  name: string;
  updatedAt: number;
  documentCount: number;
  pageCount: number;
  paperConfig: PaperConfig;
  canvasItems: CanvasItem[];
  documents: SerializedDocument[];
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB is unavailable in this browser environment.'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () =>
      reject(req.error ?? new Error('Failed to open local IndexedDB storage.'));
  });
}

export const ProjectManager = {
  async listProjects(): Promise<SavedProjectMeta[]> {
    const db = await openDb();
    try {
      return await new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const store = tx.objectStore(STORE_NAME);
        const req = store.getAll();
        req.onsuccess = () => {
          const rows = (req.result as StoredProjectRecord[]) ?? [];
          resolve(
            rows
              .map((r) => ({
                id: r.id,
                name: r.name,
                updatedAt: r.updatedAt,
                documentCount: r.documentCount,
                pageCount: r.pageCount,
              }))
              .sort((a, b) => b.updatedAt - a.updatedAt)
          );
        };
        req.onerror = () => reject(req.error ?? new Error('Failed to read saved projects.'));
      });
    } finally {
      db.close();
    }
  },

  async saveProject(
    id: string,
    name: string,
    documents: XeroxDocument[],
    canvasItems: CanvasItem[],
    paperConfig: PaperConfig,
    pageCount: number
  ): Promise<SavedProjectMeta> {
    const db = await openDb();
    const now = Date.now();
    const serializedDocs: SerializedDocument[] = documents.map((d) => ({
      id: d.id,
      name: d.name,
      category: d.category,
      presetId: d.presetId,
      side: d.side,
      originalBlob: d.originalBlob,
      originalWidthPx: d.originalWidthPx,
      originalHeightPx: d.originalHeightPx,
      editedBlob: d.editedBlob,
      editedWidthPx: d.editedWidthPx,
      editedHeightPx: d.editedHeightPx,
      cropCoordinates: d.cropCoordinates,
      perspectiveCorners: d.perspectiveCorners,
      usePerspective: d.usePerspective,
      rotation: d.rotation,
      fineAngle: d.fineAngle,
      brightness: d.brightness,
      contrast: d.contrast,
      filterMode: d.filterMode,
      physicalWidthMm: d.physicalWidthMm,
      physicalHeightMm: d.physicalHeightMm,
      lockAspectRatio: d.lockAspectRatio,
      xMm: d.xMm,
      yMm: d.yMm,
      createdAt: d.createdAt,
      updatedAt: d.updatedAt,
    }));

    const record: StoredProjectRecord = {
      id,
      name: name.trim() || 'Untitled Xerox Project',
      updatedAt: now,
      documentCount: serializedDocs.length,
      pageCount,
      paperConfig,
      canvasItems,
      documents: serializedDocs,
    };

    try {
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        const store = tx.objectStore(STORE_NAME);
        const req = store.put(record);
        req.onsuccess = () => resolve();
        req.onerror = () => reject(req.error ?? new Error('Failed to save project locally.'));
      });
      return {
        id: record.id,
        name: record.name,
        updatedAt: record.updatedAt,
        documentCount: record.documentCount,
        pageCount: record.pageCount,
      };
    } finally {
      db.close();
    }
  },

  async loadProject(id: string): Promise<{
    name: string;
    documents: XeroxDocument[];
    canvasItems: CanvasItem[];
    paperConfig: PaperConfig;
    pageCount: number;
  }> {
    const db = await openDb();
    try {
      const record = await new Promise<StoredProjectRecord | undefined>((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const store = tx.objectStore(STORE_NAME);
        const req = store.get(id);
        req.onsuccess = () => resolve(req.result as StoredProjectRecord | undefined);
        req.onerror = () => reject(req.error ?? new Error('Failed to load project.'));
      });

      if (!record) {
        throw new Error('Saved project was not found in local storage.');
      }

      const documents: XeroxDocument[] = record.documents.map((sd) => ({
        ...sd,
        originalImageUrl: PrivacyManager.createTrackedUrl(sd.originalBlob),
        editedImageUrl: PrivacyManager.createTrackedUrl(sd.editedBlob),
        processingStatus: 'ready',
        undoStack: [],
        redoStack: [],
      }));

      return {
        name: record.name,
        documents,
        canvasItems: record.canvasItems,
        paperConfig: record.paperConfig,
        pageCount: record.pageCount,
      };
    } finally {
      db.close();
    }
  },

  async deleteProject(id: string): Promise<void> {
    const db = await openDb();
    try {
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        const store = tx.objectStore(STORE_NAME);
        const req = store.delete(id);
        req.onsuccess = () => resolve();
        req.onerror = () => reject(req.error ?? new Error('Failed to delete saved project.'));
      });
    } finally {
      db.close();
    }
  },

  async clearAllSavedProjects(): Promise<void> {
    const db = await openDb();
    try {
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        const store = tx.objectStore(STORE_NAME);
        const req = store.clear();
        req.onsuccess = () => resolve();
        req.onerror = () => reject(req.error ?? new Error('Failed to clear local IndexedDB storage.'));
      });
    } finally {
      db.close();
    }
  },
};
