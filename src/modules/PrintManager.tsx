import React from 'react';
import { Printer, Ruler, CheckCircle2, X } from 'lucide-react';
import { CanvasItem, PaperConfig, XeroxDocument } from '../types/xerox';

export interface PrintManagerProps {
  isOpen: boolean;
  paper: PaperConfig;
  pageCount: number;
  items: CanvasItem[];
  documents: XeroxDocument[];
  onToggleCalibrationRuler: (enabled: boolean) => void;
  onClose: () => void;
}

export const PrintManager: React.FC<PrintManagerProps> = ({
  isOpen,
  paper,
  pageCount,
  items,
  documents,
  onToggleCalibrationRuler,
  onClose,
}) => {
  const docMap = React.useMemo(() => {
    const map = new Map<string, XeroxDocument>();
    documents.forEach((d) => map.set(d.id, d));
    return map;
  }, [documents]);

  const effectivePages = Math.max(
    pageCount,
    items.reduce((acc, it) => Math.max(acc, it.pageIndex + 1), 1)
  );

  const handlePrint = () => {
    window.print();
  };

  return (
    <>
      {/* Hidden Physical-Millimetre Print Root rendered strictly during browser printing */}
      <div className="hidden print-only-root" aria-hidden="true">
        {Array.from({ length: effectivePages }).map((_, pageIdx) => {
          const pageItems = items
            .filter((it) => it.pageIndex === pageIdx)
            .sort((a, b) => a.zIndex - b.zIndex);

          return (
            <div
              key={pageIdx}
              className="print-sheet relative bg-white overflow-hidden"
              style={{
                width: `${paper.widthMm}mm`,
                height: `${paper.heightMm}mm`,
              }}
            >
              {pageItems.map((item) => {
                const doc = docMap.get(item.documentId);
                if (!doc) return null;
                return (
                  <img
                    key={item.id}
                    src={doc.editedImageUrl}
                    alt={item.label}
                    style={{
                      position: 'absolute',
                      left: `${item.xMm}mm`,
                      top: `${item.yMm}mm`,
                      width: `${item.widthMm}mm`,
                      height: `${item.heightMm}mm`,
                      transform: `rotate(${item.rotationDeg}deg)`,
                      transformOrigin: 'center center',
                      objectFit: 'fill',
                    }}
                  />
                );
              })}

              {pageIdx === 0 && paper.includeCalibrationRuler && (
                <div
                  style={{
                    position: 'absolute',
                    left: `${paper.marginMm}mm`,
                    bottom: '6mm',
                    display: 'flex',
                    alignItems: 'flex-end',
                    gap: '2mm',
                  }}
                >
                  <div
                    style={{
                      width: '50mm',
                      height: '4mm',
                      borderBottom: '0.3mm solid #111827',
                      display: 'flex',
                      justifyContent: 'space-between',
                    }}
                  >
                    {[0, 10, 20, 30, 40, 50].map((t) => (
                      <div
                        key={t}
                        style={{ width: '0.25mm', height: '100%', background: '#111827' }}
                      />
                    ))}
                  </div>
                  <span style={{ fontSize: '7pt', color: '#374151', fontFamily: 'sans-serif' }}>
                    50 mm calibration ruler (100% scale)
                  </span>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Print Settings & Actual-Size Instructions Dialog */}
      {isOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4 no-print"
          role="dialog"
          aria-modal="true"
          aria-label="Print Settings"
        >
          <div className="bg-white border border-slate-200 rounded-2xl max-w-md w-full p-5 space-y-4 shadow-xl">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Printer className="w-5 h-5 text-blue-700" />
                <h2 className="text-base font-semibold text-slate-900">
                  Actual-Size Print Setup
                </h2>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="min-w-[40px] min-h-[40px] rounded-lg hover:bg-slate-100 flex items-center justify-center text-slate-500"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-2 text-xs text-slate-700">
              <p className="font-semibold text-slate-900">
                Required Printer Settings for Exact Millimetre Output
              </p>
              <ul className="space-y-1.5">
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                  <span>
                    Scale: Choose <strong>Actual Size / 100%</strong> (Disable &ldquo;Fit to Page&rdquo;).
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                  <span>
                    Paper Size: Select <strong>{paper.name}</strong> ({paper.widthMm} × {paper.heightMm} mm).
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                  <span>
                    Margins: Set to <strong>None / Minimum</strong> so studio margins remain accurate.
                  </span>
                </li>
              </ul>
            </div>

            <label className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 p-3 cursor-pointer hover:bg-slate-50">
              <div className="flex items-center gap-2.5">
                <Ruler className="w-4 h-4 text-slate-600 shrink-0" />
                <div>
                  <p className="text-xs font-semibold text-slate-900">
                    Include 50 mm Calibration Ruler
                  </p>
                  <p className="text-[11px] text-slate-500">
                    Prints a 50 mm verification scale on Page 1 bottom margin
                  </p>
                </div>
              </div>
              <input
                type="checkbox"
                checked={paper.includeCalibrationRuler}
                onChange={(e) => onToggleCalibrationRuler(e.target.checked)}
                className="w-4 h-4 accent-blue-700"
              />
            </label>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[44px] px-4 rounded-lg border border-slate-300 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handlePrint}
                disabled={items.length === 0}
                className="min-h-[44px] px-5 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold flex items-center gap-2 disabled:opacity-50"
              >
                <Printer className="w-4 h-4" />
                <span>Print Now ({effectivePages} {effectivePages === 1 ? 'Page' : 'Pages'})</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
