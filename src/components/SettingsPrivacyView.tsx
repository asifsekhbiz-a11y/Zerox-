import React, { useState } from 'react';
import { ShieldCheck, Trash2, Sliders, AlertTriangle, CheckCircle2 } from 'lucide-react';
import { PaperConfig, PaperSizeId } from '../types/xerox';
import { PAPER_SIZES } from '../modules/DocumentSizeLibrary';
import { PrivacyManager } from '../modules/PrivacyManager';

export interface SettingsPrivacyViewProps {
  paper: PaperConfig;
  documentCount: number;
  onUpdatePaper: (next: PaperConfig) => void;
  onClearAllData: (includeSavedStorage: boolean) => Promise<void>;
}

export const SettingsPrivacyView: React.FC<SettingsPrivacyViewProps> = ({
  paper,
  documentCount,
  onUpdatePaper,
  onClearAllData,
}) => {
  const [confirmClear, setConfirmClear] = useState(false);
  const [alsoClearIndexedDb, setAlsoClearIndexedDb] = useState(true);
  const [clearedNote, setClearedNote] = useState<string | null>(null);

  const guarantees = PrivacyManager.getPrivacyGuarantees();

  const handlePaperSizeChange = (id: PaperSizeId) => {
    const def = PAPER_SIZES.find((p) => p.id === id);
    if (!def) return;
    onUpdatePaper({
      ...paper,
      id: def.id,
      name: def.name,
      widthMm: def.widthMm,
      heightMm: def.heightMm,
    });
  };

  const handleConfirmClear = async () => {
    await onClearAllData(alsoClearIndexedDb);
    setConfirmClear(false);
    setClearedNote(
      alsoClearIndexedDb
        ? 'Cleared all active documents, canvas items, object URLs, and saved IndexedDB layouts.'
        : 'Cleared all active session documents and released browser memory.'
    );
  };

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-6 space-y-6">
      <div className="border-b border-slate-200 pb-4">
        <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
          Studio Settings &amp; Privacy Controls
        </h1>
        <p className="text-sm text-slate-600 mt-0.5">
          Configure physical paper defaults, calibration rulers, and wipe temporary document memory.
        </p>
      </div>

      {/* Paper & Canvas Defaults */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
        <div className="flex items-center gap-2">
          <Sliders className="w-4 h-4 text-blue-700" />
          <h2 className="text-sm font-semibold text-slate-900">
            Paper Size &amp; Studio Guides
          </h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              Default Paper Format
            </label>
            <select
              value={paper.id}
              onChange={(e) => handlePaperSizeChange(e.target.value as PaperSizeId)}
              className="w-full h-10 rounded-lg border border-slate-300 bg-white px-3 text-xs text-slate-900"
            >
              {PAPER_SIZES.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.description})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              Printable Margin (mm)
            </label>
            <input
              type="number"
              min={0}
              max={40}
              step={1}
              value={paper.marginMm}
              onChange={(e) =>
                onUpdatePaper({
                  ...paper,
                  marginMm: Math.max(0, Math.min(40, Number(e.target.value))),
                })
              }
              className="w-full h-10 rounded-lg border border-slate-300 px-3 text-xs font-mono-num"
            />
          </div>

          {paper.id === 'custom' && (
            <>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Custom Paper Width (mm)
                </label>
                <input
                  type="number"
                  min={50}
                  max={600}
                  value={paper.widthMm}
                  onChange={(e) =>
                    onUpdatePaper({
                      ...paper,
                      widthMm: Math.max(50, Number(e.target.value)),
                    })
                  }
                  className="w-full h-10 rounded-lg border border-slate-300 px-3 text-xs font-mono-num"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Custom Paper Height (mm)
                </label>
                <input
                  type="number"
                  min={50}
                  max={600}
                  value={paper.heightMm}
                  onChange={(e) =>
                    onUpdatePaper({
                      ...paper,
                      heightMm: Math.max(50, Number(e.target.value)),
                    })
                  }
                  className="w-full h-10 rounded-lg border border-slate-300 px-3 text-xs font-mono-num"
                />
              </div>
            </>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
          {(
            [
              { key: 'showRulers', label: 'Show Millimetre Rulers' },
              { key: 'showGrid', label: 'Show 10 mm Alignment Grid' },
              { key: 'showMargins', label: 'Show Printable Margin Box' },
              { key: 'snapToGrid', label: 'Snap Movement to Grid' },
              {
                key: 'includeCalibrationRuler',
                label: 'Print 50 mm Calibration Ruler on Page 1',
              },
            ] as const
          ).map((toggle) => (
            <label
              key={toggle.key}
              className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 px-3 py-2.5 cursor-pointer hover:bg-slate-50"
            >
              <span className="text-xs font-medium text-slate-800">
                {toggle.label}
              </span>
              <input
                type="checkbox"
                checked={paper[toggle.key]}
                onChange={(e) =>
                  onUpdatePaper({ ...paper, [toggle.key]: e.target.checked })
                }
                className="w-4 h-4 accent-blue-700"
              />
            </label>
          ))}
        </div>
      </section>

      {/* Privacy-First Architecture Guarantees */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-5 h-5 text-emerald-700" />
          <h2 className="text-sm font-semibold text-slate-900">
            Privacy &amp; Security Architecture
          </h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {guarantees.map((g) => (
            <div
              key={g.title}
              className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5"
            >
              <p className="text-xs font-semibold text-slate-900">{g.title}</p>
              <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                {g.detail}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Clear All Data */}
      <section className="rounded-xl border border-red-200 bg-white p-5 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              Clear All Temporary &amp; Sensitive Data
            </h2>
            <p className="text-xs text-slate-600 mt-0.5">
              Immediately wipes {documentCount} active documents from browser memory, revokes all image Blob URLs, and optionally deletes locally saved projects.
            </p>
          </div>

          {!confirmClear && (
            <button
              type="button"
              onClick={() => setConfirmClear(true)}
              className="min-h-[44px] px-4 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold flex items-center justify-center gap-2 shrink-0 whitespace-nowrap"
            >
              <Trash2 className="w-4 h-4" />
              <span>Clear All Data</span>
            </button>
          )}
        </div>

        {confirmClear && (
          <div className="rounded-lg bg-red-50 border border-red-200 p-3.5 space-y-3">
            <div className="flex items-start gap-2 text-xs text-red-900">
              <AlertTriangle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
              <span>
                This will remove all uploaded Aadhaar, PAN, Voter ID, photo, and layout data from the active session.
              </span>
            </div>

            <label className="flex items-center gap-2 text-xs text-slate-800 cursor-pointer">
              <input
                type="checkbox"
                checked={alsoClearIndexedDb}
                onChange={(e) => setAlsoClearIndexedDb(e.target.checked)}
                className="accent-red-600"
              />
              <span>Also delete all locally saved IndexedDB projects on this device</span>
            </label>

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmClear(false)}
                className="min-h-[38px] px-3 rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-700"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmClear()}
                className="min-h-[38px] px-4 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold"
              >
                Confirm Wipe Data
              </button>
            </div>
          </div>
        )}

        {clearedNote && (
          <div className="rounded-lg bg-emerald-50 border border-emerald-200 px-3 py-2 text-xs text-emerald-800 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{clearedNote}</span>
          </div>
        )}
      </section>
    </div>
  );
};
