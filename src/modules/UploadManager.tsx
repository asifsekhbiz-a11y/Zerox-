import React, { useRef, useState } from 'react';
import * as pdfjsLib from 'pdfjs-dist';
import {
  Camera,
  CheckCircle2,
  Crop,
  FileText,
  FolderOpen,
  ImagePlus,
  RefreshCw,
  RotateCw,
  Trash2,
  Upload,
  AlertCircle,
} from 'lucide-react';
import {
  DocumentCategory,
  XeroxDocument,
} from '../types/xerox';
import {
  CATEGORY_LABELS,
  fitPresetWithoutStretch,
  getDefaultPresetForCategory,
} from './DocumentSizeLibrary';
import { DocumentDetector } from './DocumentDetector';
import { ImageProcessor } from './ImageProcessor';
import { PrivacyManager } from './PrivacyManager';

// Configure pdfjs-dist worker locally via Vite asset URL
pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
  'pdfjs-dist/build/pdf.worker.min.mjs',
  import.meta.url
).toString();

export interface UploadManagerProps {
  documents: XeroxDocument[];
  defaultCategory?: DocumentCategory;
  compact?: boolean;
  onDocumentsAdded: (docs: XeroxDocument[]) => void;
  onReplaceDocument: (docId: string, updatedDoc: XeroxDocument) => void;
  onDeleteDocument: (docId: string) => void;
  onRotateDocument: (docId: string) => void;
  onOpenCrop: (docId: string) => void;
  onToggleSide: (docId: string, side: 'front' | 'back' | 'single') => void;
}

const ACCEPTED_IMAGE_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
]);

function makeDocId(): string {
  return `doc_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export async function createXeroxDocumentFromBlob(
  rawBlob: Blob,
  name: string,
  category: DocumentCategory,
  side: 'front' | 'back' | 'single' = 'single'
): Promise<XeroxDocument> {
  const normalized = await ImageProcessor.normalizeSourceImage(rawBlob);
  const originalUrl = PrivacyManager.createTrackedUrl(normalized.blob);

  // Detect document boundaries automatically without altering source pixels
  const img = await ImageProcessor.loadImageFromBlob(normalized.blob);
  const detection = DocumentDetector.detectBoundaries(img);

  // Start edited image identical to oriented source until user crops/filters,
  // or create independent tracked Blob URL so editedBlob is always valid
  const editedBlob = normalized.blob.slice(0, normalized.blob.size, normalized.blob.type);
  const editedUrl = PrivacyManager.createTrackedUrl(editedBlob);

  const preset = getDefaultPresetForCategory(category);
  const fitted = fitPresetWithoutStretch(
    preset.widthMm,
    preset.heightMm,
    normalized.widthPx,
    normalized.heightPx
  );

  const now = Date.now();
  return {
    id: makeDocId(),
    name,
    category,
    presetId: preset.id,
    side,
    originalBlob: normalized.blob,
    originalImageUrl: originalUrl,
    originalWidthPx: normalized.widthPx,
    originalHeightPx: normalized.heightPx,
    editedBlob,
    editedImageUrl: editedUrl,
    editedWidthPx: normalized.widthPx,
    editedHeightPx: normalized.heightPx,
    cropCoordinates: detection.crop,
    perspectiveCorners: detection.corners,
    usePerspective: false,
    rotation: 0,
    fineAngle: 0,
    brightness: 0,
    contrast: 0,
    filterMode: 'original',
    physicalWidthMm: fitted.widthMm,
    physicalHeightMm: fitted.heightMm,
    lockAspectRatio: true,
    xMm: 10,
    yMm: 10,
    processingStatus: 'ready',
    undoStack: [],
    redoStack: [],
    createdAt: now,
    updatedAt: now,
  };
}

export const UploadManager: React.FC<UploadManagerProps> = ({
  documents,
  defaultCategory = 'aadhaar',
  compact = false,
  onDocumentsAdded,
  onReplaceDocument,
  onDeleteDocument,
  onRotateDocument,
  onOpenCrop,
  onToggleSide,
}) => {
  const galleryInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const replaceInputRef = useRef<HTMLInputElement>(null);

  const [selectedCategory, setSelectedCategory] = useState<DocumentCategory>(defaultCategory);
  const [isDragging, setIsDragging] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [progressText, setProgressText] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [replacingDocId, setReplacingDocId] = useState<string | null>(null);

  const processFiles = async (fileList: FileList | File[], replaceTargetId?: string) => {
    const files = Array.from(fileList);
    if (files.length === 0) return;

    setErrorMessage(null);
    setIsImporting(true);
    const created: XeroxDocument[] = [];
    const errors: string[] = [];

    try {
      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        const lowerName = file.name.toLowerCase();
        setProgressText(`Processing ${i + 1} of ${files.length}: ${file.name}`);

        const isPdf =
          file.type === 'application/pdf' || lowerName.endsWith('.pdf');
        const isImage =
          ACCEPTED_IMAGE_TYPES.has(file.type) ||
          /\.(jpe?g|png|webp)$/i.test(lowerName);

        if (!isPdf && !isImage) {
          errors.push(
            `"${file.name}" is not a supported JPG, PNG, WebP, or PDF file.`
          );
          continue;
        }

        if (isPdf) {
          try {
            const buffer = await file.arrayBuffer();
            const loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(buffer) });
            const pdf = await loadingTask.promise;
            const maxPages = Math.min(pdf.numPages, 10);

            if (pdf.numPages > 10) {
              errors.push(
                `"${file.name}" has ${pdf.numPages} pages. Imported the first 10 pages to protect browser memory.`
              );
            }

            for (let pageNum = 1; pageNum <= maxPages; pageNum++) {
              setProgressText(
                `Rendering PDF "${file.name}" page ${pageNum} of ${maxPages}...`
              );
              const page = await pdf.getPage(pageNum);
              const viewport = page.getViewport({ scale: 2.5 });
              const canvas = document.createElement('canvas');
              canvas.width = Math.round(viewport.width);
              canvas.height = Math.round(viewport.height);
              const ctx = canvas.getContext('2d');
              if (!ctx) throw new Error('Unable to acquire Canvas 2D context for PDF rendering.');

              ctx.fillStyle = '#ffffff';
              ctx.fillRect(0, 0, canvas.width, canvas.height);

              await page.render({
                canvasContext: ctx,
                viewport,
                canvas,
              }).promise;

              const pngBlob = await ImageProcessor.canvasToBlob(canvas, 'image/png', 0.95);
              const baseTitle = file.name.replace(/\.pdf$/i, '');
              const docTitle =
                maxPages > 1 ? `${baseTitle} (Page ${pageNum})` : baseTitle;
              const doc = await createXeroxDocumentFromBlob(
                pngBlob,
                docTitle,
                selectedCategory,
                documents.length === 0 && created.length === 0 ? 'front' : 'single'
              );
              created.push(doc);
            }
          } catch (pdfErr) {
            const msg =
              pdfErr instanceof Error
                ? pdfErr.message
                : 'Unsupported or encrypted PDF file.';
            errors.push(`Failed to import "${file.name}": ${msg}`);
          }
          continue;
        }

        // Standard Image File
        try {
          const cleanName = file.name.replace(/\.[^/.]+$/, '');
          const sideGuess: 'front' | 'back' | 'single' =
            replaceTargetId
              ? 'single'
              : documents.length + created.length === 0
              ? 'front'
              : documents.length + created.length === 1
              ? 'back'
              : 'single';

          const doc = await createXeroxDocumentFromBlob(
            file,
            cleanName || CATEGORY_LABELS[selectedCategory],
            selectedCategory,
            sideGuess
          );

          if (replaceTargetId) {
            const existing = documents.find((d) => d.id === replaceTargetId);
            if (existing) {
              PrivacyManager.revokeUrl(existing.originalImageUrl);
              PrivacyManager.revokeUrl(existing.editedImageUrl);
              onReplaceDocument(replaceTargetId, {
                ...doc,
                id: existing.id,
                name: existing.name,
                category: existing.category,
                presetId: existing.presetId,
                side: existing.side,
                physicalWidthMm: existing.physicalWidthMm,
                physicalHeightMm: existing.physicalHeightMm,
                xMm: existing.xMm,
                yMm: existing.yMm,
              });
            }
          } else {
            created.push(doc);
          }
        } catch (imgErr) {
          const msg =
            imgErr instanceof Error ? imgErr.message : 'Unable to decode image.';
          errors.push(`"${file.name}": ${msg}`);
        }
      }

      if (created.length > 0) {
        onDocumentsAdded(created);
      }
      if (errors.length > 0) {
        setErrorMessage(errors.join(' '));
      }
    } finally {
      setIsImporting(false);
      setProgressText(null);
      setReplacingDocId(null);
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      void processFiles(e.dataTransfer.files);
    }
  };

  return (
    <div className="space-y-4">
      {/* Hidden file inputs for Gallery, Mobile Camera, and Replace */}
      <input
        ref={galleryInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,application/pdf,.jpg,.jpeg,.png,.webp,.pdf"
        multiple
        className="hidden"
        onChange={(e) => {
          if (e.target.files) void processFiles(e.target.files);
          e.target.value = '';
        }}
      />
      <input
        ref={cameraInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={(e) => {
          if (e.target.files) void processFiles(e.target.files);
          e.target.value = '';
        }}
      />
      <input
        ref={replaceInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
        className="hidden"
        onChange={(e) => {
          if (e.target.files && replacingDocId) {
            void processFiles(e.target.files, replacingDocId);
          }
          e.target.value = '';
        }}
      />

      {/* Document Type Selector + Upload Dropzone */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
        className={`rounded-xl border transition-colors bg-white ${
          isDragging
            ? 'border-blue-600 bg-blue-50/40'
            : 'border-slate-200'
        } ${compact ? 'p-4' : 'p-5 sm:p-6'}`}
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              Upload Document Photographs or PDF
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Processed locally in browser memory · JPG, PNG, WebP, or PDF
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <label
              htmlFor="upload-category-select"
              className="text-xs text-slate-600 whitespace-nowrap"
            >
              Preset type
            </label>
            <select
              id="upload-category-select"
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value as DocumentCategory)}
              className="h-10 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-600"
            >
              {Object.entries(CATEGORY_LABELS).map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => galleryInputRef.current?.click()}
            disabled={isImporting}
            className="min-h-[48px] flex items-center justify-center gap-2.5 rounded-lg bg-blue-700 hover:bg-blue-800 active:scale-[0.99] text-white px-4 py-3 text-sm font-medium transition-all disabled:opacity-60 whitespace-nowrap"
          >
            <FolderOpen className="w-4 h-4 shrink-0" />
            <span>Upload from Gallery / Files</span>
          </button>

          <button
            type="button"
            onClick={() => cameraInputRef.current?.click()}
            disabled={isImporting}
            className="min-h-[48px] flex items-center justify-center gap-2.5 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 active:scale-[0.99] text-slate-900 px-4 py-3 text-sm font-medium transition-all disabled:opacity-60 whitespace-nowrap"
          >
            <Camera className="w-4 h-4 shrink-0" />
            <span>Capture with Camera</span>
          </button>
        </div>

        {!compact && (
          <div className="mt-3 hidden sm:flex items-center justify-center gap-2 rounded-lg border border-dashed border-slate-300 bg-slate-50/70 py-3 px-4 text-xs text-slate-500">
            <Upload className="w-4 h-4 text-slate-400" />
            <span>Or drag and drop multiple ID photos, certificates, or PDF files here</span>
          </div>
        )}

        {isImporting && progressText && (
          <div className="mt-3 flex items-center gap-2.5 rounded-lg bg-blue-50 border border-blue-200 px-3 py-2.5 text-xs text-blue-900">
            <RefreshCw className="w-4 h-4 animate-spin text-blue-700 shrink-0" />
            <span className="truncate">{progressText}</span>
          </div>
        )}

        {errorMessage && (
          <div
            role="alert"
            className="mt-3 flex items-start gap-2.5 rounded-lg bg-red-50 border border-red-200 px-3 py-2.5 text-xs text-red-800"
          >
            <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
            <div className="flex-1">{errorMessage}</div>
          </div>
        )}
      </div>

      {/* Uploaded Documents List */}
      {documents.length > 0 && (
        <div className="space-y-2.5">
          <div className="flex items-center justify-between text-xs text-slate-600 px-0.5">
            <span className="font-medium text-slate-800">
              Uploaded Documents ({documents.length})
            </span>
            <span>Tap Crop &amp; Adjust to isolate card boundaries</span>
          </div>

          <div className="grid grid-cols-1 gap-2.5">
            {documents.map((doc) => {
              const dpi = ImageProcessor.calculateEffectiveDpi(
                doc.editedWidthPx,
                doc.editedHeightPx,
                doc.physicalWidthMm,
                doc.physicalHeightMm
              );

              return (
                <div
                  key={doc.id}
                  className="rounded-xl border border-slate-200 bg-white p-3 flex flex-col sm:flex-row sm:items-center gap-3"
                >
                  {/* Thumbnail always uses editedImageUrl (Single Source of Truth) */}
                  <div className="flex items-center gap-3 flex-1 min-w-0">
                    <div className="w-20 h-14 rounded-lg border border-slate-200 bg-slate-100 overflow-hidden shrink-0 flex items-center justify-center">
                      <img
                        src={doc.editedImageUrl}
                        alt={doc.name}
                        className="w-full h-full object-contain"
                      />
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <p className="text-sm font-semibold text-slate-900 truncate">
                          {doc.name}
                        </p>
                      </div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 font-mono-num">
                        <span>{CATEGORY_LABELS[doc.category]}</span>
                        <span aria-hidden="true">·</span>
                        <span>
                          {doc.physicalWidthMm.toFixed(1)} × {doc.physicalHeightMm.toFixed(1)} mm
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className={dpi.isLowRes ? 'text-amber-700 font-medium' : 'text-emerald-700'}>
                          {dpi.minDpi} DPI
                        </span>
                      </div>

                      {/* Side selector for Front & Back Xerox */}
                      <div className="mt-2 flex items-center gap-1">
                        {(['front', 'back', 'single'] as const).map((sideOption) => (
                          <button
                            key={sideOption}
                            type="button"
                            onClick={() => onToggleSide(doc.id, sideOption)}
                            className={`px-2.5 py-1 text-[11px] font-medium rounded-md border transition-colors capitalize ${
                              doc.side === sideOption
                                ? 'bg-slate-900 text-white border-slate-900'
                                : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                            }`}
                          >
                            {sideOption}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Document Actions (44px touch targets on mobile) */}
                  <div className="flex items-center justify-end gap-1.5 shrink-0 border-t sm:border-t-0 pt-2 sm:pt-0 border-slate-100">
                    <button
                      type="button"
                      onClick={() => onOpenCrop(doc.id)}
                      className="min-h-[44px] px-3 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-800 text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap"
                    >
                      <Crop className="w-3.5 h-3.5" />
                      <span>Crop &amp; Edit</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => onRotateDocument(doc.id)}
                      title="Rotate 90° clockwise"
                      aria-label={`Rotate ${doc.name} 90 degrees`}
                      className="min-h-[44px] min-w-[44px] rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-700 flex items-center justify-center transition-colors"
                    >
                      <RotateCw className="w-4 h-4" />
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setReplacingDocId(doc.id);
                        replaceInputRef.current?.click();
                      }}
                      title="Replace image"
                      aria-label={`Replace ${doc.name}`}
                      className="min-h-[44px] min-w-[44px] rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-700 flex items-center justify-center transition-colors"
                    >
                      <ImagePlus className="w-4 h-4" />
                    </button>

                    <button
                      type="button"
                      onClick={() => onDeleteDocument(doc.id)}
                      title="Delete document"
                      aria-label={`Delete ${doc.name}`}
                      className="min-h-[44px] min-w-[44px] rounded-lg border border-slate-200 hover:bg-red-50 hover:border-red-200 text-slate-600 hover:text-red-700 flex items-center justify-center transition-colors"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {documents.length === 0 && !compact && (
        <div className="rounded-xl border border-slate-200 bg-white p-6 text-center">
          <div className="w-11 h-11 rounded-xl bg-slate-100 text-slate-500 mx-auto flex items-center justify-center mb-3">
            <FileText className="w-5 h-5" />
          </div>
          <p className="text-sm font-medium text-slate-900">No documents loaded yet</p>
          <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
            Upload Aadhaar, PAN, Voter ID, Driving Licence, Passport photos, or certificates to start preparing your A4 Xerox layout.
          </p>
          <div className="mt-3 inline-flex items-center gap-1.5 text-xs text-emerald-700 font-medium">
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>Zero server upload · Local memory only</span>
          </div>
        </div>
      )}
    </div>
  );
};
