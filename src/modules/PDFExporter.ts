import { PDFDocument, StandardFonts, degrees, rgb } from 'pdf-lib';
import { CanvasItem, PaperConfig, XeroxDocument } from '../types/xerox';

const MM_TO_PT = 72 / 25.4;

export interface PdfExportOptions {
  filename?: string;
  pageCount: number;
  paper: PaperConfig;
  items: CanvasItem[];
  documents: XeroxDocument[];
}

/**
 * Detects PNG signature bytes (89 50 4E 47) vs JPEG (FF D8 FF).
 * If another format (e.g. WebP) is passed, re-encodes via Canvas to PNG.
 */
async function getPdfEmbeddableImageBytes(blob: Blob): Promise<{
  bytes: Uint8Array;
  format: 'png' | 'jpg';
}> {
  const buf = await blob.arrayBuffer();
  const u8 = new Uint8Array(buf);

  const isPng =
    u8.length >= 4 &&
    u8[0] === 0x89 &&
    u8[1] === 0x50 &&
    u8[2] === 0x4e &&
    u8[3] === 0x47;
  if (isPng) {
    return { bytes: u8, format: 'png' };
  }

  const isJpg = u8.length >= 3 && u8[0] === 0xff && u8[1] === 0xd8 && u8[2] === 0xff;
  if (isJpg) {
    return { bytes: u8, format: 'jpg' };
  }

  // Fallback rasterize via canvas to PNG
  const tempUrl = URL.createObjectURL(blob);
  try {
    const img = new Image();
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error('Failed to decode edited image for PDF embedding.'));
      img.src = tempUrl;
    });
    const canvas = document.createElement('canvas');
    canvas.width = img.naturalWidth;
    canvas.height = img.naturalHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas context unavailable during PDF image conversion.');
    ctx.drawImage(img, 0, 0);
    const pngBlob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error('Failed to encode PNG for PDF.'))),
        'image/png'
      );
    });
    const pngBuf = await pngBlob.arrayBuffer();
    return { bytes: new Uint8Array(pngBuf), format: 'png' };
  } finally {
    URL.revokeObjectURL(tempUrl);
  }
}

export const PDFExporter = {
  /**
   * Generates a print-ready PDF containing strictly the latest edited images,
   * exact physical page dimensions, exact mm item placement, and optional 50 mm calibration ruler.
   */
  async generatePdf(options: PdfExportOptions): Promise<Blob> {
    const { pageCount, paper, items, documents } = options;

    if (items.length === 0) {
      throw new Error('Cannot export an empty layout. Place at least one document on the page.');
    }

    // Critical Synchronization Step: verify no document is still processing & all edited blobs exist
    const docMap = new Map<string, XeroxDocument>();
    for (const doc of documents) {
      if (doc.processingStatus === 'processing') {
        throw new Error(`Document "${doc.name}" is still processing. Please wait a moment and try again.`);
      }
      if (!doc.editedBlob || doc.editedBlob.size === 0) {
        throw new Error(`Missing edited image data for "${doc.name}".`);
      }
      docMap.set(doc.id, doc);
    }

    const pdfDoc = await PDFDocument.create();
    pdfDoc.setTitle('Smart Xerox Studio Print Sheet');
    pdfDoc.setProducer('Smart Xerox Studio');
    pdfDoc.setCreator('Smart Xerox Studio');

    const pageWidthPt = paper.widthMm * MM_TO_PT;
    const pageHeightPt = paper.heightMm * MM_TO_PT;

    // Cache embedded PDFImage per documentId so duplicate copies share the same binary stream cleanly
    const embeddedImageCache = new Map<string, Awaited<ReturnType<PDFDocument['embedPng']>>>();

    const effectivePageCount = Math.max(
      pageCount,
      items.reduce((maxP, item) => Math.max(maxP, item.pageIndex + 1), 1)
    );

    for (let p = 0; p < effectivePageCount; p++) {
      const page = pdfDoc.addPage([pageWidthPt, pageHeightPt]);
      const pageItems = items
        .filter((it) => it.pageIndex === p)
        .sort((a, b) => a.zIndex - b.zIndex);

      for (const item of pageItems) {
        const doc = docMap.get(item.documentId);
        if (!doc) {
          throw new Error(`Referenced document for "${item.label}" no longer exists.`);
        }

        let pdfImage = embeddedImageCache.get(doc.id);
        if (!pdfImage) {
          // ALWAYS retrieve latest editedBlob — never originalBlob
          const { bytes, format } = await getPdfEmbeddableImageBytes(doc.editedBlob);
          pdfImage =
            format === 'png'
              ? await pdfDoc.embedPng(bytes)
              : await pdfDoc.embedJpg(bytes);
          embeddedImageCache.set(doc.id, pdfImage);
        }

        const wPt = item.widthMm * MM_TO_PT;
        const hPt = item.heightMm * MM_TO_PT;

        // Center in PDF coordinate space (bottom-left origin)
        const cxPt = (item.xMm + item.widthMm / 2) * MM_TO_PT;
        const cyPt = pageHeightPt - (item.yMm + item.heightMm / 2) * MM_TO_PT;

        // Rotate clockwise by item.rotationDeg around visual center
        const rotDeg = item.rotationDeg || 0;
        const phi = (-rotDeg * Math.PI) / 180;
        const dx = wPt / 2;
        const dy = hPt / 2;
        const rx = dx * Math.cos(phi) - dy * Math.sin(phi);
        const ry = dx * Math.sin(phi) + dy * Math.cos(phi);

        page.drawImage(pdfImage, {
          x: cxPt - rx,
          y: cyPt - ry,
          width: wPt,
          height: hPt,
          rotate: degrees(-rotDeg),
        });
      }

      // Optional 50 mm Calibration Ruler on Page 1 bottom margin
      if (p === 0 && paper.includeCalibrationRuler) {
        const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
        const rulerStartX = paper.marginMm * MM_TO_PT;
        const rulerY = 6 * MM_TO_PT;
        const rulerLenPt = 50 * MM_TO_PT;

        page.drawLine({
          start: { x: rulerStartX, y: rulerY },
          end: { x: rulerStartX + rulerLenPt, y: rulerY },
          thickness: 0.75,
          color: rgb(0.15, 0.15, 0.15),
        });

        for (let mm = 0; mm <= 50; mm += 5) {
          const tx = rulerStartX + mm * MM_TO_PT;
          const tickH = mm % 10 === 0 ? 4 * MM_TO_PT : 2 * MM_TO_PT;
          page.drawLine({
            start: { x: tx, y: rulerY },
            end: { x: tx, y: rulerY + tickH },
            thickness: mm % 10 === 0 ? 0.75 : 0.4,
            color: rgb(0.15, 0.15, 0.15),
          });
        }

        page.drawText('50 mm calibration ruler (Print at Actual Size / 100%)', {
          x: rulerStartX + rulerLenPt + 6,
          y: rulerY,
          size: 7,
          font,
          color: rgb(0.25, 0.25, 0.25),
        });
      }
    }

    const pdfBytes = await pdfDoc.save();
    const arrayBuffer = pdfBytes.buffer.slice(
      pdfBytes.byteOffset,
      pdfBytes.byteOffset + pdfBytes.byteLength
    ) as ArrayBuffer;
    return new Blob([arrayBuffer], { type: 'application/pdf' });
  },

  triggerDownload(blob: Blob, filename: string): void {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  },

  downloadDocumentImage(doc: XeroxDocument): void {
    const ext = doc.editedBlob.type === 'image/png' ? 'png' : 'jpg';
    const safeName = doc.name.replace(/[^a-zA-Z0-9_-]+/g, '_').toLowerCase();
    this.triggerDownload(doc.editedBlob, `${safeName}_edited.${ext}`);
  },
};
