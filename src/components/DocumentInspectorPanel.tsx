import React, { useEffect, useState } from 'react';
import {
  AlignCenterHorizontal,
  AlignCenterVertical,
  AlignEndHorizontal,
  AlignEndVertical,
  AlignStartHorizontal,
  AlignStartVertical,
  ArrowDown,
  ArrowUp,
  Copy,
  Crop,
  Download,
  Lock,
  RotateCcw,
  RotateCw,
  Trash2,
  Unlock,
  AlertTriangle,
} from 'lucide-react';
import {
  CanvasItem,
  LayoutPresetId,
  PaperConfig,
  XeroxDocument,
} from '../types/xerox';
import {
  CATEGORY_LABELS,
  STANDARD_DOCUMENT_PRESETS,
  fitPresetWithoutStretch,
} from '../modules/DocumentSizeLibrary';
import { ImageProcessor } from '../modules/ImageProcessor';
import { LayoutEngine } from '../modules/LayoutEngine';
import { PDFExporter } from '../modules/PDFExporter';

export interface DocumentInspectorPanelProps {
  selectedItem: CanvasItem | null;
  selectedDocument: XeroxDocument | null;
  paper: PaperConfig;
  onUpdateItem: (item: CanvasItem) => void;
  onDeleteItem: (itemId: string) => void;
  onDuplicateItem: (item: CanvasItem) => void;
  onBringForward: (itemId: string) => void;
  onSendBackward: (itemId: string) => void;
  onOpenCrop: (docId: string) => void;
  onUpdateDocument: (doc: XeroxDocument) => void;
  onApplyPresetCopies: (preset: LayoutPresetId, copyCount?: number, spacingMm?: number) => void;
}

export const DocumentInspectorPanel: React.FC<DocumentInspectorPanelProps> = ({
  selectedItem,
  selectedDocument,
  paper,
  onUpdateItem,
  onDeleteItem,
  onDuplicateItem,
  onBringForward,
  onSendBackward,
  onOpenCrop,
  onUpdateDocument,
  onApplyPresetCopies,
}) => {
  const [copyCountInput, setCopyCountInput] = useState<number>(2);
  const [spacingInput, setSpacingInput] = useState<number>(6);
  const [localBrightness, setLocalBrightness] = useState<number>(0);
  const [localContrast, setLocalContrast] = useState<number>(0);
  const [isApplyingTone, setIsApplyingTone] = useState(false);

  useEffect(() => {
    if (selectedDocument) {
      setLocalBrightness(selectedDocument.brightness);
      setLocalContrast(selectedDocument.contrast);
    }
  }, [selectedDocument]);

  if (!selectedItem || !selectedDocument) {
    return (
      <div className="p-4 text-center space-y-2">
        <p className="text-sm font-medium text-slate-700">No item selected</p>
        <p className="text-xs text-slate-500">
          Tap or click any document on the paper sheet to inspect physical dimensions in mm, alignment, brightness, contrast, or copies.
        </p>
      </div>
    );
  }

  const bounds = LayoutEngine.validateItemBounds(selectedItem, paper);
  const dpi = ImageProcessor.calculateEffectiveDpi(
    selectedDocument.editedWidthPx,
    selectedDocument.editedHeightPx,
    selectedItem.widthMm,
    selectedItem.heightMm
  );

  const handleWidthChange = (nextW: number) => {
    if (!Number.isFinite(nextW) || nextW <= 1) return;
    let nextH = selectedItem.heightMm;
    if (selectedItem.lockAspectRatio && selectedItem.widthMm > 0) {
      const ratio = selectedItem.widthMm / Math.max(0.1, selectedItem.heightMm);
      nextH = Number((nextW / ratio).toFixed(2));
    }
    onUpdateItem({
      ...selectedItem,
      widthMm: Number(nextW.toFixed(2)),
      heightMm: nextH,
    });
    onUpdateDocument({
      ...selectedDocument,
      physicalWidthMm: Number(nextW.toFixed(2)),
      physicalHeightMm: nextH,
    });
  };

  const handleHeightChange = (nextH: number) => {
    if (!Number.isFinite(nextH) || nextH <= 1) return;
    let nextW = selectedItem.widthMm;
    if (selectedItem.lockAspectRatio && selectedItem.heightMm > 0) {
      const ratio = selectedItem.widthMm / Math.max(0.1, selectedItem.heightMm);
      nextW = Number((nextH * ratio).toFixed(2));
    }
    onUpdateItem({
      ...selectedItem,
      widthMm: nextW,
      heightMm: Number(nextH.toFixed(2)),
    });
    onUpdateDocument({
      ...selectedDocument,
      physicalWidthMm: nextW,
      physicalHeightMm: Number(nextH.toFixed(2)),
    });
  };

  const handleApplyPresetSize = (presetId: string) => {
    const preset = STANDARD_DOCUMENT_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    const fitted = selectedItem.lockAspectRatio
      ? fitPresetWithoutStretch(
          preset.widthMm,
          preset.heightMm,
          selectedDocument.editedWidthPx,
          selectedDocument.editedHeightPx
        )
      : { widthMm: preset.widthMm, heightMm: preset.heightMm };

    onUpdateItem({
      ...selectedItem,
      widthMm: fitted.widthMm,
      heightMm: fitted.heightMm,
    });
    onUpdateDocument({
      ...selectedDocument,
      presetId: preset.id,
      category: preset.category,
      physicalWidthMm: fitted.widthMm,
      physicalHeightMm: fitted.heightMm,
    });
  };

  const commitToneAdjustments = async (nextBrightness: number, nextContrast: number) => {
    setIsApplyingTone(true);
    try {
      const res = await ImageProcessor.processDocumentImage(selectedDocument.originalBlob, {
        cropCoordinates: selectedDocument.cropCoordinates,
        perspectiveCorners: selectedDocument.perspectiveCorners,
        usePerspective: selectedDocument.usePerspective,
        rotation: selectedDocument.rotation,
        fineAngle: selectedDocument.fineAngle,
        brightness: nextBrightness,
        contrast: nextContrast,
        filterMode: selectedDocument.filterMode,
      });

      onUpdateDocument({
        ...selectedDocument,
        brightness: nextBrightness,
        contrast: nextContrast,
        editedBlob: res.blob,
        editedImageUrl: res.url,
        editedWidthPx: res.widthPx,
        editedHeightPx: res.heightPx,
        updatedAt: Date.now(),
      });
    } finally {
      setIsApplyingTone(false);
    }
  };

  const handleResetItemAndTone = async () => {
    const preset = STANDARD_DOCUMENT_PRESETS.find(
      (p) => p.id === selectedDocument.presetId
    );
    const fitted = fitPresetWithoutStretch(
      preset?.widthMm ?? 85.6,
      preset?.heightMm ?? 53.98,
      selectedDocument.editedWidthPx,
      selectedDocument.editedHeightPx
    );

    onUpdateItem({
      ...selectedItem,
      widthMm: fitted.widthMm,
      heightMm: fitted.heightMm,
      xMm: paper.marginMm,
      yMm: paper.marginMm,
      rotationDeg: 0,
      locked: false,
    });

    if (selectedDocument.brightness !== 0 || selectedDocument.contrast !== 0) {
      setLocalBrightness(0);
      setLocalContrast(0);
      await commitToneAdjustments(0, 0);
    }
  };

  return (
    <div className="p-4 space-y-4 text-xs">
      {/* Header & Document Name */}
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-medium text-slate-500">
            {CATEGORY_LABELS[selectedDocument.category]} ·{' '}
            <span className={dpi.isLowRes ? 'text-amber-700' : 'text-emerald-700'}>
              {dpi.minDpi} DPI
            </span>
          </span>
          <button
            type="button"
            onClick={() =>
              onUpdateItem({ ...selectedItem, locked: !selectedItem.locked })
            }
            className={`px-2 py-1 rounded-md border text-[11px] font-medium flex items-center gap-1 ${
              selectedItem.locked
                ? 'bg-amber-50 border-amber-200 text-amber-800'
                : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
            }`}
          >
            {selectedItem.locked ? (
              <>
                <Lock className="w-3 h-3" />
                <span>Locked</span>
              </>
            ) : (
              <>
                <Unlock className="w-3 h-3" />
                <span>Unlocked</span>
              </>
            )}
          </button>
        </div>

        <div>
          <label
            htmlFor="inspector-doc-name"
            className="block text-[11px] font-medium text-slate-600 mb-1"
          >
            Document Name
          </label>
          <input
            id="inspector-doc-name"
            type="text"
            value={selectedDocument.name}
            onChange={(e) =>
              onUpdateDocument({ ...selectedDocument, name: e.target.value })
            }
            className="w-full h-9 rounded-lg border border-slate-300 px-2.5 text-xs font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
        </div>
      </div>

      {bounds.outOfPaper && (
        <div className="rounded-lg bg-amber-50 border border-amber-200 p-2.5 flex items-start gap-2 text-amber-900">
          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
          <span>Document extends outside paper boundary. Reposition or reduce size.</span>
        </div>
      )}

      {dpi.isLowRes && (
        <div className="rounded-lg bg-amber-50 border border-amber-200 p-2.5 text-amber-900">
          Source resolution at this print size is {dpi.minDpi} DPI (below 150 DPI). Print sharpness depends on original photo resolution.
        </div>
      )}

      {/* Primary Crop & Download Actions */}
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => onOpenCrop(selectedDocument.id)}
          className="min-h-[42px] rounded-lg bg-blue-700 hover:bg-blue-800 text-white font-medium flex items-center justify-center gap-1.5"
        >
          <Crop className="w-3.5 h-3.5" />
          <span>Crop / Perspective</span>
        </button>

        <button
          type="button"
          onClick={() => PDFExporter.downloadDocumentImage(selectedDocument)}
          className="min-h-[42px] rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 font-medium flex items-center justify-center gap-1.5"
        >
          <Download className="w-3.5 h-3.5" />
          <span>Save Image</span>
        </button>
      </div>

      {/* Physical Size Preset Selector */}
      <div>
        <label
          htmlFor="inspector-preset-select"
          className="block text-[11px] font-medium text-slate-600 mb-1"
        >
          Standard Physical Size Preset
        </label>
        <select
          id="inspector-preset-select"
          value={selectedDocument.presetId}
          onChange={(e) => handleApplyPresetSize(e.target.value)}
          className="w-full h-9 rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
        >
          {STANDARD_DOCUMENT_PRESETS.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name} ({p.shortLabel})
            </option>
          ))}
        </select>
      </div>

      {/* Physical Dimensions & Coordinates in Millimetres */}
      <div className="space-y-2.5 pt-2 border-t border-slate-100">
        <div className="flex items-center justify-between">
          <span className="font-semibold text-slate-800">
            Dimensions &amp; Position (mm)
          </span>
          <label className="flex items-center gap-1.5 text-[11px] text-slate-600 cursor-pointer">
            <input
              type="checkbox"
              checked={selectedItem.lockAspectRatio}
              onChange={(e) => {
                const locked = e.target.checked;
                onUpdateItem({ ...selectedItem, lockAspectRatio: locked });
                onUpdateDocument({ ...selectedDocument, lockAspectRatio: locked });
              }}
              className="accent-blue-700"
            />
            <span>Lock Aspect Ratio</span>
          </label>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="block text-[11px] text-slate-500 mb-0.5">Width (mm)</label>
            <input
              type="number"
              step={0.5}
              min={5}
              max={500}
              disabled={selectedItem.locked}
              value={selectedItem.widthMm}
              onChange={(e) => handleWidthChange(Number(e.target.value))}
              className="w-full h-9 rounded-lg border border-slate-300 px-2.5 font-mono-num text-slate-900 disabled:bg-slate-100"
            />
          </div>
          <div>
            <label className="block text-[11px] text-slate-500 mb-0.5">Height (mm)</label>
            <input
              type="number"
              step={0.5}
              min={5}
              max={500}
              disabled={selectedItem.locked}
              value={selectedItem.heightMm}
              onChange={(e) => handleHeightChange(Number(e.target.value))}
              className="w-full h-9 rounded-lg border border-slate-300 px-2.5 font-mono-num text-slate-900 disabled:bg-slate-100"
            />
          </div>
          <div>
            <label className="block text-[11px] text-slate-500 mb-0.5">X Position (mm)</label>
            <input
              type="number"
              step={0.5}
              disabled={selectedItem.locked}
              value={selectedItem.xMm}
              onChange={(e) =>
                onUpdateItem({
                  ...selectedItem,
                  xMm: Number(e.target.value),
                })
              }
              className="w-full h-9 rounded-lg border border-slate-300 px-2.5 font-mono-num text-slate-900 disabled:bg-slate-100"
            />
          </div>
          <div>
            <label className="block text-[11px] text-slate-500 mb-0.5">Y Position (mm)</label>
            <input
              type="number"
              step={0.5}
              disabled={selectedItem.locked}
              value={selectedItem.yMm}
              onChange={(e) =>
                onUpdateItem({
                  ...selectedItem,
                  yMm: Number(e.target.value),
                })
              }
              className="w-full h-9 rounded-lg border border-slate-300 px-2.5 font-mono-num text-slate-900 disabled:bg-slate-100"
            />
          </div>
        </div>

        {/* Rotation Angle */}
        <div className="flex items-center gap-2">
          <div className="flex-1">
            <label className="block text-[11px] text-slate-500 mb-0.5">
              Rotation Angle (°)
            </label>
            <input
              type="number"
              step={15}
              disabled={selectedItem.locked}
              value={selectedItem.rotationDeg}
              onChange={(e) =>
                onUpdateItem({
                  ...selectedItem,
                  rotationDeg: Number(e.target.value) % 360,
                })
              }
              className="w-full h-9 rounded-lg border border-slate-300 px-2.5 font-mono-num text-slate-900 disabled:bg-slate-100"
            />
          </div>
          <button
            type="button"
            disabled={selectedItem.locked}
            onClick={() =>
              onUpdateItem({
                ...selectedItem,
                rotationDeg: (selectedItem.rotationDeg + 90) % 360,
              })
            }
            className="mt-4 min-h-[36px] px-3 rounded-lg border border-slate-300 hover:bg-slate-50 text-slate-700 font-medium flex items-center gap-1 disabled:opacity-40"
          >
            <RotateCw className="w-3.5 h-3.5" />
            <span>+90°</span>
          </button>
        </div>
      </div>

      {/* Alignment & Z-Order */}
      <div className="space-y-2 pt-2 border-t border-slate-100">
        <span className="block font-semibold text-slate-800">
          Align on Paper &amp; Layering
        </span>
        <div className="grid grid-cols-6 gap-1">
          {(
            [
              { align: 'left', icon: AlignStartVertical, title: 'Align Left' },
              { align: 'center_h', icon: AlignCenterVertical, title: 'Center Horizontally' },
              { align: 'right', icon: AlignEndVertical, title: 'Align Right' },
              { align: 'top', icon: AlignStartHorizontal, title: 'Align Top' },
              { align: 'center_v', icon: AlignCenterHorizontal, title: 'Center Vertically' },
              { align: 'bottom', icon: AlignEndHorizontal, title: 'Align Bottom' },
            ] as const
          ).map(({ align, icon: Icon, title }) => (
            <button
              key={align}
              type="button"
              disabled={selectedItem.locked}
              title={title}
              aria-label={title}
              onClick={() =>
                onUpdateItem(LayoutEngine.alignItem(selectedItem, align, paper))
              }
              className="min-h-[38px] rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-700 flex items-center justify-center disabled:opacity-40"
            >
              <Icon className="w-4 h-4" />
            </button>
          ))}
        </div>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => onBringForward(selectedItem.id)}
            className="min-h-[36px] rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-700 flex items-center justify-center gap-1.5"
          >
            <ArrowUp className="w-3.5 h-3.5" />
            <span>Move Forward</span>
          </button>
          <button
            type="button"
            onClick={() => onSendBackward(selectedItem.id)}
            className="min-h-[36px] rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-700 flex items-center justify-center gap-1.5"
          >
            <ArrowDown className="w-3.5 h-3.5" />
            <span>Move Backward</span>
          </button>
        </div>
      </div>

      {/* Brightness & Contrast (Updates actual edited image) */}
      <div className="space-y-2.5 pt-2 border-t border-slate-100">
        <div className="flex items-center justify-between">
          <span className="font-semibold text-slate-800">Brightness &amp; Contrast</span>
          {isApplyingTone && (
            <span className="text-[11px] text-blue-700">Updating...</span>
          )}
        </div>
        <div>
          <div className="flex justify-between text-[11px] text-slate-600 mb-0.5">
            <span>Brightness</span>
            <span className="font-mono-num">{localBrightness}</span>
          </div>
          <input
            type="range"
            min={-60}
            max={60}
            value={localBrightness}
            onChange={(e) => setLocalBrightness(Number(e.target.value))}
            onMouseUp={() => void commitToneAdjustments(localBrightness, localContrast)}
            onTouchEnd={() => void commitToneAdjustments(localBrightness, localContrast)}
            onKeyUp={() => void commitToneAdjustments(localBrightness, localContrast)}
            className="w-full accent-blue-700"
          />
        </div>
        <div>
          <div className="flex justify-between text-[11px] text-slate-600 mb-0.5">
            <span>Contrast</span>
            <span className="font-mono-num">{localContrast}</span>
          </div>
          <input
            type="range"
            min={-60}
            max={60}
            value={localContrast}
            onChange={(e) => setLocalContrast(Number(e.target.value))}
            onMouseUp={() => void commitToneAdjustments(localBrightness, localContrast)}
            onTouchEnd={() => void commitToneAdjustments(localBrightness, localContrast)}
            onKeyUp={() => void commitToneAdjustments(localBrightness, localContrast)}
            className="w-full accent-blue-700"
          />
        </div>
      </div>

      {/* Quick Copy Count Generator */}
      <div className="space-y-2 pt-2 border-t border-slate-100">
        <span className="block font-semibold text-slate-800">
          Generate Copies on Sheet
        </span>
        <div className="flex items-center gap-2">
          <div className="flex-1">
            <label className="block text-[10px] text-slate-500">Copies</label>
            <input
              type="number"
              min={1}
              max={40}
              value={copyCountInput}
              onChange={(e) => setCopyCountInput(Math.max(1, Number(e.target.value)))}
              className="w-full h-9 rounded-lg border border-slate-300 px-2 font-mono-num"
            />
          </div>
          <div className="flex-1">
            <label className="block text-[10px] text-slate-500">Gap (mm)</label>
            <input
              type="number"
              min={0}
              max={40}
              value={spacingInput}
              onChange={(e) => setSpacingInput(Math.max(0, Number(e.target.value)))}
              className="w-full h-9 rounded-lg border border-slate-300 px-2 font-mono-num"
            />
          </div>
          <button
            type="button"
            onClick={() => onApplyPresetCopies('custom', copyCountInput, spacingInput)}
            className="mt-4 min-h-[36px] px-3 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-medium whitespace-nowrap"
          >
            Arrange
          </button>
        </div>
      </div>

      {/* Duplicate / Reset / Delete */}
      <div className="pt-2 border-t border-slate-100 grid grid-cols-3 gap-2">
        <button
          type="button"
          onClick={() => onDuplicateItem(selectedItem)}
          className="min-h-[40px] rounded-lg border border-slate-300 hover:bg-slate-50 text-slate-800 font-medium flex items-center justify-center gap-1"
        >
          <Copy className="w-3.5 h-3.5" />
          <span>Duplicate</span>
        </button>

        <button
          type="button"
          onClick={() => void handleResetItemAndTone()}
          className="min-h-[40px] rounded-lg border border-slate-300 hover:bg-slate-50 text-slate-800 font-medium flex items-center justify-center gap-1"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>Reset</span>
        </button>

        <button
          type="button"
          onClick={() => onDeleteItem(selectedItem.id)}
          className="min-h-[40px] rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 text-red-700 font-medium flex items-center justify-center gap-1"
        >
          <Trash2 className="w-3.5 h-3.5" />
          <span>Delete</span>
        </button>
      </div>
    </div>
  );
};
