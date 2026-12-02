import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Lock,
  Plus,
  Trash2,
  ZoomIn,
  ZoomOut,
  Maximize,
} from 'lucide-react';
import { CanvasItem, PaperConfig, XeroxDocument } from '../types/xerox';
import { LayoutEngine } from './LayoutEngine';

export interface A4CanvasEditorProps {
  paper: PaperConfig;
  pageCount: number;
  activePage: number;
  items: CanvasItem[];
  documents: XeroxDocument[];
  selectedItemId: string | null;
  onSelectItem: (itemId: string | null) => void;
  onUpdateItem: (item: CanvasItem) => void;
  onPageChange: (pageIndex: number) => void;
  onAddPage: () => void;
  onDeletePage: (pageIndex: number) => void;
  onOpenCropForDoc: (docId: string) => void;
}

export const A4CanvasEditor: React.FC<A4CanvasEditorProps> = ({
  paper,
  pageCount,
  activePage,
  items,
  documents,
  selectedItemId,
  onSelectItem,
  onUpdateItem,
  onPageChange,
  onAddPage,
  onDeletePage,
  onOpenCropForDoc,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [zoom, setZoom] = useState<number>(1);
  const [snapGuide, setSnapGuide] = useState<{ xMm?: number; yMm?: number } | null>(null);

  // Base scale: 2.35 CSS px per mm at 100% zoom (~493px wide for 210mm A4), responsive to mobile
  const [viewportWidth, setViewportWidth] = useState<number>(() =>
    typeof window !== 'undefined' ? window.innerWidth : 1024
  );

  React.useEffect(() => {
    const onResize = () => setViewportWidth(window.innerWidth);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const basePxPerMm = useMemo(() => {
    const availW = viewportWidth < 768 ? Math.max(260, viewportWidth - 64) : 520;
    const fitScale = availW / Math.max(100, paper.widthMm);
    return Math.min(2.6, Math.max(1.25, fitScale));
  }, [viewportWidth, paper.widthMm]);

  const pxPerMm = basePxPerMm * zoom;
  const pageWidthPx = paper.widthMm * pxPerMm;
  const pageHeightPx = paper.heightMm * pxPerMm;

  const docMap = useMemo(() => {
    const m = new Map<string, XeroxDocument>();
    documents.forEach((d) => m.set(d.id, d));
    return m;
  }, [documents]);

  const pageItems = useMemo(
    () =>
      items
        .filter((it) => it.pageIndex === activePage)
        .sort((a, b) => a.zIndex - b.zIndex),
    [items, activePage]
  );

  const interactionRef = useRef<{
    type: 'move' | 'resize';
    item: CanvasItem;
    startClientX: number;
    startClientY: number;
  } | null>(null);

  const startItemDrag = (
    e: React.PointerEvent<HTMLElement>,
    item: CanvasItem,
    type: 'move' | 'resize'
  ) => {
    e.stopPropagation();
    onSelectItem(item.id);
    if (item.locked) return;
    e.preventDefault();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    interactionRef.current = {
      type,
      item: { ...item },
      startClientX: e.clientX,
      startClientY: e.clientY,
    };
  };

  const handleStagePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const act = interactionRef.current;
    if (!act) return;

    const dxMm = (e.clientX - act.startClientX) / pxPerMm;
    const dyMm = (e.clientY - act.startClientY) / pxPerMm;
    const orig = act.item;

    const maybeSnap = (val: number) =>
      paper.snapToGrid && paper.gridSizeMm > 0
        ? Math.round(val / paper.gridSizeMm) * paper.gridSizeMm
        : val;

    if (act.type === 'move') {
      let nx = maybeSnap(orig.xMm + dxMm);
      let ny = maybeSnap(orig.yMm + dyMm);

      // Magnetic center guide within 2mm
      const centerX = (paper.widthMm - orig.widthMm) / 2;
      const centerY = (paper.heightMm - orig.heightMm) / 2;
      const guide: { xMm?: number; yMm?: number } = {};

      if (Math.abs(nx - centerX) < 2) {
        nx = centerX;
        guide.xMm = paper.widthMm / 2;
      } else if (Math.abs(nx - paper.marginMm) < 1.5) {
        nx = paper.marginMm;
      }

      if (Math.abs(ny - centerY) < 2) {
        ny = centerY;
        guide.yMm = paper.heightMm / 2;
      } else if (Math.abs(ny - paper.marginMm) < 1.5) {
        ny = paper.marginMm;
      }

      setSnapGuide(guide.xMm || guide.yMm ? guide : null);

      onUpdateItem({
        ...orig,
        xMm: Number(nx.toFixed(2)),
        yMm: Number(ny.toFixed(2)),
      });
    } else {
      let nw = Math.max(10, maybeSnap(orig.widthMm + dxMm));
      let nh = Math.max(10, maybeSnap(orig.heightMm + dyMm));

      if (orig.lockAspectRatio) {
        const ratio = orig.widthMm / Math.max(0.1, orig.heightMm);
        nh = Number((nw / ratio).toFixed(2));
      }

      onUpdateItem({
        ...orig,
        widthMm: Number(nw.toFixed(2)),
        heightMm: Number(nh.toFixed(2)),
      });
    }
  };

  const handleStagePointerUp = () => {
    interactionRef.current = null;
    setSnapGuide(null);
  };

  // Ruler ticks every 10mm
  const xTicks = useMemo(() => {
    const arr: number[] = [];
    for (let m = 0; m <= paper.widthMm; m += 10) arr.push(m);
    return arr;
  }, [paper.widthMm]);

  const yTicks = useMemo(() => {
    const arr: number[] = [];
    for (let m = 0; m <= paper.heightMm; m += 10) arr.push(m);
    return arr;
  }, [paper.heightMm]);

  return (
    <div className="flex flex-col h-full min-h-0">
      {/* Canvas Top Bar: Page Navigation + Zoom */}
      <div className="bg-white border-b border-slate-200 px-3 py-2 flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => onPageChange(Math.max(0, activePage - 1))}
            disabled={activePage === 0}
            aria-label="Previous page"
            className="min-w-[36px] min-h-[36px] rounded-lg border border-slate-200 hover:bg-slate-50 flex items-center justify-center disabled:opacity-40"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>

          <span className="text-xs font-medium text-slate-700 font-mono-num px-1.5 whitespace-nowrap">
            Page {activePage + 1} / {pageCount}
          </span>

          <button
            type="button"
            onClick={() => onPageChange(Math.min(pageCount - 1, activePage + 1))}
            disabled={activePage >= pageCount - 1}
            aria-label="Next page"
            className="min-w-[36px] min-h-[36px] rounded-lg border border-slate-200 hover:bg-slate-50 flex items-center justify-center disabled:opacity-40"
          >
            <ChevronRight className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={onAddPage}
            className="min-h-[36px] px-2.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-medium text-slate-700 flex items-center gap-1 whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Add Page</span>
          </button>

          {pageCount > 1 && (
            <button
              type="button"
              onClick={() => onDeletePage(activePage)}
              title="Delete current page"
              aria-label="Delete current page"
              className="min-w-[36px] min-h-[36px] rounded-lg border border-slate-200 hover:bg-red-50 text-slate-500 hover:text-red-700 flex items-center justify-center"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          <span className="hidden md:inline text-xs text-slate-500 font-mono-num mr-1">
            {paper.name} ({paper.widthMm} × {paper.heightMm} mm)
          </span>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(0.5, Number((z - 0.15).toFixed(2))))}
            aria-label="Zoom out paper"
            className="min-w-[36px] min-h-[36px] rounded-lg border border-slate-200 hover:bg-slate-50 flex items-center justify-center"
          >
            <ZoomOut className="w-4 h-4 text-slate-700" />
          </button>
          <span className="text-xs font-mono-num text-slate-700 w-11 text-center">
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(2.2, Number((z + 0.15).toFixed(2))))}
            aria-label="Zoom in paper"
            className="min-w-[36px] min-h-[36px] rounded-lg border border-slate-200 hover:bg-slate-50 flex items-center justify-center"
          >
            <ZoomIn className="w-4 h-4 text-slate-700" />
          </button>
          <button
            type="button"
            onClick={() => setZoom(1)}
            title="Fit to screen"
            className="min-h-[36px] px-2.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-medium text-slate-700 flex items-center gap-1"
          >
            <Maximize className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Fit</span>
          </button>
        </div>
      </div>

      {/* Scrollable Studio Paper Stage */}
      <div
        ref={containerRef}
        onClick={() => onSelectItem(null)}
        onPointerMove={handleStagePointerMove}
        onPointerUp={handleStagePointerUp}
        onPointerCancel={handleStagePointerUp}
        className="flex-1 min-h-0 studio-canvas-bg overflow-auto p-4 sm:p-8 flex items-start justify-center"
      >
        <div
          className="relative select-none"
          style={{
            paddingTop: paper.showRulers ? 22 : 0,
            paddingLeft: paper.showRulers ? 24 : 0,
          }}
        >
          {/* Top Horizontal Millimetre Ruler */}
          {paper.showRulers && (
            <div
              className="absolute top-0 bg-white/95 border border-slate-300 text-[9px] font-mono-num text-slate-500 overflow-hidden"
              style={{
                left: 24,
                width: pageWidthPx,
                height: 20,
              }}
            >
              {xTicks.map((mm) => (
                <div
                  key={mm}
                  className="absolute top-0 bottom-0 border-l border-slate-300 pl-0.5 leading-none pt-0.5"
                  style={{ left: mm * pxPerMm }}
                >
                  {mm % 20 === 0 ? mm : ''}
                </div>
              ))}
            </div>
          )}

          {/* Left Vertical Millimetre Ruler */}
          {paper.showRulers && (
            <div
              className="absolute left-0 bg-white/95 border border-slate-300 text-[9px] font-mono-num text-slate-500 overflow-hidden"
              style={{
                top: 22,
                width: 22,
                height: pageHeightPx,
              }}
            >
              {yTicks.map((mm) => (
                <div
                  key={mm}
                  className="absolute left-0 right-0 border-t border-slate-300 pl-0.5 leading-none"
                  style={{ top: mm * pxPerMm }}
                >
                  {mm % 20 === 0 ? mm : ''}
                </div>
              ))}
            </div>
          )}

          {/* Actual Physical Paper Sheet */}
          <div
            onClick={(e) => {
              e.stopPropagation();
              onSelectItem(null);
            }}
            className="relative bg-white shadow-md border border-slate-300 overflow-hidden"
            style={{
              width: pageWidthPx,
              height: pageHeightPx,
              backgroundImage: paper.showGrid
                ? `linear-gradient(to right, rgba(148,163,184,0.18) 1px, transparent 1px), linear-gradient(to bottom, rgba(148,163,184,0.18) 1px, transparent 1px)`
                : undefined,
              backgroundSize: paper.showGrid
                ? `${paper.gridSizeMm * pxPerMm}px ${paper.gridSizeMm * pxPerMm}px`
                : undefined,
            }}
          >
            {/* Printable Margin Guides */}
            {paper.showMargins && paper.marginMm > 0 && (
              <div
                className="absolute border border-dashed border-blue-300/80 pointer-events-none"
                style={{
                  left: paper.marginMm * pxPerMm,
                  top: paper.marginMm * pxPerMm,
                  width: Math.max(0, (paper.widthMm - paper.marginMm * 2) * pxPerMm),
                  height: Math.max(0, (paper.heightMm - paper.marginMm * 2) * pxPerMm),
                }}
              />
            )}

            {/* Magnetic Center Alignment Guides */}
            {snapGuide?.xMm !== undefined && (
              <div
                className="absolute top-0 bottom-0 w-px bg-blue-500 pointer-events-none z-30"
                style={{ left: snapGuide.xMm * pxPerMm }}
              />
            )}
            {snapGuide?.yMm !== undefined && (
              <div
                className="absolute left-0 right-0 h-px bg-blue-500 pointer-events-none z-30"
                style={{ top: snapGuide.yMm * pxPerMm }}
              />
            )}

            {/* Empty Sheet Prompt */}
            {pageItems.length === 0 && (
              <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center pointer-events-none">
                <p className="text-sm font-medium text-slate-400">
                  Page {activePage + 1} is empty
                </p>
                <p className="text-xs text-slate-400 mt-1">
                  Upload a document or pick a Xerox layout preset to place copies here.
                </p>
              </div>
            )}

            {/* Document Instances on Paper */}
            {pageItems.map((item) => {
              const doc = docMap.get(item.documentId);
              if (!doc) return null;

              const isSelected = item.id === selectedItemId;
              const bounds = LayoutEngine.validateItemBounds(item, paper);

              return (
                <div
                  key={item.id}
                  onClick={(e) => {
                    e.stopPropagation();
                    onSelectItem(item.id);
                  }}
                  onDoubleClick={(e) => {
                    e.stopPropagation();
                    onOpenCropForDoc(doc.id);
                  }}
                  onPointerDown={(e) => startItemDrag(e, item, 'move')}
                  style={{
                    left: item.xMm * pxPerMm,
                    top: item.yMm * pxPerMm,
                    width: item.widthMm * pxPerMm,
                    height: item.heightMm * pxPerMm,
                    zIndex: item.zIndex,
                    transform: `rotate(${item.rotationDeg}deg)`,
                    transformOrigin: 'center center',
                  }}
                  className={`absolute touch-none group ${
                    item.locked ? 'cursor-not-allowed' : 'cursor-move'
                  } ${
                    isSelected
                      ? 'ring-2 ring-blue-600'
                      : bounds.outOfPaper
                      ? 'ring-2 ring-amber-500'
                      : 'hover:ring-1 hover:ring-blue-400'
                  }`}
                >
                  {/* SINGLE SOURCE OF TRUTH: Always render doc.editedImageUrl */}
                  <img
                    src={doc.editedImageUrl}
                    alt={item.label}
                    draggable={false}
                    className="w-full h-full object-fill block pointer-events-none select-none"
                  />

                  {/* Subtle corner indicators when selected */}
                  {isSelected && (
                    <>
                      <div className=" -top-5 left-0 absolute bg-slate-900 text-white text-[10px] font-mono-num px-1.5 py-0.5 rounded whitespace-nowrap pointer-events-none flex items-center gap-1">
                        <span>
                          {item.widthMm.toFixed(1)}×{item.heightMm.toFixed(1)} mm
                        </span>
                        {item.locked && <Lock className="w-2.5 h-2.5" />}
                      </div>

                      {!item.locked && (
                        <div
                          onPointerDown={(e) => startItemDrag(e, item, 'resize')}
                          title="Drag to resize"
                          className="absolute -right-2.5 -bottom-2.5 w-6 h-6 flex items-center justify-center cursor-nwse-resize"
                        >
                          <div className="w-3.5 h-3.5 rounded-sm bg-blue-600 border-2 border-white shadow" />
                        </div>
                      )}
                    </>
                  )}

                  {bounds.outOfPaper && (
                    <div
                      title="Outside paper bounds"
                      className="absolute top-1 right-1 bg-amber-600 text-white rounded p-0.5 pointer-events-none"
                    >
                      <AlertTriangle className="w-3 h-3" />
                    </div>
                  )}
                </div>
              );
            })}

            {/* Optional 50mm Calibration Ruler preview on Page 1 */}
            {activePage === 0 && paper.includeCalibrationRuler && (
              <div
                className="absolute pointer-events-none flex items-end gap-1.5"
                style={{
                  left: paper.marginMm * pxPerMm,
                  bottom: 6 * pxPerMm,
                }}
              >
                <div
                  className="border-b border-slate-800 flex justify-between items-end"
                  style={{ width: 50 * pxPerMm, height: 4 * pxPerMm }}
                >
                  {[0, 10, 20, 30, 40, 50].map((t) => (
                    <div key={t} className="w-px h-full bg-slate-800" />
                  ))}
                </div>
                <span className="text-[8px] font-mono-num text-slate-600 leading-none">
                  50 mm ruler
                </span>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
