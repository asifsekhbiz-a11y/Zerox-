import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  CreditCard,
  Crop,
  FileDown,
  FileText,
  FolderOpen,
  Grid2x2,
  Home as HomeIcon,
  Layers,
  LayoutGrid,
  Plus,
  Printer,
  Redo2,
  Settings,
  ShieldCheck,
  Undo2,
  Upload,
  UserSquare2,
  CheckCircle2,
} from 'lucide-react';
import {
  AppRoute,
  CanvasItem,
  DocumentCategory,
  DocumentSizePreset,
  LayoutPresetId,
  PaperConfig,
  PaperSizeId,
  XeroxDocument,
} from './types/xerox';
import {
  DEFAULT_PAPER_CONFIG,
  PAPER_SIZES,
  STANDARD_DOCUMENT_PRESETS,
  fitPresetWithoutStretch,
} from './modules/DocumentSizeLibrary';
import { PrivacyManager } from './modules/PrivacyManager';
import { ImageProcessor } from './modules/ImageProcessor';
import { LayoutEngine } from './modules/LayoutEngine';
import { CopyManager } from './modules/CopyManager';
import { PDFExporter } from './modules/PDFExporter';
import { ProjectManager } from './modules/ProjectManager';
import { UploadManager, createXeroxDocumentFromBlob } from './modules/UploadManager';
import { CropEditor } from './modules/CropEditor';
import { A4CanvasEditor } from './modules/A4CanvasEditor';
import { PrintManager } from './modules/PrintManager';
import { DocumentInspectorPanel } from './components/DocumentInspectorPanel';
import { XeroxShopMode } from './components/XeroxShopMode';
import { DocumentLibraryView } from './components/DocumentLibraryView';
import { SavedLayoutsView } from './components/SavedLayoutsView';
import { SettingsPrivacyView } from './components/SettingsPrivacyView';

interface CanvasHistorySnapshot {
  items: CanvasItem[];
  pageCount: number;
}

const LAYOUT_PRESETS: Array<{ id: LayoutPresetId; label: string; hint: string }> = [
  { id: 'single_copy', label: 'Single Copy', hint: '1 centered' },
  { id: 'two_horizontal', label: '2 Copies (H)', hint: 'Side by side' },
  { id: 'two_vertical', label: '2 Copies (V)', hint: 'Stacked' },
  { id: 'four_grid', label: '4 Copies Grid', hint: '2 × 2 on A4' },
  { id: 'front_back_horizontal', label: 'Front + Back (H)', hint: 'Side by side' },
  { id: 'front_back_vertical', label: 'Front + Back (V)', hint: 'Stacked' },
  { id: 'multi_documents', label: 'Multi Docs', hint: 'Pack all docs' },
  { id: 'passport_sheet', label: 'Photo Sheet', hint: '8 photos grid' },
];

export default function App() {
  const [route, setRoute] = useState<AppRoute>('home');
  const [documents, setDocuments] = useState<XeroxDocument[]>([]);
  const [presets, setPresets] = useState<DocumentSizePreset[]>(STANDARD_DOCUMENT_PRESETS);
  const [paper, setPaper] = useState<PaperConfig>(DEFAULT_PAPER_CONFIG);
  const [canvasItems, setCanvasItems] = useState<CanvasItem[]>([]);
  const [pageCount, setPageCount] = useState<number>(1);
  const [activePage, setActivePage] = useState<number>(0);
  const [selectedItemId, setSelectedItemId] = useState<string | null>(null);

  const [canvasUndo, setCanvasUndo] = useState<CanvasHistorySnapshot[]>([]);
  const [canvasRedo, setCanvasRedo] = useState<CanvasHistorySnapshot[]>([]);

  const [croppingDocId, setCroppingDocId] = useState<string | null>(null);
  const [isPrintOpen, setIsPrintOpen] = useState<boolean>(false);
  const [layoutWarnings, setLayoutWarnings] = useState<string[]>([]);
  const [globalError, setGlobalError] = useState<string | null>(null);
  const [globalNotice, setGlobalNotice] = useState<string | null>(null);
  const [isExportingPdf, setIsExportingPdf] = useState<boolean>(false);

  const [projectId, setProjectId] = useState<string>(
    () => `proj_${Date.now().toString(36)}`
  );
  const [projectName, setProjectName] = useState<string>('Untitled Xerox Sheet');
  const [mobileEditorTab, setMobileEditorTab] = useState<
    'canvas' | 'docs' | 'presets' | 'inspector'
  >('canvas');

  // Cleanup all tracked Blob URLs on unmount
  useEffect(() => {
    return () => {
      PrivacyManager.revokeAllUrls();
    };
  }, []);

  const pushCanvasHistory = useCallback(
    (prevItems: CanvasItem[], prevPageCount: number) => {
      setCanvasUndo((stack) => [
        ...stack.slice(-19),
        { items: prevItems, pageCount: prevPageCount },
      ]);
      setCanvasRedo([]);
    },
    []
  );

  const handleCanvasUndo = () => {
    if (canvasUndo.length === 0) return;
    const prev = canvasUndo[canvasUndo.length - 1];
    setCanvasRedo((r) => [...r, { items: canvasItems, pageCount }]);
    setCanvasUndo((u) => u.slice(0, -1));
    setCanvasItems(prev.items);
    setPageCount(prev.pageCount);
    setActivePage((p) => Math.min(p, prev.pageCount - 1));
  };

  const handleCanvasRedo = () => {
    if (canvasRedo.length === 0) return;
    const next = canvasRedo[canvasRedo.length - 1];
    setCanvasUndo((u) => [...u, { items: canvasItems, pageCount }]);
    setCanvasRedo((r) => r.slice(0, -1));
    setCanvasItems(next.items);
    setPageCount(next.pageCount);
    setActivePage((p) => Math.min(p, next.pageCount - 1));
  };

  const applyLayout = useCallback(
    (
      presetId: LayoutPresetId,
      docsToLayout: XeroxDocument[],
      copyCount?: number,
      spacingMm?: number
    ) => {
      if (docsToLayout.length === 0) return;
      pushCanvasHistory(canvasItems, pageCount);
      const res = LayoutEngine.generateLayout(presetId, docsToLayout, paper, {
        copyCount,
        spacingMm,
      });
      setCanvasItems(res.items);
      setPageCount(res.pageCount);
      setActivePage(0);
      setSelectedItemId(res.items[0]?.id ?? null);
      setLayoutWarnings(res.warnings);
    },
    [canvasItems, pageCount, paper, pushCanvasHistory]
  );

  const handleDocumentsAdded = (
    newDocs: XeroxDocument[],
    autoPreset?: LayoutPresetId
  ) => {
    setGlobalError(null);
    const nextDocs = [...documents, ...newDocs];
    setDocuments(nextDocs);

    if (autoPreset) {
      applyLayout(autoPreset, nextDocs);
    } else if (canvasItems.length === 0) {
      const presetToUse: LayoutPresetId =
        nextDocs.length === 2 ? 'front_back_horizontal' : 'single_copy';
      applyLayout(presetToUse, nextDocs);
    } else {
      // Place newly added documents onto active page cleanly without erasing existing layout
      pushCanvasHistory(canvasItems, pageCount);
      let cursorX = paper.marginMm;
      let cursorY = paper.marginMm + 10 * newDocs.length;
      const maxZ = canvasItems.reduce((acc, it) => Math.max(acc, it.zIndex), 0);
      const addedItems: CanvasItem[] = newDocs.map((d, idx) => {
        const item: CanvasItem = {
          id: `item_${Date.now().toString(36)}_${idx}_${Math.random()
            .toString(36)
            .slice(2, 6)}`,
          documentId: d.id,
          pageIndex: activePage,
          label: d.name,
          xMm: Number(cursorX.toFixed(2)),
          yMm: Number(
            Math.min(
              paper.heightMm - paper.marginMm - d.physicalHeightMm,
              cursorY + idx * 8
            ).toFixed(2)
          ),
          widthMm: d.physicalWidthMm,
          heightMm: d.physicalHeightMm,
          rotationDeg: 0,
          lockAspectRatio: d.lockAspectRatio,
          locked: false,
          zIndex: maxZ + idx + 1,
        };
        cursorX = Math.min(paper.widthMm - paper.marginMm - d.physicalWidthMm, cursorX + 10);
        return item;
      });
      setCanvasItems((prev) => [...prev, ...addedItems]);
      setSelectedItemId(addedItems[0]?.id ?? null);
    }

    setGlobalNotice(`Added ${newDocs.length} ${newDocs.length === 1 ? 'document' : 'documents'} locally.`);
    setTimeout(() => setGlobalNotice(null), 3500);
  };

  const handleUpdateDocument = (updatedDoc: XeroxDocument) => {
    setDocuments((prev) =>
      prev.map((d) => (d.id === updatedDoc.id ? updatedDoc : d))
    );
    setCanvasItems((prev) =>
      CopyManager.syncItemsAfterDocumentEdit(prev, updatedDoc)
    );
  };

  const handleApplyCrop = (updatedDoc: XeroxDocument) => {
    handleUpdateDocument(updatedDoc);
    setCroppingDocId(null);
    setGlobalNotice(`Applied crop & edits to "${updatedDoc.name}". A4 sheet and PDF updated.`);
    setTimeout(() => setGlobalNotice(null), 3500);
  };

  const handleReplaceDocument = (docId: string, updatedDoc: XeroxDocument) => {
    setDocuments((prev) => prev.map((d) => (d.id === docId ? updatedDoc : d)));
    setCanvasItems((prev) =>
      CopyManager.syncItemsAfterDocumentEdit(prev, updatedDoc)
    );
  };

  const handleDeleteDocument = (docId: string) => {
    const target = documents.find((d) => d.id === docId);
    if (target) {
      PrivacyManager.revokeUrl(target.originalImageUrl);
      PrivacyManager.revokeUrl(target.editedImageUrl);
    }
    setDocuments((prev) => prev.filter((d) => d.id !== docId));
    pushCanvasHistory(canvasItems, pageCount);
    setCanvasItems((prev) => prev.filter((it) => it.documentId !== docId));
    if (
      selectedItemId &&
      canvasItems.find((it) => it.id === selectedItemId)?.documentId === docId
    ) {
      setSelectedItemId(null);
    }
  };

  const handleRotateDocument = async (docId: string) => {
    const doc = documents.find((d) => d.id === docId);
    if (!doc) return;
    const nextRot = (doc.rotation + 90) % 360;
    try {
      const res = await ImageProcessor.processDocumentImage(doc.originalBlob, {
        cropCoordinates: doc.cropCoordinates,
        perspectiveCorners: doc.perspectiveCorners,
        usePerspective: doc.usePerspective,
        rotation: nextRot,
        fineAngle: doc.fineAngle,
        brightness: doc.brightness,
        contrast: doc.contrast,
        filterMode: doc.filterMode,
      });

      const updated: XeroxDocument = {
        ...doc,
        rotation: nextRot,
        editedBlob: res.blob,
        editedImageUrl: res.url,
        editedWidthPx: res.widthPx,
        editedHeightPx: res.heightPx,
        physicalWidthMm: doc.physicalHeightMm,
        physicalHeightMm: doc.physicalWidthMm,
        updatedAt: Date.now(),
      };
      handleUpdateDocument(updated);
    } catch (err) {
      setGlobalError(
        err instanceof Error ? err.message : 'Unable to rotate document.'
      );
    }
  };

  const handleToggleSide = (
    docId: string,
    side: 'front' | 'back' | 'single'
  ) => {
    setDocuments((prev) =>
      prev.map((d) => (d.id === docId ? { ...d, side } : d))
    );
  };

  const handleUpdateCanvasItem = (updated: CanvasItem) => {
    setCanvasItems((prev) =>
      prev.map((it) => (it.id === updated.id ? updated : it))
    );
  };

  const handleDeleteCanvasItem = (itemId: string) => {
    pushCanvasHistory(canvasItems, pageCount);
    setCanvasItems((prev) => prev.filter((it) => it.id !== itemId));
    if (selectedItemId === itemId) setSelectedItemId(null);
  };

  const handleDuplicateCanvasItem = (item: CanvasItem) => {
    pushCanvasHistory(canvasItems, pageCount);
    const copy = CopyManager.duplicateItem(item, canvasItems, paper);
    setCanvasItems((prev) => [...prev, copy]);
    setSelectedItemId(copy.id);
  };

  const handleBringForward = (itemId: string) => {
    const maxZ = canvasItems.reduce((acc, it) => Math.max(acc, it.zIndex), 0);
    setCanvasItems((prev) =>
      prev.map((it) => (it.id === itemId ? { ...it, zIndex: maxZ + 1 } : it))
    );
  };

  const handleSendBackward = (itemId: string) => {
    setCanvasItems((prev) =>
      prev.map((it) =>
        it.id === itemId ? { ...it, zIndex: Math.max(0, it.zIndex - 1) } : it
      )
    );
  };

  const handleAddDocToSheet = (doc: XeroxDocument) => {
    pushCanvasHistory(canvasItems, pageCount);
    const maxZ = canvasItems.reduce((acc, it) => Math.max(acc, it.zIndex), 0);
    const item: CanvasItem = {
      id: `item_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      documentId: doc.id,
      pageIndex: activePage,
      label: doc.name,
      xMm: Number(Math.max(paper.marginMm, (paper.widthMm - doc.physicalWidthMm) / 2).toFixed(2)),
      yMm: paper.marginMm,
      widthMm: doc.physicalWidthMm,
      heightMm: doc.physicalHeightMm,
      rotationDeg: 0,
      lockAspectRatio: doc.lockAspectRatio,
      locked: false,
      zIndex: maxZ + 1,
    };
    setCanvasItems((prev) => [...prev, item]);
    setSelectedItemId(item.id);
  };

  const handleExportPdf = async () => {
    setGlobalError(null);
    if (canvasItems.length === 0) {
      setGlobalError('Place at least one document on the A4 sheet before exporting PDF.');
      return;
    }
    setIsExportingPdf(true);
    try {
      const pdfBlob = await PDFExporter.generatePdf({
        paper,
        pageCount,
        items: canvasItems,
        documents,
      });
      const safeName =
        projectName.replace(/[^a-zA-Z0-9_-]+/g, '_').toLowerCase() ||
        'smart_xerox_sheet';
      PDFExporter.triggerDownload(pdfBlob, `${safeName}.pdf`);
      setGlobalNotice('Exported print-ready PDF with latest cropped documents.');
      setTimeout(() => setGlobalNotice(null), 3500);
    } catch (err) {
      setGlobalError(
        err instanceof Error ? err.message : 'Failed to generate PDF.'
      );
    } finally {
      setIsExportingPdf(false);
    }
  };

  const handleClearAllData = async (includeSavedStorage: boolean) => {
    PrivacyManager.revokeAllUrls();
    setDocuments([]);
    setCanvasItems([]);
    setPageCount(1);
    setActivePage(0);
    setSelectedItemId(null);
    setCanvasUndo([]);
    setCanvasRedo([]);
    setLayoutWarnings([]);
    setProjectId(`proj_${Date.now().toString(36)}`);
    setProjectName('Untitled Xerox Sheet');
    if (includeSavedStorage) {
      try {
        await ProjectManager.clearAllSavedProjects();
      } catch {
        // Ignore if IndexedDB unsupported
      }
    }
  };

  const handleQuickJob = (
    category: DocumentCategory,
    presetLayout: LayoutPresetId,
    copyCount?: number,
    spacingMm?: number
  ) => {
    const presetDef = presets.find((p) => p.category === category);
    const updatedDocs = documents.map((d) => {
      if (!presetDef) return d;
      const fitted = fitPresetWithoutStretch(
        presetDef.widthMm,
        presetDef.heightMm,
        d.editedWidthPx,
        d.editedHeightPx
      );
      return {
        ...d,
        category,
        presetId: presetDef.id,
        physicalWidthMm: fitted.widthMm,
        physicalHeightMm: fitted.heightMm,
      };
    });
    setDocuments(updatedDocs);
    if (updatedDocs.length > 0) {
      applyLayout(presetLayout, updatedDocs, copyCount, spacingMm);
    }
  };

  const selectedItem = useMemo(
    () => canvasItems.find((it) => it.id === selectedItemId) ?? null,
    [canvasItems, selectedItemId]
  );

  const selectedDocument = useMemo(
    () =>
      selectedItem
        ? documents.find((d) => d.id === selectedItem.documentId) ?? null
        : null,
    [documents, selectedItem]
  );

  const croppingDocument = useMemo(
    () => documents.find((d) => d.id === croppingDocId) ?? null,
    [documents, croppingDocId]
  );

  const navItems: Array<{ id: AppRoute; label: string }> = [
    { id: 'home', label: 'Home' },
    { id: 'shop', label: 'Xerox Shop' },
    { id: 'library', label: 'Documents' },
    { id: 'editor', label: 'A4 Editor' },
    { id: 'saved', label: 'Saved' },
    { id: 'settings', label: 'Settings' },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-[#f7f7f5] text-slate-900 overflow-x-hidden">
      {/* Desktop Top Bar — Strictly 3-Zone Contract */}
      <header className="no-print sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-slate-200 px-4 sm:px-6 h-14 flex items-center justify-between gap-8">
        {/* Zone 1: Brand Wordmark */}
        <button
          type="button"
          onClick={() => setRoute('home')}
          className="font-display text-base sm:text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 text-left"
        >
          Smart Xerox Studio
        </button>

        {/* Zone 2: Desktop Single-Line Navigation Links */}
        <nav
          aria-label="Primary navigation"
          className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600"
        >
          {navItems.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setRoute(item.id)}
              className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors ${
                route === item.id
                  ? 'border-blue-700 text-slate-900 font-semibold'
                  : 'border-transparent hover:text-slate-900 hover:border-slate-300'
              }`}
            >
              {item.label}
            </button>
          ))}
        </nav>

        {/* Zone 3: Single Primary Action */}
        <div className="flex items-center shrink-0">
          {canvasItems.length > 0 ? (
            <button
              type="button"
              onClick={() => void handleExportPdf()}
              disabled={isExportingPdf}
              className="min-h-[38px] px-4 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 disabled:opacity-60"
            >
              <FileDown className="w-4 h-4" />
              <span>{isExportingPdf ? 'Exporting...' : 'Export PDF'}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setRoute('editor')}
              className="min-h-[38px] px-4 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold whitespace-nowrap shrink-0"
            >
              Start New Xerox
            </button>
          )}
        </div>
      </header>

      {/* Global Feedback Strip (only shown on real events) */}
      {(globalError || globalNotice) && (
        <div className="no-print px-4 sm:px-6 pt-3">
          {globalError && (
            <div
              role="alert"
              className="max-w-7xl mx-auto rounded-xl bg-red-50 border border-red-200 px-4 py-2.5 text-xs text-red-900 flex items-center justify-between gap-3"
            >
              <div className="flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
                <span>{globalError}</span>
              </div>
              <button
                type="button"
                onClick={() => setGlobalError(null)}
                className="text-red-700 font-medium"
              >
                Dismiss
              </button>
            </div>
          )}
          {globalNotice && (
            <div className="max-w-7xl mx-auto rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-2.5 text-xs text-emerald-900 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>{globalNotice}</span>
            </div>
          )}
        </div>
      )}

      {/* Main Content Area (padded bottom on mobile for fixed tab bar) */}
      <main className="no-print flex-1 pb-20 md:pb-6">
        {route === 'home' && (
          <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-10 space-y-10">
            {/* Hero + Immediate Upload Split */}
            <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
              <div className="lg:col-span-6 space-y-5">
                <p className="text-xs font-medium text-blue-700">
                  Privacy-first digital print prepress · Local browser engine
                </p>
                <h1 className="text-3xl sm:text-4xl lg:text-5xl font-bold text-slate-900 tracking-tight leading-[1.12] [text-wrap:balance]">
                  Turn phone document photos into exact millimetre A4 prints.
                </h1>
                <p className="text-sm sm:text-base text-slate-600 leading-relaxed max-w-xl">
                  Crop Aadhaar, PAN, Voter ID, Driving Licence, certificates, and passport photos with pixel-level perspective correction, arrange front and back on A4, and export crisp PDF files without uploading sensitive records to any server.
                </p>

                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <button
                    type="button"
                    onClick={() => setRoute('editor')}
                    className="min-h-[48px] px-6 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold flex items-center gap-2"
                  >
                    <span>Start New Xerox</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setRoute('shop')}
                    className="min-h-[48px] px-5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-900 text-sm font-medium"
                  >
                    Xerox Shop Mode
                  </button>
                </div>

                <div className="pt-2 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-slate-500">
                  <span className="inline-flex items-center gap-1.5 text-emerald-700 font-medium">
                    <ShieldCheck className="w-4 h-4" />
                    Zero cloud uploads
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>85.6 × 53.98 mm ISO ID-1 precision</span>
                  <span aria-hidden="true">·</span>
                  <span>Up to 300+ DPI PDF output</span>
                </div>
              </div>

              <div className="lg:col-span-6">
                <UploadManager
                  documents={documents}
                  onDocumentsAdded={(newDocs) => {
                    handleDocumentsAdded(newDocs);
                    setRoute('editor');
                  }}
                  onReplaceDocument={handleReplaceDocument}
                  onDeleteDocument={handleDeleteDocument}
                  onRotateDocument={(id) => void handleRotateDocument(id)}
                  onOpenCrop={(id) => setCroppingDocId(id)}
                  onToggleSide={handleToggleSide}
                />
              </div>
            </section>

            {/* Quick Xerox Workflows */}
            <section className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-semibold text-slate-900">
                  Quick Document Workflows
                </h2>
                <button
                  type="button"
                  onClick={() => setRoute('library')}
                  className="text-xs font-medium text-blue-700 hover:text-blue-800"
                >
                  Browse all mm presets
                </button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                {(
                  [
                    {
                      title: 'Aadhaar Xerox',
                      detail: '85.6 × 54.0 mm · Front + Back',
                      icon: CreditCard,
                      action: () => {
                        handleQuickJob('aadhaar', 'front_back_horizontal');
                        setRoute('shop');
                      },
                    },
                    {
                      title: 'PAN Card Xerox',
                      detail: '85.6 × 54.0 mm · Standard card',
                      icon: CreditCard,
                      action: () => {
                        handleQuickJob('pan', 'front_back_horizontal');
                        setRoute('shop');
                      },
                    },
                    {
                      title: 'Voter ID Xerox',
                      detail: 'EPIC Front & Back on A4',
                      icon: CreditCard,
                      action: () => {
                        handleQuickJob('voter_id', 'front_back_horizontal');
                        setRoute('shop');
                      },
                    },
                    {
                      title: 'Passport Photo',
                      detail: '35 × 45 mm · 8-up photo sheet',
                      icon: UserSquare2,
                      action: () => {
                        handleQuickJob('passport_photo', 'passport_sheet', 8, 5);
                        setRoute('shop');
                      },
                    },
                    {
                      title: 'Upload Documents',
                      detail: 'Gallery, Camera, or PDF',
                      icon: Upload,
                      action: () => setRoute('library'),
                    },
                    {
                      title: 'A4 Document Layout',
                      detail: 'Full millimetre studio editor',
                      icon: LayoutGrid,
                      action: () => setRoute('editor'),
                    },
                  ] as const
                ).map((card) => {
                  const Icon = card.icon;
                  return (
                    <button
                      key={card.title}
                      type="button"
                      onClick={card.action}
                      className="rounded-xl border border-slate-200 bg-white hover:border-blue-600 hover:bg-blue-50/30 p-4 text-left transition-all flex flex-col justify-between min-h-[112px]"
                    >
                      <div className="w-9 h-9 rounded-lg bg-slate-100 text-slate-800 flex items-center justify-center">
                        <Icon className="w-4 h-4" />
                      </div>
                      <div className="mt-3">
                        <p className="text-sm font-semibold text-slate-900">
                          {card.title}
                        </p>
                        <p className="text-[11px] text-slate-500 mt-0.5">
                          {card.detail}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>
          </div>
        )}

        {route === 'shop' && (
          <XeroxShopMode
            documents={documents}
            canvasItems={canvasItems}
            paper={paper}
            pageCount={pageCount}
            onDocumentsAdded={handleDocumentsAdded}
            onReplaceDocument={handleReplaceDocument}
            onDeleteDocument={handleDeleteDocument}
            onRotateDocument={(id) => void handleRotateDocument(id)}
            onOpenCrop={(id) => setCroppingDocId(id)}
            onToggleSide={handleToggleSide}
            onApplyQuickJob={handleQuickJob}
            onExportPdf={() => void handleExportPdf()}
            onOpenPrint={() => setIsPrintOpen(true)}
            onGoToEditor={() => setRoute('editor')}
          />
        )}

        {route === 'library' && (
          <DocumentLibraryView
            presets={presets}
            documents={documents}
            onUpdatePreset={(updatedPreset) =>
              setPresets((prev) =>
                prev.map((p) => (p.id === updatedPreset.id ? updatedPreset : p))
              )
            }
            onDocumentsAdded={(docs) => handleDocumentsAdded(docs)}
            onReplaceDocument={handleReplaceDocument}
            onDeleteDocument={handleDeleteDocument}
            onRotateDocument={(id) => void handleRotateDocument(id)}
            onOpenCrop={(id) => setCroppingDocId(id)}
            onToggleSide={handleToggleSide}
            onPlaceDocOnA4={(doc, preset) => {
              const fitted = fitPresetWithoutStretch(
                preset.widthMm,
                preset.heightMm,
                doc.editedWidthPx,
                doc.editedHeightPx
              );
              const updatedDoc: XeroxDocument = {
                ...doc,
                category: preset.category,
                presetId: preset.id,
                physicalWidthMm: fitted.widthMm,
                physicalHeightMm: fitted.heightMm,
              };
              handleUpdateDocument(updatedDoc);
              handleAddDocToSheet(updatedDoc);
              setRoute('editor');
            }}
          />
        )}

        {route === 'editor' && (
          <div className="flex flex-col h-[calc(100vh-3.5rem-3.5rem)] md:h-[calc(100vh-3.5rem)] min-h-[540px]">
            {/* Studio Secondary Toolbar */}
            <div className="bg-white border-b border-slate-200 px-3 sm:px-4 py-2 flex flex-wrap items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-1.5 overflow-x-auto">
                <button
                  type="button"
                  onClick={handleCanvasUndo}
                  disabled={canvasUndo.length === 0}
                  title="Undo layout change"
                  className="min-h-[36px] px-2.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-medium text-slate-700 flex items-center gap-1 disabled:opacity-40 whitespace-nowrap"
                >
                  <Undo2 className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Undo</span>
                </button>
                <button
                  type="button"
                  onClick={handleCanvasRedo}
                  disabled={canvasRedo.length === 0}
                  title="Redo layout change"
                  className="min-h-[36px] px-2.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-medium text-slate-700 flex items-center gap-1 disabled:opacity-40 whitespace-nowrap"
                >
                  <Redo2 className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Redo</span>
                </button>

                <div className="w-px h-5 bg-slate-200 mx-1" />

                <select
                  aria-label="Paper format"
                  value={paper.id}
                  onChange={(e) => {
                    const def = PAPER_SIZES.find((p) => p.id === e.target.value);
                    if (def) {
                      setPaper((prev) => ({
                        ...prev,
                        id: def.id as PaperSizeId,
                        name: def.name,
                        widthMm: def.widthMm,
                        heightMm: def.heightMm,
                      }));
                    }
                  }}
                  className="h-9 rounded-lg border border-slate-300 bg-white px-2 text-xs font-medium text-slate-800"
                >
                  {PAPER_SIZES.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>

                <button
                  type="button"
                  onClick={() =>
                    setPaper((p) => ({ ...p, showGrid: !p.showGrid }))
                  }
                  className={`min-h-[36px] px-2.5 rounded-lg border text-xs font-medium whitespace-nowrap ${
                    paper.showGrid
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-white text-slate-700 border-slate-200'
                  }`}
                >
                  Grid
                </button>

                <button
                  type="button"
                  onClick={() =>
                    setPaper((p) => ({ ...p, showRulers: !p.showRulers }))
                  }
                  className={`min-h-[36px] px-2.5 rounded-lg border text-xs font-medium whitespace-nowrap ${
                    paper.showRulers
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-white text-slate-700 border-slate-200'
                  }`}
                >
                  Rulers
                </button>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setIsPrintOpen(true)}
                  disabled={canvasItems.length === 0}
                  className="min-h-[36px] px-3 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-medium text-slate-800 flex items-center gap-1.5 disabled:opacity-40 whitespace-nowrap"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Print</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleExportPdf()}
                  disabled={canvasItems.length === 0 || isExportingPdf}
                  className="min-h-[36px] px-3.5 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold flex items-center gap-1.5 disabled:opacity-40 whitespace-nowrap"
                >
                  <FileDown className="w-3.5 h-3.5" />
                  <span>{isExportingPdf ? 'Building PDF...' : 'Download PDF'}</span>
                </button>
              </div>
            </div>

            {/* Mobile Editor Section Switcher */}
            <div className="lg:hidden bg-white border-b border-slate-200 px-3 py-1.5 grid grid-cols-4 gap-1 shrink-0">
              {(
                [
                  { id: 'canvas', label: 'A4 Sheet' },
                  { id: 'docs', label: `Docs (${documents.length})` },
                  { id: 'presets', label: 'Presets' },
                  { id: 'inspector', label: 'Edit Item' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setMobileEditorTab(tab.id)}
                  className={`min-h-[36px] rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                    mobileEditorTab === tab.id
                      ? 'bg-blue-700 text-white'
                      : 'bg-slate-100 text-slate-700'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {/* Layout Warnings Banner */}
            {layoutWarnings.length > 0 && (
              <div className="bg-amber-50 border-b border-amber-200 px-4 py-2 text-xs text-amber-900 flex items-center justify-between gap-2 shrink-0">
                <span>{layoutWarnings.join(' ')}</span>
                <button
                  type="button"
                  onClick={() => setLayoutWarnings([])}
                  className="text-amber-800 font-medium shrink-0"
                >
                  Hide
                </button>
              </div>
            )}

            {/* 3-Column Studio Body */}
            <div className="flex-1 min-h-0 flex overflow-hidden">
              {/* Left Rail: Thumbnails & Layout Presets */}
              <aside
                className={`${
                  mobileEditorTab === 'docs' || mobileEditorTab === 'presets'
                    ? 'flex w-full lg:w-72'
                    : 'hidden lg:flex lg:w-72'
                } flex-col border-r border-slate-200 bg-white overflow-y-auto shrink-0`}
              >
                {/* Documents Panel */}
                <div
                  className={`p-3.5 space-y-3 border-b border-slate-200 ${
                    mobileEditorTab === 'presets' ? 'hidden lg:block' : ''
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <h2 className="text-xs font-semibold text-slate-900">
                      Documents ({documents.length})
                    </h2>
                    <button
                      type="button"
                      onClick={() => setRoute('library')}
                      className="text-xs font-medium text-blue-700 hover:text-blue-800 flex items-center gap-1"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Upload</span>
                    </button>
                  </div>

                  {documents.length === 0 ? (
                    <div className="p-2">
                      <UploadManager
                        documents={documents}
                        compact
                        onDocumentsAdded={(docs) => handleDocumentsAdded(docs)}
                        onReplaceDocument={handleReplaceDocument}
                        onDeleteDocument={handleDeleteDocument}
                        onRotateDocument={(id) => void handleRotateDocument(id)}
                        onOpenCrop={(id) => setCroppingDocId(id)}
                        onToggleSide={handleToggleSide}
                      />
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {documents.map((doc) => (
                        <div
                          key={doc.id}
                          className="rounded-lg border border-slate-200 p-2 flex items-center gap-2.5 bg-slate-50/50"
                        >
                          <img
                            src={doc.editedImageUrl}
                            alt={doc.name}
                            className="w-12 h-9 object-contain rounded border border-slate-200 bg-white shrink-0"
                          />
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-medium text-slate-900 truncate">
                              {doc.name}
                            </p>
                            <p className="text-[10px] font-mono-num text-slate-500">
                              {doc.physicalWidthMm.toFixed(1)}×{doc.physicalHeightMm.toFixed(1)} mm · {doc.side}
                            </p>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => setCroppingDocId(doc.id)}
                              title="Crop & Edit"
                              aria-label={`Crop ${doc.name}`}
                              className="min-w-[32px] min-h-[32px] rounded border border-slate-200 bg-white hover:bg-blue-50 text-blue-700 flex items-center justify-center"
                            >
                              <Crop className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                handleAddDocToSheet(doc);
                                setMobileEditorTab('canvas');
                              }}
                              title="Place copy on active page"
                              aria-label={`Add ${doc.name} to sheet`}
                              className="min-w-[32px] min-h-[32px] rounded border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 flex items-center justify-center"
                            >
                              <Plus className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}

                      <label className="mt-2 w-full min-h-[38px] rounded-lg border border-dashed border-slate-300 hover:border-blue-600 text-xs font-medium text-slate-600 hover:text-blue-700 flex items-center justify-center gap-1.5 cursor-pointer">
                        <FolderOpen className="w-3.5 h-3.5" />
                        <span>Add More Files</span>
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp,application/pdf,.jpg,.jpeg,.png,.webp,.pdf"
                          multiple
                          className="hidden"
                          onChange={async (e) => {
                            if (!e.target.files) return;
                            const files = Array.from(e.target.files);
                            e.target.value = '';
                            const added: XeroxDocument[] = [];
                            try {
                              for (const file of files) {
                                if (
                                  !/\.(jpe?g|png|webp)$/i.test(file.name) &&
                                  !file.type.startsWith('image/')
                                ) {
                                  setRoute('library');
                                  return;
                                }
                                const side =
                                  documents.length + added.length === 1
                                    ? 'back'
                                    : 'single';
                                const doc = await createXeroxDocumentFromBlob(
                                  file,
                                  file.name.replace(/\.[^/.]+$/, '') || 'Document',
                                  'aadhaar',
                                  side
                                );
                                added.push(doc);
                              }
                              if (added.length > 0) handleDocumentsAdded(added);
                            } catch (err) {
                              setGlobalError(
                                err instanceof Error
                                  ? err.message
                                  : 'Failed to import image file.'
                              );
                            }
                          }}
                        />
                      </label>
                    </div>
                  )}
                </div>

                {/* One-Click Xerox Layout Presets */}
                <div
                  className={`p-3.5 space-y-2.5 ${
                    mobileEditorTab === 'docs' ? 'hidden lg:block' : ''
                  }`}
                >
                  <h2 className="text-xs font-semibold text-slate-900">
                    Xerox Layout Presets
                  </h2>
                  <div className="grid grid-cols-2 gap-1.5">
                    {LAYOUT_PRESETS.map((lp) => (
                      <button
                        key={lp.id}
                        type="button"
                        disabled={documents.length === 0}
                        onClick={() => {
                          applyLayout(
                            lp.id,
                            documents,
                            lp.id === 'passport_sheet' ? 8 : undefined,
                            6
                          );
                          setMobileEditorTab('canvas');
                        }}
                        className="text-left rounded-lg border border-slate-200 hover:border-blue-600 hover:bg-blue-50/50 p-2 transition-colors disabled:opacity-40"
                      >
                        <p className="text-[11px] font-semibold text-slate-900 leading-tight">
                          {lp.label}
                        </p>
                        <p className="text-[10px] text-slate-500 mt-0.5">
                          {lp.hint}
                        </p>
                      </button>
                    ))}
                  </div>
                </div>
              </aside>

              {/* Center Interactive A4 Canvas */}
              <section
                className={`${
                  mobileEditorTab === 'canvas' ? 'flex' : 'hidden lg:flex'
                } flex-1 min-w-0 flex-col`}
              >
                <A4CanvasEditor
                  paper={paper}
                  pageCount={pageCount}
                  activePage={activePage}
                  items={canvasItems}
                  documents={documents}
                  selectedItemId={selectedItemId}
                  onSelectItem={(id) => {
                    setSelectedItemId(id);
                  }}
                  onUpdateItem={handleUpdateCanvasItem}
                  onPageChange={setActivePage}
                  onAddPage={() => {
                    pushCanvasHistory(canvasItems, pageCount);
                    const next = pageCount + 1;
                    setPageCount(next);
                    setActivePage(next - 1);
                  }}
                  onDeletePage={(pIdx) => {
                    if (pageCount <= 1) return;
                    pushCanvasHistory(canvasItems, pageCount);
                    const nextItems = canvasItems
                      .filter((it) => it.pageIndex !== pIdx)
                      .map((it) =>
                        it.pageIndex > pIdx
                          ? { ...it, pageIndex: it.pageIndex - 1 }
                          : it
                      );
                    setCanvasItems(nextItems);
                    const nextCount = pageCount - 1;
                    setPageCount(nextCount);
                    setActivePage(Math.min(pIdx, nextCount - 1));
                  }}
                  onOpenCropForDoc={(docId) => setCroppingDocId(docId)}
                />
              </section>

              {/* Right Rail: Document Editing Inspector */}
              <aside
                className={`${
                  mobileEditorTab === 'inspector'
                    ? 'flex w-full lg:w-80'
                    : 'hidden lg:flex lg:w-80'
                } flex-col border-l border-slate-200 bg-white overflow-y-auto shrink-0`}
              >
                <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
                  <h2 className="text-xs font-semibold text-slate-900">
                    Document Inspector
                  </h2>
                  {selectedItem && (
                    <span className="text-[11px] font-mono-num text-slate-500">
                      Page {selectedItem.pageIndex + 1}
                    </span>
                  )}
                </div>

                <DocumentInspectorPanel
                  selectedItem={selectedItem}
                  selectedDocument={selectedDocument}
                  paper={paper}
                  onUpdateItem={handleUpdateCanvasItem}
                  onDeleteItem={handleDeleteCanvasItem}
                  onDuplicateItem={handleDuplicateCanvasItem}
                  onBringForward={handleBringForward}
                  onSendBackward={handleSendBackward}
                  onOpenCrop={(docId) => setCroppingDocId(docId)}
                  onUpdateDocument={handleUpdateDocument}
                  onApplyPresetCopies={(preset, count, spacing) =>
                    applyLayout(
                      preset,
                      selectedDocument ? [selectedDocument] : documents,
                      count,
                      spacing
                    )
                  }
                />
              </aside>
            </div>
          </div>
        )}

        {route === 'saved' && (
          <SavedLayoutsView
            currentProjectId={projectId}
            currentProjectName={projectName}
            documents={documents}
            canvasItems={canvasItems}
            paperConfig={paper}
            pageCount={pageCount}
            onUpdateProjectName={setProjectName}
            onRestoreProject={(data) => {
              PrivacyManager.revokeAllUrls();
              setProjectId(data.id);
              setProjectName(data.name);
              setDocuments(data.documents);
              setCanvasItems(data.canvasItems);
              setPaper(data.paperConfig);
              setPageCount(data.pageCount);
              setActivePage(0);
              setSelectedItemId(data.canvasItems[0]?.id ?? null);
              setRoute('editor');
              setGlobalNotice(`Restored "${data.name}" with cropped images intact.`);
              setTimeout(() => setGlobalNotice(null), 3500);
            }}
          />
        )}

        {route === 'settings' && (
          <SettingsPrivacyView
            paper={paper}
            documentCount={documents.length}
            onUpdatePaper={setPaper}
            onClearAllData={handleClearAllData}
          />
        )}
      </main>

      {/* Fixed Mobile Bottom Navigation Bar (56px height, strictly <15% viewport cap) */}
      <nav
        aria-label="Mobile bottom navigation"
        className="no-print md:hidden fixed bottom-0 left-0 right-0 z-30 bg-white/95 backdrop-blur border-t border-slate-200 pb-safe"
      >
        <div className="grid grid-cols-5 h-14 items-center">
          {(
            [
              { id: 'home', label: 'Home', icon: HomeIcon },
              { id: 'shop', label: 'Shop', icon: Grid2x2 },
              { id: 'library', label: 'Docs', icon: FileText },
              { id: 'editor', label: 'A4', icon: Layers },
              { id: 'settings', label: 'Settings', icon: Settings },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = route === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setRoute(tab.id)}
                className={`h-full flex flex-col items-center justify-center gap-0.5 transition-colors ${
                  active ? 'text-blue-700 font-semibold' : 'text-slate-500'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span className="text-[10px] leading-none">{tab.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Crop & Perspective Modal */}
      {croppingDocument && (
        <CropEditor
          document={croppingDocument}
          onApply={handleApplyCrop}
          onCancel={() => setCroppingDocId(null)}
        />
      )}

      {/* Print Preview & Physical Print Root */}
      <PrintManager
        isOpen={isPrintOpen}
        paper={paper}
        pageCount={pageCount}
        items={canvasItems}
        documents={documents}
        onToggleCalibrationRuler={(enabled) =>
          setPaper((p) => ({ ...p, includeCalibrationRuler: enabled }))
        }
        onClose={() => setIsPrintOpen(false)}
      />
    </div>
  );
}
