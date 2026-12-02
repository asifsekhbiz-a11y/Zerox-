import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Maximize2,
  RotateCcw,
  RotateCw,
  Scan,
  Sparkles,
  Undo2,
  X,
  ZoomIn,
  ZoomOut,
  Eye,
  AlertCircle,
} from 'lucide-react';
import {
  CropCoordinates,
  FilterMode,
  PerspectiveCorners,
  Point2D,
  XeroxDocument,
} from '../types/xerox';
import { DocumentDetector } from './DocumentDetector';
import { ImageProcessor } from './ImageProcessor';

export interface CropEditorProps {
  document: XeroxDocument;
  onApply: (updatedDoc: XeroxDocument) => void;
  onCancel: () => void;
}

type DragHandle =
  | 'move'
  | 'nw'
  | 'ne'
  | 'sw'
  | 'se'
  | 'n'
  | 's'
  | 'e'
  | 'w'
  | 'p_tl'
  | 'p_tr'
  | 'p_br'
  | 'p_bl';

type AspectOption = 'free' | 'id_card' | 'photo_35_45' | 'square' | 'a4' | 'original';

export const CropEditor: React.FC<CropEditorProps> = ({
  document: doc,
  onApply,
  onCancel,
}) => {
  const stageRef = useRef<HTMLDivElement>(null);

  const [mode, setMode] = useState<'crop' | 'perspective'>(
    doc.usePerspective ? 'perspective' : 'crop'
  );
  const [crop, setCrop] = useState<CropCoordinates>(doc.cropCoordinates);
  const [corners, setCorners] = useState<PerspectiveCorners>(
    doc.perspectiveCorners ?? {
      tl: { x: 0.05, y: 0.05 },
      tr: { x: 0.95, y: 0.05 },
      br: { x: 0.95, y: 0.95 },
      bl: { x: 0.05, y: 0.95 },
    }
  );
  const [rotation, setRotation] = useState<number>(doc.rotation);
  const [fineAngle, setFineAngle] = useState<number>(doc.fineAngle);
  const [brightness, setBrightness] = useState<number>(doc.brightness);
  const [contrast, setContrast] = useState<number>(doc.contrast);
  const [filterMode, setFilterMode] = useState<FilterMode>(doc.filterMode);
  const [aspectOption, setAspectOption] = useState<AspectOption>('free');
  const [zoom, setZoom] = useState<number>(1);
  const [isApplying, setIsApplying] = useState(false);
  const [showPreviewModal, setShowPreviewModal] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [detectionNote, setDetectionNote] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Oriented source preview URL generated whenever rotation/fineAngle changes
  const [orientedPreviewUrl, setOrientedPreviewUrl] = useState<string>(doc.originalImageUrl);
  const [orientedDims, setOrientedDims] = useState<{ w: number; h: number }>({
    w: doc.originalWidthPx,
    h: doc.originalHeightPx,
  });

  useEffect(() => {
    let cancelled = false;
    let createdUrl: string | null = null;

    const rebuildOriented = async () => {
      try {
        const img = await ImageProcessor.loadImageFromBlob(doc.originalBlob);
        if (cancelled) return;
        const canvas = ImageProcessor.renderRotatedSource(img, rotation, fineAngle);
        const blob = await ImageProcessor.canvasToBlob(canvas, 'image/jpeg', 0.9);
        if (cancelled) return;
        createdUrl = URL.createObjectURL(blob);
        setOrientedDims({ w: canvas.width, h: canvas.height });
        setOrientedPreviewUrl((prev) => {
          if (prev !== doc.originalImageUrl && prev.startsWith('blob:')) {
            URL.revokeObjectURL(prev);
          }
          return createdUrl!;
        });
      } catch (err) {
        if (!cancelled) {
          setErrorMsg(
            err instanceof Error ? err.message : 'Unable to rotate preview.'
          );
        }
      }
    };

    void rebuildOriented();

    return () => {
      cancelled = true;
      if (createdUrl) {
        URL.revokeObjectURL(createdUrl);
      }
    };
  }, [doc.originalBlob, doc.originalImageUrl, rotation, fineAngle]);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  useEffect(() => {
    return () => {
      if (orientedPreviewUrl && orientedPreviewUrl !== doc.originalImageUrl && orientedPreviewUrl.startsWith('blob:')) {
        URL.revokeObjectURL(orientedPreviewUrl);
      }
    };
  }, [orientedPreviewUrl, doc.originalImageUrl]);

  // Aspect ratio numeric value relative to oriented image pixel dimensions
  const targetPixelAspect = useMemo<number | null>(() => {
    switch (aspectOption) {
      case 'id_card':
        return 85.6 / 53.98;
      case 'photo_35_45':
        return 35 / 45;
      case 'square':
        return 1;
      case 'a4':
        return 210 / 297;
      case 'original':
        return orientedDims.w / Math.max(1, orientedDims.h);
      default:
        return null;
    }
  }, [aspectOption, orientedDims]);

  const applyAspectToCrop = (nextAspectOption: AspectOption) => {
    setAspectOption(nextAspectOption);
    if (nextAspectOption === 'free') return;

    const ratio =
      nextAspectOption === 'id_card'
        ? 85.6 / 53.98
        : nextAspectOption === 'photo_35_45'
        ? 35 / 45
        : nextAspectOption === 'square'
        ? 1
        : nextAspectOption === 'a4'
        ? 210 / 297
        : orientedDims.w / Math.max(1, orientedDims.h);

    const imgAspect = orientedDims.w / Math.max(1, orientedDims.h);
    // In normalized [0..1] coordinates: (normW * imgW) / (normH * imgH) = ratio => normW / normH = ratio / imgAspect
    const normRatio = ratio / imgAspect;
    const cx = crop.x + crop.width / 2;
    const cy = crop.y + crop.height / 2;

    let nw = crop.width;
    let nh = nw / normRatio;
    if (nh > 0.92) {
      nh = 0.92;
      nw = nh * normRatio;
    }
    if (nw > 0.92) {
      nw = 0.92;
      nh = nw / normRatio;
    }

    const nx = Math.max(0, Math.min(1 - nw, cx - nw / 2));
    const ny = Math.max(0, Math.min(1 - nh, cy - nh / 2));
    setCrop({ x: nx, y: ny, width: nw, height: nh });
  };

  // Dragging state ref
  const dragStateRef = useRef<{
    handle: DragHandle;
    startClientX: number;
    startClientY: number;
    startCrop: CropCoordinates;
    startCorners: PerspectiveCorners;
  } | null>(null);

  const handlePointerDown = (
    e: React.PointerEvent<HTMLElement>,
    handle: DragHandle
  ) => {
    e.stopPropagation();
    e.preventDefault();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    dragStateRef.current = {
      handle,
      startClientX: e.clientX,
      startClientY: e.clientY,
      startCrop: { ...crop },
      startCorners: {
        tl: { ...corners.tl },
        tr: { ...corners.tr },
        br: { ...corners.br },
        bl: { ...corners.bl },
      },
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLElement>) => {
    const drag = dragStateRef.current;
    const stage = stageRef.current;
    if (!drag || !stage) return;

    const rect = stage.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const dx = (e.clientX - drag.startClientX) / rect.width;
    const dy = (e.clientY - drag.startClientY) / rect.height;

    const clamp = (v: number, min: number, max: number) =>
      Math.max(min, Math.min(max, v));

    if (drag.handle.startsWith('p_')) {
      const next = {
        tl: { ...drag.startCorners.tl },
        tr: { ...drag.startCorners.tr },
        br: { ...drag.startCorners.br },
        bl: { ...drag.startCorners.bl },
      };
      const key = drag.handle.slice(2) as keyof PerspectiveCorners;
      const origPt: Point2D = drag.startCorners[key];
      next[key] = {
        x: clamp(origPt.x + dx, 0.01, 0.99),
        y: clamp(origPt.y + dy, 0.01, 0.99),
      };
      setCorners(next);
      return;
    }

    const sc = drag.startCrop;
    const minSize = 0.06;

    if (drag.handle === 'move') {
      setCrop({
        x: clamp(sc.x + dx, 0, 1 - sc.width),
        y: clamp(sc.y + dy, 0, 1 - sc.height),
        width: sc.width,
        height: sc.height,
      });
      return;
    }

    let left = sc.x;
    let top = sc.y;
    let right = sc.x + sc.width;
    let bottom = sc.y + sc.height;

    if (drag.handle.includes('w')) left = clamp(sc.x + dx, 0, right - minSize);
    if (drag.handle.includes('e')) right = clamp(sc.x + sc.width + dx, left + minSize, 1);
    if (drag.handle.includes('n')) top = clamp(sc.y + dy, 0, bottom - minSize);
    if (drag.handle.includes('s')) bottom = clamp(sc.y + sc.height + dy, top + minSize, 1);

    let nw = right - left;
    let nh = bottom - top;

    if (targetPixelAspect !== null) {
      const imgAspect = orientedDims.w / Math.max(1, orientedDims.h);
      const normRatio = targetPixelAspect / imgAspect;
      if (drag.handle === 'n' || drag.handle === 's') {
        nw = clamp(nh * normRatio, minSize, 1 - left);
        nh = nw / normRatio;
      } else {
        nh = clamp(nw / normRatio, minSize, 1 - top);
        nw = nh * normRatio;
      }
      if (drag.handle.includes('w')) left = Math.max(0, right - nw);
      if (drag.handle.includes('n')) top = Math.max(0, bottom - nh);
    }

    setCrop({
      x: clamp(left, 0, 1 - minSize),
      y: clamp(top, 0, 1 - minSize),
      width: clamp(nw, minSize, 1 - left),
      height: clamp(nh, minSize, 1 - top),
    });
  };

  const handlePointerUp = () => {
    dragStateRef.current = null;
  };

  const handleAutoDetect = async () => {
    setErrorMsg(null);
    setDetectionNote(null);
    try {
      const img = await ImageProcessor.loadImageFromBlob(doc.originalBlob);
      const rotCanvas = ImageProcessor.renderRotatedSource(img, rotation, fineAngle);
      const res = DocumentDetector.detectBoundaries(rotCanvas);
      setCorners(res.corners);
      setCrop(res.crop);
      setDetectionNote(
        res.confidence === 'high'
          ? 'Detected document edges automatically. Drag corners to fine-tune.'
          : res.confidence === 'medium'
          ? 'Estimated document boundary. Adjust corners if needed.'
          : 'Low-contrast background detected; placed safe inset guides for manual adjustment.'
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Boundary detection failed.');
    }
  };

  const handleReset = () => {
    setCrop({ x: 0, y: 0, width: 1, height: 1 });
    setCorners({
      tl: { x: 0.04, y: 0.04 },
      tr: { x: 0.96, y: 0.04 },
      br: { x: 0.96, y: 0.96 },
      bl: { x: 0.04, y: 0.96 },
    });
    setRotation(0);
    setFineAngle(0);
    setBrightness(0);
    setContrast(0);
    setFilterMode('original');
    setAspectOption('free');
    setZoom(1);
    setDetectionNote('Reset crop, rotation, and image filters to original.');
  };

  const handleGeneratePreview = async () => {
    setErrorMsg(null);
    try {
      const res = await ImageProcessor.processDocumentImage(doc.originalBlob, {
        cropCoordinates: crop,
        perspectiveCorners: corners,
        usePerspective: mode === 'perspective',
        rotation,
        fineAngle,
        brightness,
        contrast,
        filterMode,
      });
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      setPreviewUrl(res.url);
      setShowPreviewModal(true);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to render crop preview.');
    }
  };

  const handleApply = async () => {
    setIsApplying(true);
    setErrorMsg(null);
    try {
      const result = await ImageProcessor.processDocumentImage(doc.originalBlob, {
        cropCoordinates: crop,
        perspectiveCorners: corners,
        usePerspective: mode === 'perspective',
        rotation,
        fineAngle,
        brightness,
        contrast,
        filterMode,
      });

      // Push current edited snapshot to undoStack
      const previousSnapshot = {
        cropCoordinates: doc.cropCoordinates,
        perspectiveCorners: doc.perspectiveCorners,
        usePerspective: doc.usePerspective,
        rotation: doc.rotation,
        fineAngle: doc.fineAngle,
        brightness: doc.brightness,
        contrast: doc.contrast,
        filterMode: doc.filterMode,
        editedBlob: doc.editedBlob,
        editedImageUrl: doc.editedImageUrl,
        editedWidthPx: doc.editedWidthPx,
        editedHeightPx: doc.editedHeightPx,
      };

      // Update physical height if lockAspectRatio is enabled, keeping physical widthMm intact
      const newImgAspect = result.widthPx / Math.max(1, result.heightPx);
      const nextHeightMm = doc.lockAspectRatio
        ? Number((doc.physicalWidthMm / newImgAspect).toFixed(2))
        : doc.physicalHeightMm;

      const updatedDoc: XeroxDocument = {
        ...doc,
        editedBlob: result.blob,
        editedImageUrl: result.url,
        editedWidthPx: result.widthPx,
        editedHeightPx: result.heightPx,
        cropCoordinates: crop,
        perspectiveCorners: corners,
        usePerspective: mode === 'perspective',
        rotation,
        fineAngle,
        brightness,
        contrast,
        filterMode,
        physicalHeightMm: nextHeightMm,
        processingStatus: 'ready',
        undoStack: [...doc.undoStack.slice(-9), previousSnapshot],
        redoStack: [],
        updatedAt: Date.now(),
      };

      onApply(updatedDoc);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to apply crop.');
      setIsApplying(false);
    }
  };

  const handleUndoSnapshot = () => {
    if (doc.undoStack.length === 0) return;
    const prev = doc.undoStack[doc.undoStack.length - 1];
    setCrop(prev.cropCoordinates);
    if (prev.perspectiveCorners) setCorners(prev.perspectiveCorners);
    setMode(prev.usePerspective ? 'perspective' : 'crop');
    setRotation(prev.rotation);
    setFineAngle(prev.fineAngle);
    setBrightness(prev.brightness);
    setContrast(prev.contrast);
    setFilterMode(prev.filterMode);
  };

  // Compute CSS filter preview on image stage for instant visual feedback before applying
  const previewCssFilter = useMemo(() => {
    const b = 100 + brightness * 0.6;
    const c = 100 + (filterMode === 'enhanced' ? contrast + 20 : contrast) * 0.8;
    const gs = filterMode === 'grayscale' || filterMode === 'bw' ? 'grayscale(100%)' : '';
    const extraBw = filterMode === 'bw' ? 'contrast(190%)' : '';
    return `brightness(${b}%) contrast(${c}%) ${gs} ${extraBw}`.trim();
  }, [brightness, contrast, filterMode]);

  const cropPixelDims = {
    w: Math.round(crop.width * orientedDims.w),
    h: Math.round(crop.height * orientedDims.h),
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex flex-col"
      role="dialog"
      aria-modal="true"
      aria-label={`Crop and edit ${doc.name}`}
    >
      {/* Top Bar */}
      <div className="bg-slate-900 text-white border-b border-slate-800 px-4 py-3 flex items-center justify-between gap-4 shrink-0">
        <div className="min-w-0">
          <h2 className="text-sm sm:text-base font-semibold truncate">
            Crop &amp; Enhance · {doc.name}
          </h2>
          <p className="text-xs text-slate-400 font-mono-num">
            {mode === 'crop'
              ? `Selection: ${cropPixelDims.w} × ${cropPixelDims.h} px`
              : '4-Corner Perspective Warp'}
            {' · '}
            {doc.physicalWidthMm.toFixed(1)} × {doc.physicalHeightMm.toFixed(1)} mm target
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onCancel}
            className="min-h-[40px] px-3 rounded-lg border border-slate-700 hover:bg-slate-800 text-xs font-medium text-slate-200 flex items-center gap-1.5"
          >
            <X className="w-4 h-4" />
            <span className="hidden sm:inline">Cancel</span>
          </button>

          <button
            type="button"
            onClick={handleApply}
            disabled={isApplying}
            className="min-h-[40px] px-4 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold flex items-center gap-1.5 disabled:opacity-60"
          >
            <Check className="w-4 h-4" />
            <span>{isApplying ? 'Applying...' : 'Apply Crop'}</span>
          </button>
        </div>
      </div>

      {/* Main Split Workspace */}
      <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
        {/* Interactive Canvas Stage */}
        <div className="flex-1 min-h-0 bg-slate-950 flex flex-col items-center justify-center p-3 sm:p-6 overflow-auto relative">
          {/* Quick Top Toolbar inside Stage */}
          <div className="mb-3 flex flex-wrap items-center justify-center gap-1.5 bg-slate-900/90 border border-slate-800 rounded-xl p-1.5 z-10">
            <button
              type="button"
              onClick={() => setMode('crop')}
              className={`px-3 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                mode === 'crop'
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-300 hover:text-white hover:bg-slate-800'
              }`}
            >
              Rectangle Crop
            </button>
            <button
              type="button"
              onClick={() => setMode('perspective')}
              className={`px-3 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                mode === 'perspective'
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-300 hover:text-white hover:bg-slate-800'
              }`}
            >
              4-Corner Perspective
            </button>

            <div className="w-px h-5 bg-slate-700 mx-1" />

            <button
              type="button"
              onClick={handleAutoDetect}
              className="px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100 text-xs font-medium flex items-center gap-1.5 whitespace-nowrap"
            >
              <Scan className="w-3.5 h-3.5 text-blue-400" />
              <span>Auto Detect</span>
            </button>

            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(0.75, Number((z - 0.25).toFixed(2))))}
              aria-label="Zoom out"
              className="min-w-[36px] min-h-[36px] rounded-lg text-slate-300 hover:bg-slate-800 flex items-center justify-center"
            >
              <ZoomOut className="w-4 h-4" />
            </button>
            <span className="text-xs font-mono-num text-slate-300 px-1">
              {Math.round(zoom * 100)}%
            </span>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(2.5, Number((z + 0.25).toFixed(2))))}
              aria-label="Zoom in"
              className="min-w-[36px] min-h-[36px] rounded-lg text-slate-300 hover:bg-slate-800 flex items-center justify-center"
            >
              <ZoomIn className="w-4 h-4" />
            </button>
          </div>

          {detectionNote && (
            <div className="mb-2 px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs text-slate-200">
              {detectionNote}
            </div>
          )}

          {errorMsg && (
            <div className="mb-2 px-3 py-1.5 rounded-lg bg-red-950 border border-red-800 text-xs text-red-200 flex items-center gap-1.5">
              <AlertCircle className="w-3.5 h-3.5 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Stage Image Wrapper */}
          <div
            className="relative flex items-center justify-center max-w-full max-h-full overflow-auto"
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
          >
            <div
              ref={stageRef}
              className="relative select-none touch-none shadow-2xl"
              style={{
                width: `min(84vw, ${Math.round(520 * zoom)}px)`,
                aspectRatio: `${orientedDims.w} / ${orientedDims.h}`,
              }}
            >
              <img
                src={orientedPreviewUrl}
                alt={doc.name}
                draggable={false}
                className="w-full h-full object-contain block pointer-events-none rounded"
                style={{ filter: previewCssFilter }}
              />

              {mode === 'crop' ? (
                <>
                  {/* Dimmed Outside Mask */}
                  <div
                    className="absolute inset-0 pointer-events-none"
                    style={{
                      background: 'rgba(2, 6, 23, 0.58)',
                      clipPath: `polygon(
                        0% 0%, 100% 0%, 100% 100%, 0% 100%,
                        0% ${crop.y * 100}%,
                        ${crop.x * 100}% ${crop.y * 100}%,
                        ${crop.x * 100}% ${(crop.y + crop.height) * 100}%,
                        ${(crop.x + crop.width) * 100}% ${(crop.y + crop.height) * 100}%,
                        ${(crop.x + crop.width) * 100}% ${crop.y * 100}%,
                        0% ${crop.y * 100}%
                      )`,
                    }}
                  />

                  {/* Crop Selection Box */}
                  <div
                    onPointerDown={(e) => handlePointerDown(e, 'move')}
                    className="absolute border-2 border-blue-400 cursor-move"
                    style={{
                      left: `${crop.x * 100}%`,
                      top: `${crop.y * 100}%`,
                      width: `${crop.width * 100}%`,
                      height: `${crop.height * 100}%`,
                    }}
                  >
                    {/* Rule of thirds grid */}
                    <div className="absolute inset-0 grid grid-cols-3 grid-rows-3 pointer-events-none">
                      {Array.from({ length: 9 }).map((_, idx) => (
                        <div key={idx} className="border border-white/25" />
                      ))}
                    </div>

                    {/* 4 Corner Handles (44px touch hitbox via padding/negative offset) */}
                    {(
                      [
                        { h: 'nw', pos: '-left-4 -top-4 cursor-nwse-resize' },
                        { h: 'ne', pos: '-right-4 -top-4 cursor-nesw-resize' },
                        { h: 'sw', pos: '-left-4 -bottom-4 cursor-nesw-resize' },
                        { h: 'se', pos: '-right-4 -bottom-4 cursor-nwse-resize' },
                      ] as const
                    ).map(({ h, pos }) => (
                      <div
                        key={h}
                        onPointerDown={(e) => handlePointerDown(e, h)}
                        className={`absolute ${pos} w-9 h-9 flex items-center justify-center`}
                      >
                        <div className="w-4 h-4 rounded-sm bg-white border-2 border-blue-600 shadow" />
                      </div>
                    ))}

                    {/* 4 Edge Handles */}
                    <div
                      onPointerDown={(e) => handlePointerDown(e, 'n')}
                      className="absolute left-1/2 -translate-x-1/2 -top-3 w-10 h-6 flex items-center justify-center cursor-ns-resize"
                    >
                      <div className="w-6 h-1.5 rounded-full bg-white shadow" />
                    </div>
                    <div
                      onPointerDown={(e) => handlePointerDown(e, 's')}
                      className="absolute left-1/2 -translate-x-1/2 -bottom-3 w-10 h-6 flex items-center justify-center cursor-ns-resize"
                    >
                      <div className="w-6 h-1.5 rounded-full bg-white shadow" />
                    </div>
                    <div
                      onPointerDown={(e) => handlePointerDown(e, 'w')}
                      className="absolute top-1/2 -translate-y-1/2 -left-3 w-6 h-10 flex items-center justify-center cursor-ew-resize"
                    >
                      <div className="w-1.5 h-6 rounded-full bg-white shadow" />
                    </div>
                    <div
                      onPointerDown={(e) => handlePointerDown(e, 'e')}
                      className="absolute top-1/2 -translate-y-1/2 -right-3 w-6 h-10 flex items-center justify-center cursor-ew-resize"
                    >
                      <div className="w-1.5 h-6 rounded-full bg-white shadow" />
                    </div>
                  </div>
                </>
              ) : (
                <>
                  {/* 4-Corner Perspective SVG Overlay */}
                  <svg
                    viewBox="0 0 100 100"
                    preserveAspectRatio="none"
                    className="absolute inset-0 w-full h-full pointer-events-none"
                  >
                    <polygon
                      points={`${corners.tl.x * 100},${corners.tl.y * 100} ${corners.tr.x * 100},${corners.tr.y * 100} ${corners.br.x * 100},${corners.br.y * 100} ${corners.bl.x * 100},${corners.bl.y * 100}`}
                      fill="rgba(37, 99, 235, 0.16)"
                      stroke="#60a5fa"
                      strokeWidth="0.8"
                    />
                  </svg>

                  {(
                    [
                      { key: 'tl', label: 'TL', handle: 'p_tl' },
                      { key: 'tr', label: 'TR', handle: 'p_tr' },
                      { key: 'br', label: 'BR', handle: 'p_br' },
                      { key: 'bl', label: 'BL', handle: 'p_bl' },
                    ] as const
                  ).map(({ key, label, handle }) => (
                    <div
                      key={key}
                      onPointerDown={(e) => handlePointerDown(e, handle)}
                      style={{
                        left: `${corners[key].x * 100}%`,
                        top: `${corners[key].y * 100}%`,
                      }}
                      className="absolute -translate-x-1/2 -translate-y-1/2 w-11 h-11 flex items-center justify-center cursor-grab active:cursor-grabbing"
                    >
                      <div className="w-6 h-6 rounded-full bg-blue-600 border-2 border-white shadow-md flex items-center justify-center text-[9px] font-bold text-white">
                        {label}
                      </div>
                    </div>
                  ))}
                </>
              )}
            </div>
          </div>
        </div>

        {/* Right / Bottom Controls Panel */}
        <div className="w-full lg:w-80 bg-slate-900 border-t lg:border-t-0 lg:border-l border-slate-800 text-slate-100 p-4 overflow-y-auto shrink-0 space-y-4 max-h-[38vh] lg:max-h-none">
          {/* Aspect Ratio Presets (Rectangle Mode) */}
          {mode === 'crop' && (
            <div>
              <p className="text-xs font-medium text-slate-400 mb-2">
                Crop Aspect Ratio
              </p>
              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    { id: 'free', label: 'Free' },
                    { id: 'id_card', label: 'ID Card' },
                    { id: 'photo_35_45', label: '35×45' },
                    { id: 'square', label: '1:1' },
                    { id: 'a4', label: 'A4' },
                    { id: 'original', label: 'Original' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => applyAspectToCrop(opt.id)}
                    className={`min-h-[36px] px-2 rounded-lg text-xs font-medium border transition-colors ${
                      aspectOption === opt.id
                        ? 'bg-blue-600 border-blue-500 text-white'
                        : 'bg-slate-800 border-slate-700 text-slate-300 hover:bg-slate-700'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Rotation & Straighten */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-medium text-slate-400">
                Rotation &amp; Straighten
              </span>
              <span className="text-xs font-mono-num text-slate-300">
                {rotation}° / {fineAngle > 0 ? `+${fineAngle}` : fineAngle}°
              </span>
            </div>
            <div className="flex items-center gap-2 mb-2.5">
              <button
                type="button"
                onClick={() => setRotation((r) => (r + 270) % 360)}
                className="flex-1 min-h-[40px] rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-medium flex items-center justify-center gap-1.5"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>-90°</span>
              </button>
              <button
                type="button"
                onClick={() => setRotation((r) => (r + 90) % 360)}
                className="flex-1 min-h-[40px] rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-medium flex items-center justify-center gap-1.5"
              >
                <RotateCw className="w-3.5 h-3.5" />
                <span>+90°</span>
              </button>
            </div>
            <input
              type="range"
              min={-25}
              max={25}
              step={0.5}
              value={fineAngle}
              onChange={(e) => setFineAngle(Number(e.target.value))}
              aria-label="Fine straighten angle"
              className="w-full accent-blue-500"
            />
          </div>

          {/* Tone & Xerox Enhancement */}
          <div className="space-y-3">
            <div>
              <div className="flex items-center justify-between text-xs mb-1">
                <span className="text-slate-400">Brightness</span>
                <span className="font-mono-num text-slate-300">{brightness}</span>
              </div>
              <input
                type="range"
                min={-60}
                max={60}
                value={brightness}
                onChange={(e) => setBrightness(Number(e.target.value))}
                className="w-full accent-blue-500"
              />
            </div>

            <div>
              <div className="flex items-center justify-between text-xs mb-1">
                <span className="text-slate-400">Contrast</span>
                <span className="font-mono-num text-slate-300">{contrast}</span>
              </div>
              <input
                type="range"
                min={-60}
                max={60}
                value={contrast}
                onChange={(e) => setContrast(Number(e.target.value))}
                className="w-full accent-blue-500"
              />
            </div>

            <div>
              <p className="text-xs font-medium text-slate-400 mb-1.5">
                Xerox Document Filter
              </p>
              <div className="grid grid-cols-2 gap-1.5">
                {(
                  [
                    { id: 'original', label: 'Original' },
                    { id: 'enhanced', label: 'Enhanced' },
                    { id: 'grayscale', label: 'Grayscale' },
                    { id: 'bw', label: 'Xerox B&W' },
                  ] as const
                ).map((fm) => (
                  <button
                    key={fm.id}
                    type="button"
                    onClick={() => setFilterMode(fm.id)}
                    className={`min-h-[38px] px-2.5 rounded-lg text-xs font-medium border transition-colors flex items-center justify-center gap-1 ${
                      filterMode === fm.id
                        ? 'bg-blue-600 border-blue-500 text-white'
                        : 'bg-slate-800 border-slate-700 text-slate-300 hover:bg-slate-700'
                    }`}
                  >
                    {fm.id === 'enhanced' && <Sparkles className="w-3 h-3" />}
                    <span>{fm.label}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Preview & Reset Actions */}
          <div className="pt-2 border-t border-slate-800 flex flex-col gap-2">
            <button
              type="button"
              onClick={handleGeneratePreview}
              className="w-full min-h-[42px] rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-medium flex items-center justify-center gap-2"
            >
              <Eye className="w-4 h-4 text-blue-400" />
              <span>Render Live Crop Preview</span>
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleUndoSnapshot}
                disabled={doc.undoStack.length === 0}
                className="flex-1 min-h-[40px] rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-medium flex items-center justify-center gap-1.5 disabled:opacity-40"
              >
                <Undo2 className="w-3.5 h-3.5" />
                <span>Previous</span>
              </button>

              <button
                type="button"
                onClick={handleReset}
                className="flex-1 min-h-[40px] rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-medium flex items-center justify-center gap-1.5"
              >
                <Maximize2 className="w-3.5 h-3.5" />
                <span>Reset Crop</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Real Rendered Crop Preview Overlay */}
      {showPreviewModal && previewUrl && (
        <div className="fixed inset-0 z-[60] bg-black/80 flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-700 rounded-2xl max-w-lg w-full p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-white">
                Actual Cropped Output Preview
              </h3>
              <button
                type="button"
                onClick={() => setShowPreviewModal(false)}
                className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="bg-slate-950 rounded-xl p-3 flex items-center justify-center max-h-[60vh] overflow-auto">
              <img
                src={previewUrl}
                alt="Cropped output preview"
                className="max-w-full max-h-[54vh] object-contain rounded border border-slate-700"
              />
            </div>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowPreviewModal(false)}
                className="min-h-[40px] px-4 rounded-lg border border-slate-700 text-xs font-medium text-slate-200 hover:bg-slate-800"
              >
                Back to Edit
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowPreviewModal(false);
                  void handleApply();
                }}
                className="min-h-[40px] px-4 rounded-lg bg-blue-600 hover:bg-blue-700 text-xs font-semibold text-white"
              >
                Apply This Crop
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
