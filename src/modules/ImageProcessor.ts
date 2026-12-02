import {
  CropCoordinates,
  FilterMode,
  PerspectiveCorners,
} from '../types/xerox';
import { PerspectiveCorrector } from './PerspectiveCorrector';
import { PrivacyManager } from './PrivacyManager';

export interface ProcessedImageResult {
  blob: Blob;
  url: string;
  widthPx: number;
  heightPx: number;
}

export interface ImageProcessParams {
  cropCoordinates: CropCoordinates;
  perspectiveCorners: PerspectiveCorners | null;
  usePerspective: boolean;
  rotation: number; // 0, 90, 180, 270
  fineAngle: number; // -45..45
  brightness: number; // -100..100
  contrast: number; // -100..100
  filterMode: FilterMode;
}

export const ImageProcessor = {
  /**
   * Decodes any image File/Blob into a normalized, EXIF-oriented HTMLImageElement/canvas.
   */
  async loadImageFromBlob(blob: Blob): Promise<HTMLImageElement> {
    const tempUrl = URL.createObjectURL(blob);
    try {
      const img = new Image();
      img.decoding = 'async';
      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = () =>
          reject(
            new Error(
              'Unable to decode image file. Please verify the file is a valid JPG, PNG, or WebP image.'
            )
          );
        img.src = tempUrl;
      });
      if (img.naturalWidth === 0 || img.naturalHeight === 0) {
        throw new Error('Image has zero width or height.');
      }
      return img;
    } finally {
      URL.revokeObjectURL(tempUrl);
    }
  },

  /**
   * Normalizes an uploaded mobile photo (respecting EXIF orientation via createImageBitmap when supported)
   * into an oriented canvas + PNG/JPEG blob so coordinates remain 100% consistent across edits.
   */
  async normalizeSourceImage(fileOrBlob: Blob): Promise<{
    blob: Blob;
    widthPx: number;
    heightPx: number;
  }> {
    let width = 0;
    let height = 0;
    const canvas = document.createElement('canvas');

    if (typeof createImageBitmap === 'function') {
      try {
        const bitmap = await createImageBitmap(fileOrBlob, {
          imageOrientation: 'from-image',
        });
        width = bitmap.width;
        height = bitmap.height;
        // Cap mega-camera uploads (e.g., 108MP phone photos) at 3600px longest side
        // to preserve >=300 DPI for A4 while avoiding browser OOM errors
        const maxDim = 3600;
        const scale = Math.min(1, maxDim / Math.max(width, height));
        const targetW = Math.max(1, Math.round(width * scale));
        const targetH = Math.max(1, Math.round(height * scale));
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('Canvas 2D context unavailable.');
        ctx.drawImage(bitmap, 0, 0, targetW, targetH);
        bitmap.close();
        width = targetW;
        height = targetH;
      } catch {
        // Fallback to HTMLImageElement if createImageBitmap options are unsupported
        const img = await this.loadImageFromBlob(fileOrBlob);
        const maxDim = 3600;
        const scale = Math.min(1, maxDim / Math.max(img.naturalWidth, img.naturalHeight));
        width = Math.max(1, Math.round(img.naturalWidth * scale));
        height = Math.max(1, Math.round(img.naturalHeight * scale));
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('Canvas 2D context unavailable.');
        ctx.drawImage(img, 0, 0, width, height);
      }
    } else {
      const img = await this.loadImageFromBlob(fileOrBlob);
      const maxDim = 3600;
      const scale = Math.min(1, maxDim / Math.max(img.naturalWidth, img.naturalHeight));
      width = Math.max(1, Math.round(img.naturalWidth * scale));
      height = Math.max(1, Math.round(img.naturalHeight * scale));
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas 2D context unavailable.');
      ctx.drawImage(img, 0, 0, width, height);
    }

    const normalizedBlob = await this.canvasToBlob(canvas, 'image/jpeg', 0.94);
    return {
      blob: normalizedBlob,
      widthPx: width,
      heightPx: height,
    };
  },

  /**
   * Renders a canvas rotated by orthogonal `rotation` (0/90/180/270) + `fineAngle` (-45..+45).
   */
  renderRotatedSource(
    img: HTMLImageElement,
    rotation: number,
    fineAngle: number
  ): HTMLCanvasElement {
    const ortho = ((rotation % 360) + 360) % 360;
    const swapDims = ortho === 90 || ortho === 270;
    const baseW = swapDims ? img.naturalHeight : img.naturalWidth;
    const baseH = swapDims ? img.naturalWidth : img.naturalHeight;

    const canvas = document.createElement('canvas');
    canvas.width = baseW;
    canvas.height = baseH;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Unable to acquire 2D canvas context.');

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, baseW, baseH);

    const totalRad = ((ortho + fineAngle) * Math.PI) / 180;
    ctx.save();
    ctx.translate(baseW / 2, baseH / 2);
    ctx.rotate(totalRad);
    ctx.drawImage(img, -img.naturalWidth / 2, -img.naturalHeight / 2);
    ctx.restore();

    return canvas;
  },

  /**
   * Core Pixel-Level Processing Pipeline:
   * 1. Rotates original source image.
   * 2. Applies either 4-corner perspective warp OR exact pixel-level crop rectangle.
   * 3. Applies pixel-level brightness, contrast, enhanced clarity, grayscale, or Xerox B&W.
   * 4. Returns a brand-new real Blob + tracked ObjectURL + exact pixel dimensions.
   */
  async processDocumentImage(
    originalBlob: Blob,
    params: ImageProcessParams
  ): Promise<ProcessedImageResult> {
    const img = await this.loadImageFromBlob(originalBlob);
    const rotatedCanvas = this.renderRotatedSource(
      img,
      params.rotation,
      params.fineAngle
    );

    let croppedCanvas: HTMLCanvasElement;

    if (params.usePerspective && params.perspectiveCorners) {
      croppedCanvas = PerspectiveCorrector.warpCanvas(
        rotatedCanvas,
        params.perspectiveCorners
      );
    } else {
      const crop = params.cropCoordinates;
      const sx = Math.max(0, Math.round(crop.x * rotatedCanvas.width));
      const sy = Math.max(0, Math.round(crop.y * rotatedCanvas.height));
      const sw = Math.max(
        4,
        Math.min(
          rotatedCanvas.width - sx,
          Math.round(crop.width * rotatedCanvas.width)
        )
      );
      const sh = Math.max(
        4,
        Math.min(
          rotatedCanvas.height - sy,
          Math.round(crop.height * rotatedCanvas.height)
        )
      );

      croppedCanvas = document.createElement('canvas');
      croppedCanvas.width = sw;
      croppedCanvas.height = sh;
      const cropCtx = croppedCanvas.getContext('2d');
      if (!cropCtx) {
        throw new Error('Failed to create crop canvas context.');
      }
      cropCtx.drawImage(rotatedCanvas, sx, sy, sw, sh, 0, 0, sw, sh);
    }

    // Apply pixel-level brightness, contrast & document filters
    const needsPixelPass =
      params.brightness !== 0 ||
      params.contrast !== 0 ||
      params.filterMode !== 'original';

    if (needsPixelPass) {
      this.applyToneAndFilter(
        croppedCanvas,
        params.brightness,
        params.contrast,
        params.filterMode
      );
    }

    const outMime = params.filterMode === 'bw' ? 'image/png' : 'image/jpeg';
    const outBlob = await this.canvasToBlob(croppedCanvas, outMime, 0.95);
    const outUrl = PrivacyManager.createTrackedUrl(outBlob);

    return {
      blob: outBlob,
      url: outUrl,
      widthPx: croppedCanvas.width,
      heightPx: croppedCanvas.height,
    };
  },

  /**
   * Pixel-level brightness, contrast, enhanced clarity, grayscale, and crisp Xerox B&W thresholding.
   */
  applyToneAndFilter(
    canvas: HTMLCanvasElement,
    brightness: number,
    contrast: number,
    filterMode: FilterMode
  ): void {
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    const imageData = ctx.getImageData(0, 0, w, h);
    const data = imageData.data;

    // Effective brightness offset (-255..255) & contrast factor
    const bOffset = (brightness / 100) * 128;
    const effectiveContrast =
      filterMode === 'enhanced' ? contrast + 22 : contrast;
    const cVal = Math.max(-100, Math.min(100, effectiveContrast)) * 2.55;
    const cFactor = (259 * (cVal + 255)) / (255 * (259 - cVal));

    // For Xerox B&W mode, compute Otsu threshold on luminance histogram first
    let bwThreshold = 138;
    if (filterMode === 'bw') {
      const hist = new Int32Array(256);
      const total = w * h;
      for (let i = 0; i < data.length; i += 4) {
        let lum = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
        lum = cFactor * (lum + bOffset - 128) + 128;
        const bin = Math.max(0, Math.min(255, Math.round(lum)));
        hist[bin]++;
      }
      bwThreshold = computeOtsuThreshold(hist, total);
    }

    for (let i = 0; i < data.length; i += 4) {
      let r = data[i];
      let g = data[i + 1];
      let b = data[i + 2];

      if (brightness !== 0 || effectiveContrast !== 0) {
        r = cFactor * (r + bOffset - 128) + 128;
        g = cFactor * (g + bOffset - 128) + 128;
        b = cFactor * (b + bOffset - 128) + 128;
      }

      if (filterMode === 'enhanced') {
        // Gentle white-paper lift for scanned documents without inventing content
        r = r > 225 ? Math.min(255, r + (255 - r) * 0.45) : r;
        g = g > 225 ? Math.min(255, g + (255 - g) * 0.45) : g;
        b = b > 225 ? Math.min(255, b + (255 - b) * 0.45) : b;
      } else if (filterMode === 'grayscale') {
        const lum = 0.299 * r + 0.587 * g + 0.114 * b;
        r = g = b = lum;
      } else if (filterMode === 'bw') {
        const lum = 0.299 * r + 0.587 * g + 0.114 * b;
        const v = lum >= bwThreshold ? 255 : 16;
        r = g = b = v;
      }

      data[i] = Math.max(0, Math.min(255, r));
      data[i + 1] = Math.max(0, Math.min(255, g));
      data[i + 2] = Math.max(0, Math.min(255, b));
    }

    ctx.putImageData(imageData, 0, 0);
  },

  canvasToBlob(
    canvas: HTMLCanvasElement,
    type = 'image/jpeg',
    quality = 0.94
  ): Promise<Blob> {
    return new Promise((resolve, reject) => {
      canvas.toBlob(
        (blob) => {
          if (!blob) {
            reject(new Error('Failed to encode processed image data.'));
          } else {
            resolve(blob);
          }
        },
        type,
        quality
      );
    });
  },

  /**
   * Computes honest effective print DPI at target physical millimetres.
   */
  calculateEffectiveDpi(
    pixelWidth: number,
    pixelHeight: number,
    physicalWidthMm: number,
    physicalHeightMm: number
  ): { dpiX: number; dpiY: number; minDpi: number; isLowRes: boolean } {
    const inchesW = Math.max(0.1, physicalWidthMm / 25.4);
    const inchesH = Math.max(0.1, physicalHeightMm / 25.4);
    const dpiX = Math.round(pixelWidth / inchesW);
    const dpiY = Math.round(pixelHeight / inchesH);
    const minDpi = Math.min(dpiX, dpiY);
    return {
      dpiX,
      dpiY,
      minDpi,
      isLowRes: minDpi < 150,
    };
  },
};

function computeOtsuThreshold(hist: Int32Array, total: number): number {
  let sum = 0;
  for (let i = 0; i < 256; i++) sum += i * hist[i];

  let sumB = 0;
  let wB = 0;
  let wF = 0;
  let maxVar = 0;
  let threshold = 138;

  for (let t = 0; t < 256; t++) {
    wB += hist[t];
    if (wB === 0) continue;
    wF = total - wB;
    if (wF === 0) break;

    sumB += t * hist[t];
    const mB = sumB / wB;
    const mF = (sum - sumB) / wF;
    const betweenVar = wB * wF * (mB - mF) * (mB - mF);

    if (betweenVar > maxVar) {
      maxVar = betweenVar;
      threshold = t;
    }
  }
  return threshold;
}
