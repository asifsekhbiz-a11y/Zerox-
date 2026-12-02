import React, { useState } from 'react';
import {
  CreditCard,
  FileDown,
  Grid2x2,
  Layers,
  Printer,
  SlidersHorizontal,
  UserSquare2,
  Columns2,
  Crop,
  ArrowRight,
} from 'lucide-react';
import {
  DocumentCategory,
  LayoutPresetId,
  PaperConfig,
  XeroxDocument,
  CanvasItem,
} from '../types/xerox';
import { UploadManager } from '../modules/UploadManager';
import { getDefaultPresetForCategory } from '../modules/DocumentSizeLibrary';

export interface XeroxShopModeProps {
  documents: XeroxDocument[];
  canvasItems: CanvasItem[];
  paper: PaperConfig;
  pageCount: number;
  onDocumentsAdded: (docs: XeroxDocument[], autoPreset?: LayoutPresetId) => void;
  onReplaceDocument: (docId: string, updatedDoc: XeroxDocument) => void;
  onDeleteDocument: (docId: string) => void;
  onRotateDocument: (docId: string) => void;
  onOpenCrop: (docId: string) => void;
  onToggleSide: (docId: string, side: 'front' | 'back' | 'single') => void;
  onApplyQuickJob: (
    category: DocumentCategory,
    preset: LayoutPresetId,
    copyCount?: number,
    spacingMm?: number
  ) => void;
  onExportPdf: () => void;
  onOpenPrint: () => void;
  onGoToEditor: () => void;
}

interface ShopJob {
  id: string;
  title: string;
  subtitle: string;
  category: DocumentCategory;
  preset: LayoutPresetId;
  copyCount?: number;
  spacingMm?: number;
  icon: React.ComponentType<{ className?: string }>;
}

const SHOP_QUICK_JOBS: ShopJob[] = [
  {
    id: 'aadhaar_fb',
    title: 'Aadhaar Front + Back',
    subtitle: '85.6 × 54.0 mm · Both sides on 1 A4',
    category: 'aadhaar',
    preset: 'front_back_horizontal',
    spacingMm: 8,
    icon: Columns2,
  },
  {
    id: 'aadhaar_2',
    title: 'Aadhaar Two Copies',
    subtitle: '2 identical cards side-by-side',
    category: 'aadhaar',
    preset: 'two_horizontal',
    spacingMm: 8,
    icon: CreditCard,
  },
  {
    id: 'aadhaar_4',
    title: 'Aadhaar Four Copies',
    subtitle: '2 × 2 grid on single A4 sheet',
    category: 'aadhaar',
    preset: 'four_grid',
    spacingMm: 8,
    icon: Grid2x2,
  },
  {
    id: 'pan_copy',
    title: 'PAN Card Copy',
    subtitle: '85.6 × 54.0 mm · Standard card layout',
    category: 'pan',
    preset: 'front_back_horizontal',
    spacingMm: 8,
    icon: CreditCard,
  },
  {
    id: 'voter_copy',
    title: 'Voter ID Copy',
    subtitle: 'Standard EPIC Front & Back',
    category: 'voter_id',
    preset: 'front_back_horizontal',
    spacingMm: 8,
    icon: CreditCard,
  },
  {
    id: 'passport_sheet',
    title: 'Passport Photo Sheet',
    subtitle: '35 × 45 mm · 8 copies auto-grid',
    category: 'passport_photo',
    preset: 'passport_sheet',
    copyCount: 8,
    spacingMm: 5,
    icon: UserSquare2,
  },
  {
    id: 'multi_docs',
    title: 'Multiple Documents',
    subtitle: 'Pack different docs on one A4',
    category: 'custom',
    preset: 'multi_documents',
    spacingMm: 8,
    icon: Layers,
  },
  {
    id: 'custom_xerox',
    title: 'Custom Xerox',
    subtitle: 'Custom copy count & spacing',
    category: 'custom',
    preset: 'custom',
    copyCount: 4,
    spacingMm: 6,
    icon: SlidersHorizontal,
  },
];

export const XeroxShopMode: React.FC<XeroxShopModeProps> = ({
  documents,
  canvasItems,
  paper,
  pageCount,
  onDocumentsAdded,
  onReplaceDocument,
  onDeleteDocument,
  onRotateDocument,
  onOpenCrop,
  onToggleSide,
  onApplyQuickJob,
  onExportPdf,
  onOpenPrint,
  onGoToEditor,
}) => {
  const [activeJobId, setActiveJobId] = useState<string>('aadhaar_fb');
  const activeJob =
    SHOP_QUICK_JOBS.find((j) => j.id === activeJobId) ?? SHOP_QUICK_JOBS[0];

  const [customCount, setCustomCount] = useState<number>(
    activeJob.copyCount ?? 2
  );
  const [customSpacing, setCustomSpacing] = useState<number>(
    activeJob.spacingMm ?? 8
  );

  const selectJob = (job: ShopJob) => {
    setActiveJobId(job.id);
    if (job.copyCount) setCustomCount(job.copyCount);
    if (job.spacingMm !== undefined) setCustomSpacing(job.spacingMm);
    if (documents.length > 0) {
      onApplyQuickJob(
        job.category,
        job.preset,
        job.copyCount ?? customCount,
        job.spacingMm ?? customSpacing
      );
    }
  };

  const docMap = new Map(documents.map((d) => [d.id, d]));

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6">
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
            Xerox Shop Fast Mode
          </h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Select a quick counter job, upload customer photos, crop cleanly, and export A4 PDF without switching screens.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onGoToEditor}
            className="min-h-[44px] px-4 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-medium flex items-center gap-1.5 whitespace-nowrap"
          >
            <span>Open Full A4 Studio</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={onOpenPrint}
            disabled={canvasItems.length === 0}
            className="min-h-[44px] px-4 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-medium flex items-center gap-1.5 disabled:opacity-40 whitespace-nowrap"
          >
            <Printer className="w-4 h-4" />
            <span>Print</span>
          </button>

          <button
            type="button"
            onClick={onExportPdf}
            disabled={canvasItems.length === 0}
            className="min-h-[44px] px-4 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold flex items-center gap-1.5 disabled:opacity-40 whitespace-nowrap"
          >
            <FileDown className="w-4 h-4" />
            <span>Download PDF</span>
          </button>
        </div>
      </div>

      {/* Step 1: Quick Job Grid */}
      <div>
        <h2 className="text-sm font-semibold text-slate-900 mb-3">
          01. Select Counter Job Preset
        </h2>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5">
          {SHOP_QUICK_JOBS.map((job) => {
            const Icon = job.icon;
            const isSelected = job.id === activeJobId;
            return (
              <button
                key={job.id}
                type="button"
                onClick={() => selectJob(job)}
                className={`text-left rounded-xl border p-3.5 transition-all min-h-[82px] flex flex-col justify-between ${
                  isSelected
                    ? 'border-blue-700 bg-blue-50/70 ring-1 ring-blue-700'
                    : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/60'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs sm:text-sm font-semibold text-slate-900">
                    {job.title}
                  </span>
                  <Icon
                    className={`w-4 h-4 shrink-0 ${
                      isSelected ? 'text-blue-700' : 'text-slate-400'
                    }`}
                  />
                </div>
                <p className="text-[11px] text-slate-500 mt-1.5">{job.subtitle}</p>
              </button>
            );
          })}
        </div>
      </div>

      {/* Step 2 & 3 Split: Upload / Crop Left + Instant A4 Sheet Preview Right */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">
              02. Upload &amp; Crop ({getDefaultPresetForCategory(activeJob.category).name})
            </h2>
            {documents.length > 0 && (
              <button
                type="button"
                onClick={() =>
                  onApplyQuickJob(
                    activeJob.category,
                    activeJob.preset,
                    customCount,
                    customSpacing
                  )
                }
                className="text-xs font-medium text-blue-700 hover:text-blue-800"
              >
                Re-apply Layout to A4
              </button>
            )}
          </div>

          <UploadManager
            documents={documents}
            defaultCategory={activeJob.category}
            compact
            onDocumentsAdded={(newDocs) =>
              onDocumentsAdded(newDocs, activeJob.preset)
            }
            onReplaceDocument={onReplaceDocument}
            onDeleteDocument={onDeleteDocument}
            onRotateDocument={onRotateDocument}
            onOpenCrop={onOpenCrop}
            onToggleSide={onToggleSide}
          />
        </div>

        {/* Right: Live A4 Arrangement Preview */}
        <div className="lg:col-span-5 rounded-xl border border-slate-200 bg-white p-4 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                03. Instant Sheet Preview
              </h2>
              <p className="text-xs text-slate-500 font-mono-num">
                {paper.name} · {pageCount} {pageCount === 1 ? 'page' : 'pages'} ·{' '}
                {canvasItems.length} placed
              </p>
            </div>
            {documents[0] && (
              <button
                type="button"
                onClick={() => onOpenCrop(documents[0].id)}
                className="min-h-[36px] px-3 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-medium text-slate-800 flex items-center gap-1.5"
              >
                <Crop className="w-3.5 h-3.5" />
                <span>Crop First</span>
              </button>
            )}
          </div>

          {/* Copy Count & Spacing Quick Controls */}
          {(activeJob.preset === 'passport_sheet' ||
            activeJob.preset === 'custom' ||
            activeJob.preset === 'front_back_horizontal' ||
            activeJob.preset === 'two_horizontal' ||
            activeJob.preset === 'four_grid') && (
            <div className="grid grid-cols-2 gap-2.5 rounded-lg bg-slate-50 border border-slate-200 p-3">
              {(activeJob.preset === 'passport_sheet' ||
                activeJob.preset === 'custom') && (
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Copy Count
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={40}
                    value={customCount}
                    onChange={(e) => {
                      const v = Math.max(1, Number(e.target.value));
                      setCustomCount(v);
                      if (documents.length > 0) {
                        onApplyQuickJob(
                          activeJob.category,
                          activeJob.preset,
                          v,
                          customSpacing
                        );
                      }
                    }}
                    className="w-full h-9 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-mono-num"
                  />
                </div>
              )}

              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  Spacing (mm)
                </label>
                <input
                  type="number"
                  min={0}
                  max={40}
                  value={customSpacing}
                  onChange={(e) => {
                    const v = Math.max(0, Number(e.target.value));
                    setCustomSpacing(v);
                    if (documents.length > 0) {
                      onApplyQuickJob(
                        activeJob.category,
                        activeJob.preset,
                        customCount,
                        v
                      );
                    }
                  }}
                  className="w-full h-9 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-mono-num"
                />
              </div>
            </div>
          )}

          {/* Scaled A4 Page 1 Visual Preview */}
          <div className="studio-canvas-bg rounded-xl p-4 flex items-center justify-center border border-slate-200">
            <div
              className="relative bg-white shadow border border-slate-300 overflow-hidden"
              style={{
                width: '100%',
                maxWidth: 300,
                aspectRatio: `${paper.widthMm} / ${paper.heightMm}`,
              }}
            >
              {canvasItems
                .filter((it) => it.pageIndex === 0)
                .map((it) => {
                  const doc = docMap.get(it.documentId);
                  if (!doc) return null;
                  return (
                    <img
                      key={it.id}
                      src={doc.editedImageUrl}
                      alt={it.label}
                      style={{
                        position: 'absolute',
                        left: `${(it.xMm / paper.widthMm) * 100}%`,
                        top: `${(it.yMm / paper.heightMm) * 100}%`,
                        width: `${(it.widthMm / paper.widthMm) * 100}%`,
                        height: `${(it.heightMm / paper.heightMm) * 100}%`,
                        transform: `rotate(${it.rotationDeg}deg)`,
                        objectFit: 'fill',
                      }}
                    />
                  );
                })}

              {canvasItems.length === 0 && (
                <div className="absolute inset-0 flex items-center justify-center p-6 text-center text-xs text-slate-400">
                  Upload photos on the left to see the exact A4 print layout here.
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
