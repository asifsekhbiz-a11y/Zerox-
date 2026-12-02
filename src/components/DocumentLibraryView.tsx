import React, { useState } from 'react';
import { Pencil, Check, PlusCircle, Ruler } from 'lucide-react';
import {
  DocumentCategory,
  DocumentSizePreset,
  XeroxDocument,
} from '../types/xerox';
import { CATEGORY_LABELS } from '../modules/DocumentSizeLibrary';
import { UploadManager } from '../modules/UploadManager';

export interface DocumentLibraryViewProps {
  presets: DocumentSizePreset[];
  documents: XeroxDocument[];
  onUpdatePreset: (preset: DocumentSizePreset) => void;
  onDocumentsAdded: (docs: XeroxDocument[]) => void;
  onReplaceDocument: (docId: string, updatedDoc: XeroxDocument) => void;
  onDeleteDocument: (docId: string) => void;
  onRotateDocument: (docId: string) => void;
  onOpenCrop: (docId: string) => void;
  onToggleSide: (docId: string, side: 'front' | 'back' | 'single') => void;
  onPlaceDocOnA4: (doc: XeroxDocument, preset: DocumentSizePreset) => void;
}

export const DocumentLibraryView: React.FC<DocumentLibraryViewProps> = ({
  presets,
  documents,
  onUpdatePreset,
  onDocumentsAdded,
  onReplaceDocument,
  onDeleteDocument,
  onRotateDocument,
  onOpenCrop,
  onToggleSide,
  onPlaceDocOnA4,
}) => {
  const [filterCat, setFilterCat] = useState<'all' | DocumentCategory>('all');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editW, setEditW] = useState<number>(85.6);
  const [editH, setEditH] = useState<number>(53.98);

  const filteredPresets =
    filterCat === 'all'
      ? presets
      : presets.filter((p) => p.category === filterCat);

  const startEdit = (preset: DocumentSizePreset) => {
    setEditingId(preset.id);
    setEditW(preset.widthMm);
    setEditH(preset.heightMm);
  };

  const saveEdit = (preset: DocumentSizePreset) => {
    const w = Math.max(5, Math.min(500, editW || preset.widthMm));
    const h = Math.max(5, Math.min(500, editH || preset.heightMm));
    onUpdatePreset({
      ...preset,
      widthMm: Number(w.toFixed(2)),
      heightMm: Number(h.toFixed(2)),
      shortLabel: `${w.toFixed(1)} × ${h.toFixed(1)} mm`,
    });
    setEditingId(null);
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-8">
      {/* Uploaded Documents & Uploader */}
      <section className="space-y-4">
        <div className="border-b border-slate-200 pb-3">
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
            Document Library &amp; Physical Size Standards
          </h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Manage uploaded documents and verify or customize physical millimetre dimensions before printing.
          </p>
        </div>

        <UploadManager
          documents={documents}
          onDocumentsAdded={onDocumentsAdded}
          onReplaceDocument={onReplaceDocument}
          onDeleteDocument={onDeleteDocument}
          onRotateDocument={onRotateDocument}
          onOpenCrop={onOpenCrop}
          onToggleSide={onToggleSide}
        />
      </section>

      {/* Millimetre Size Preset Directory */}
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Ruler className="w-4 h-4 text-blue-700" />
            <h2 className="text-base font-semibold text-slate-900">
              Standard Document Dimensions (mm)
            </h2>
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            <button
              type="button"
              onClick={() => setFilterCat('all')}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
                filterCat === 'all'
                  ? 'bg-slate-900 text-white'
                  : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
              }`}
            >
              All Types
            </button>
            {(
              [
                'aadhaar',
                'pan',
                'voter_id',
                'passport_photo',
                'passport_doc',
                'driving_licence',
                'educational_certificate',
              ] as DocumentCategory[]
            ).map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setFilterCat(cat)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
                  filterCat === cat
                    ? 'bg-slate-900 text-white'
                    : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
                }`}
              >
                {CATEGORY_LABELS[cat]}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {filteredPresets.map((preset) => {
            const isEditing = editingId === preset.id;
            return (
              <div
                key={preset.id}
                className="rounded-xl border border-slate-200 bg-white p-4 flex flex-col justify-between gap-3"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-semibold text-slate-900">
                        {preset.name}
                      </p>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {CATEGORY_LABELS[preset.category]}
                      </p>
                    </div>
                    {!isEditing && (
                      <button
                        type="button"
                        onClick={() => startEdit(preset)}
                        title="Customize mm dimensions"
                        aria-label={`Edit dimensions for ${preset.name}`}
                        className="min-w-[36px] min-h-[36px] rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-600 flex items-center justify-center"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  <p className="text-xs text-slate-600 mt-2">{preset.description}</p>
                </div>

                {isEditing ? (
                  <div className="pt-2 border-t border-slate-100 space-y-2">
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[10px] text-slate-500">
                          Width (mm)
                        </label>
                        <input
                          type="number"
                          step={0.1}
                          value={editW}
                          onChange={(e) => setEditW(Number(e.target.value))}
                          className="w-full h-9 rounded-lg border border-slate-300 px-2 text-xs font-mono-num"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] text-slate-500">
                          Height (mm)
                        </label>
                        <input
                          type="number"
                          step={0.1}
                          value={editH}
                          onChange={(e) => setEditH(Number(e.target.value))}
                          className="w-full h-9 rounded-lg border border-slate-300 px-2 text-xs font-mono-num"
                        />
                      </div>
                    </div>
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs text-slate-600"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={() => saveEdit(preset)}
                        className="px-3 py-1.5 rounded-lg bg-blue-700 text-white text-xs font-medium flex items-center gap-1"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>Save mm</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2">
                    <span className="text-xs font-mono-num font-semibold text-slate-800">
                      {preset.widthMm.toFixed(2)} × {preset.heightMm.toFixed(2)} mm
                    </span>

                    {documents.length > 0 && (
                      <button
                        type="button"
                        onClick={() => onPlaceDocOnA4(documents[0], preset)}
                        className="min-h-[36px] px-2.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-medium text-slate-800 flex items-center gap-1 whitespace-nowrap"
                      >
                        <PlusCircle className="w-3.5 h-3.5" />
                        <span>Apply to A4</span>
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
};
