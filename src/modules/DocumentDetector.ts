import { CropCoordinates, PerspectiveCorners } from '../types/xerox';

export interface DetectionResult {
  corners: PerspectiveCorners;
  crop: CropCoordinates;
  confidence: 'high' | 'medium' | 'fallback';
}

/**
 * Browser-side document boundary and 4-corner edge detector.
 * Uses Sobel gradient magnitude + directional line-energy scanning
 * on a downscaled offscreen luminance buffer.
 */
export const DocumentDetector = {
  detectBoundaries(source: HTMLImageElement | HTMLCanvasElement): DetectionResult {
    const srcW =
      source instanceof HTMLImageElement ? source.naturalWidth : source.width;
    const srcH =
      source instanceof HTMLImageElement ? source.naturalHeight : source.height;

    if (srcW < 16 || srcH < 16) {
      return this.fallbackResult();
    }

    // Downscale to max 300px for fast deterministic edge analysis
    const maxAnalyzeDim = 300;
    const scale = Math.min(1, maxAnalyzeDim / Math.max(srcW, srcH));
    const w = Math.max(32, Math.round(srcW * scale));
    const h = Math.max(32, Math.round(srcH * scale));

    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return this.fallbackResult();

    ctx.drawImage(source, 0, 0, w, h);
    const imgData = ctx.getImageData(0, 0, w, h).data;

    // 1. Grayscale + 3x3 box blur to suppress sensor noise
    const gray = new Float32Array(w * h);
    for (let i = 0; i < w * h; i++) {
      const idx = i * 4;
      gray[i] = 0.299 * imgData[idx] + 0.587 * imgData[idx + 1] + 0.114 * imgData[idx + 2];
    }

    const smooth = new Float32Array(w * h);
    for (let y = 1; y < h - 1; y++) {
      for (let x = 1; x < w - 1; x++) {
        let sum = 0;
        for (let ky = -1; ky <= 1; ky++) {
          for (let kx = -1; kx <= 1; kx++) {
            sum += gray[(y + ky) * w + (x + kx)];
          }
        }
        smooth[y * w + x] = sum / 9;
      }
    }

    // 2. Sobel gradient magnitude
    const grad = new Float32Array(w * h);
    let maxGrad = 0;
    let totalGrad = 0;
    for (let y = 2; y < h - 2; y++) {
      for (let x = 2; x < w - 2; x++) {
        const tl = smooth[(y - 1) * w + (x - 1)];
        const tc = smooth[(y - 1) * w + x];
        const tr = smooth[(y - 1) * w + (x + 1)];
        const ml = smooth[y * w + (x - 1)];
        const mr = smooth[y * w + (x + 1)];
        const bl = smooth[(y + 1) * w + (x - 1)];
        const bc = smooth[(y + 1) * w + x];
        const br = smooth[(y + 1) * w + (x + 1)];

        const gx = -tl + tr - 2 * ml + 2 * mr - bl + br;
        const gy = -tl - 2 * tc - tr + bl + 2 * bc + br;
        const mag = Math.hypot(gx, gy);
        grad[y * w + x] = mag;
        if (mag > maxGrad) maxGrad = mag;
        totalGrad += mag;
      }
    }

    const avgGrad = totalGrad / (w * h);
    if (maxGrad < 18 || avgGrad < 1.5) {
      return this.fallbackResult();
    }

    // Threshold strong edges (adaptive based on mean & peak gradient)
    const edgeThreshold = Math.max(22, avgGrad * 2.1);

    // 3. Row & column edge density projections (focusing on outer 45% bands)
    const rowEnergy = new Float32Array(h);
    const colEnergy = new Float32Array(w);
    for (let y = 3; y < h - 3; y++) {
      for (let x = 3; x < w - 3; x++) {
        const g = grad[y * w + x];
        if (g >= edgeThreshold) {
          rowEnergy[y] += g;
          colEnergy[x] += g;
        }
      }
    }

    const findBestPeak = (arr: Float32Array, start: number, end: number): number => {
      let bestIdx = Math.round((start + end) / 2);
      let bestScore = -1;
      for (let i = start; i <= end; i++) {
        // 3-bin smoothed energy
        const score = (arr[i - 1] ?? 0) + arr[i] * 1.5 + (arr[i + 1] ?? 0);
        if (score > bestScore) {
          bestScore = score;
          bestIdx = i;
        }
      }
      return bestScore > edgeThreshold * 4 ? bestIdx : -1;
    };

    const topIdx = findBestPeak(rowEnergy, 3, Math.floor(h * 0.42));
    const bottomIdx = findBestPeak(rowEnergy, Math.ceil(h * 0.58), h - 4);
    const leftIdx = findBestPeak(colEnergy, 3, Math.floor(w * 0.42));
    const rightIdx = findBestPeak(colEnergy, Math.ceil(w * 0.58), w - 4);

    if (topIdx < 0 || bottomIdx < 0 || leftIdx < 0 || rightIdx < 0) {
      return this.fallbackResult();
    }

    const normLeft = leftIdx / w;
    const normRight = rightIdx / w;
    const normTop = topIdx / h;
    const normBottom = bottomIdx / h;

    const boxW = normRight - normLeft;
    const boxH = normBottom - normTop;

    // Sanity check: detected document should occupy a realistic portion of the photo
    if (boxW < 0.18 || boxH < 0.18) {
      return this.fallbackResult();
    }

    // 4. Refine 4 corners locally around the bounding intersections
    const refineCorner = (
      cx: number,
      cy: number,
      dirX: number,
      dirY: number
    ): { x: number; y: number } => {
      const radiusX = Math.max(6, Math.round(w * 0.08));
      const radiusY = Math.max(6, Math.round(h * 0.08));
      let bestX = cx;
      let bestY = cy;
      let bestWeight = -1;

      const xStart = Math.max(2, cx - radiusX);
      const xEnd = Math.min(w - 3, cx + radiusX);
      const yStart = Math.max(2, cy - radiusY);
      const yEnd = Math.min(h - 3, cy + radiusY);

      for (let y = yStart; y <= yEnd; y++) {
        for (let x = xStart; x <= xEnd; x++) {
          const g = grad[y * w + x];
          if (g < edgeThreshold) continue;
          // Prefer strong outer corner points
          const outerBias =
            (dirX < 0 ? w - x : x) * 0.15 + (dirY < 0 ? h - y : y) * 0.15;
          const score = g + outerBias;
          if (score > bestWeight) {
            bestWeight = score;
            bestX = x;
            bestY = y;
          }
        }
      }

      return {
        x: Math.min(0.99, Math.max(0.01, bestX / w)),
        y: Math.min(0.99, Math.max(0.01, bestY / h)),
      };
    };

    const tl = refineCorner(leftIdx, topIdx, -1, -1);
    const tr = refineCorner(rightIdx, topIdx, 1, -1);
    const br = refineCorner(rightIdx, bottomIdx, 1, 1);
    const bl = refineCorner(leftIdx, bottomIdx, -1, 1);

    // Ensure valid convex clockwise ordering
    const validQuad =
      tl.x < tr.x - 0.1 &&
      bl.x < br.x - 0.1 &&
      tl.y < bl.y - 0.1 &&
      tr.y < br.y - 0.1;

    const corners: PerspectiveCorners = validQuad
      ? { tl, tr, br, bl }
      : {
          tl: { x: normLeft, y: normTop },
          tr: { x: normRight, y: normTop },
          br: { x: normRight, y: normBottom },
          bl: { x: normLeft, y: normBottom },
        };

    const confidence = boxW * boxH > 0.25 && validQuad ? 'high' : 'medium';

    return {
      corners,
      crop: {
        x: normLeft,
        y: normTop,
        width: boxW,
        height: boxH,
      },
      confidence,
    };
  },

  fallbackResult(): DetectionResult {
    return {
      corners: {
        tl: { x: 0.04, y: 0.04 },
        tr: { x: 0.96, y: 0.04 },
        br: { x: 0.96, y: 0.96 },
        bl: { x: 0.04, y: 0.96 },
      },
      crop: {
        x: 0.04,
        y: 0.04,
        width: 0.92,
        height: 0.92,
      },
      confidence: 'fallback',
    };
  },
};
