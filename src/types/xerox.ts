export type DocumentCategory =
  | 'aadhaar'
  | 'pan'
  | 'voter_id'
  | 'driving_licence'
  | 'passport_doc'
  | 'passport_photo'
  | 'ration_card'
  | 'birth_certificate'
  | 'educational_certificate'
  | 'form'
  | 'custom';

export type FilterMode = 'original' | 'enhanced' | 'grayscale' | 'bw';

export type ProcessingStatus = 'idle' | 'processing' | 'ready' | 'error';

export interface CropCoordinates {
  /** Normalized 0..1 coordinates relative to the oriented source image */
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface Point2D {
  /** Normalized 0..1 coordinates */
  x: number;
  y: number;
}

export interface PerspectiveCorners {
  tl: Point2D;
  tr: Point2D;
  br: Point2D;
  bl: Point2D;
}

export interface DocumentEditSnapshot {
  cropCoordinates: CropCoordinates;
  perspectiveCorners: PerspectiveCorners | null;
  usePerspective: boolean;
  rotation: number; // total degrees (0, 90, 180, 270 + fineAngle)
  fineAngle: number; // -45 to +45 degrees
  brightness: number; // -100 to +100
  contrast: number; // -100 to +100
  filterMode: FilterMode;
  editedBlob: Blob;
  editedImageUrl: string;
  editedWidthPx: number;
  editedHeightPx: number;
}

export interface XeroxDocument {
  id: string;
  name: string;
  category: DocumentCategory;
  presetId: string;
  side: 'front' | 'back' | 'single';

  /** Original source image preserved immutably */
  originalBlob: Blob;
  originalImageUrl: string;
  originalWidthPx: number;
  originalHeightPx: number;

  /** Latest edited image — single source of truth for Canvas, A4, Print & PDF */
  editedBlob: Blob;
  editedImageUrl: string;
  editedWidthPx: number;
  editedHeightPx: number;

  /** Transform & adjustment parameters */
  cropCoordinates: CropCoordinates;
  perspectiveCorners: PerspectiveCorners | null;
  usePerspective: boolean;
  rotation: number; // 0, 90, 180, 270
  fineAngle: number; // -45 to 45
  brightness: number; // -100 to 100
  contrast: number; // -100 to 100
  filterMode: FilterMode;

  /** Default physical dimensions in millimetres */
  physicalWidthMm: number;
  physicalHeightMm: number;
  lockAspectRatio: boolean;

  /** Default placement coordinates (also synced to active canvas items) */
  xMm: number;
  yMm: number;

  processingStatus: ProcessingStatus;
  errorMessage?: string;

  /** Per-document undo/redo history */
  undoStack: DocumentEditSnapshot[];
  redoStack: DocumentEditSnapshot[];

  createdAt: number;
  updatedAt: number;
}

export interface CanvasItem {
  id: string;
  documentId: string;
  pageIndex: number;
  label: string;
  xMm: number;
  yMm: number;
  widthMm: number;
  heightMm: number;
  rotationDeg: number; // 0, 90, 180, 270 or arbitrary
  lockAspectRatio: boolean;
  locked: boolean;
  zIndex: number;
}

export type PaperSizeId =
  | 'a4_portrait'
  | 'a4_landscape'
  | 'a3_portrait'
  | 'a5_portrait'
  | 'letter_portrait'
  | 'legal_portrait'
  | 'custom';

export interface PaperConfig {
  id: PaperSizeId;
  name: string;
  widthMm: number;
  heightMm: number;
  marginMm: number;
  showGrid: boolean;
  gridSizeMm: number;
  showRulers: boolean;
  showMargins: boolean;
  snapToGrid: boolean;
  includeCalibrationRuler: boolean;
}

export type LayoutPresetId =
  | 'single_copy'
  | 'two_horizontal'
  | 'two_vertical'
  | 'four_grid'
  | 'front_back_horizontal'
  | 'front_back_vertical'
  | 'multi_documents'
  | 'passport_sheet'
  | 'custom';

export interface DocumentSizePreset {
  id: string;
  category: DocumentCategory;
  name: string;
  shortLabel: string;
  widthMm: number;
  heightMm: number;
  description: string;
  isCustom?: boolean;
}

export interface SavedProjectMeta {
  id: string;
  name: string;
  updatedAt: number;
  documentCount: number;
  pageCount: number;
}

export type AppRoute =
  | 'home'
  | 'shop'
  | 'library'
  | 'editor'
  | 'saved'
  | 'settings';
