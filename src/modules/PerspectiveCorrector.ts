import { PerspectiveCorners, Point2D } from '../types/xerox';

/**
 * Solves an 8x8 linear system Ax = b via Gaussian elimination with partial pivoting.
 * Used to compute the 3x3 projective homography matrix H (with h33 = 1).
 */
function solveLinearSystem8(A: number[][], b: number[]): number[] | null {
  const n = 8;
  const M = A.map((row, i) => [...row, b[i]]);

  for (let col = 0; col < n; col++) {
    let pivotRow = col;
    let maxVal = Math.abs(M[col][col]);
    for (let row = col + 1; row < n; row++) {
      const val = Math.abs(M[row][col]);
      if (val > maxVal) {
        maxVal = val;
        pivotRow = row;
      }
    }

    if (maxVal < 1e-10) {
      return null;
    }

    if (pivotRow !== col) {
      const tmp = M[col];
      M[col] = M[pivotRow];
      M[pivotRow] = tmp;
    }

    const pivot = M[col][col];
    for (let j = col; j <= n; j++) {
      M[col][j] /= pivot;
    }

    for (let row = 0; row < n; row++) {
      if (row === col) continue;
      const factor = M[row][col];
      if (Math.abs(factor) < 1e-12) continue;
      for (let j = col; j <= n; j++) {
        M[row][j] -= factor * M[col][j];
      }
    }
  }

  return M.map((row) => row[n]);
}

/**
 * Computes inverse homography mapping destination rectangle (0..dstW, 0..dstH)
 * back to source quadrilateral points (tl, tr, br, bl in source pixel space).
 */
function computeInverseHomography(
  dstW: number,
  dstH: number,
  srcPts: [Point2D, Point2D, Point2D, Point2D]
): number[] | null {
  const dstPts: [Point2D, Point2D, Point2D, Point2D] = [
    { x: 0, y: 0 },
    { x: dstW, y: 0 },
    { x: dstW, y: dstH },
    { x: 0, y: dstH },
  ];

  const A: number[][] = [];
  const b: number[] = [];

  for (let i = 0; i < 4; i++) {
    const { x: u, y: v } = dstPts[i];
    const { x: x, y: y } = srcPts[i];

    A.push([u, v, 1, 0, 0, 0, -x * u, -x * v]);
    b.push(x);

    A.push([0, 0, 0, u, v, 1, -y * u, -y * v]);
    b.push(y);
  }

  const h = solveLinearSystem8(A, b);
  if (!h) return null;
  return [...h, 1];
}

export const PerspectiveCorrector = {
  /**
   * Computes optimal flat output width & height in pixels from normalized 4-corner points.
   */
  computeTargetDimensions(
    srcWidth: number,
    srcHeight: number,
    corners: PerspectiveCorners
  ): { width: number; height: number } {
    const tl = { x: corners.tl.x * srcWidth, y: corners.tl.y * srcHeight };
    const tr = { x: corners.tr.x * srcWidth, y: corners.tr.y * srcHeight };
    const br = { x: corners.br.x * srcWidth, y: corners.br.y * srcHeight };
    const bl = { x: corners.bl.x * srcWidth, y: corners.bl.y * srcHeight };

    const topWidth = Math.hypot(tr.x - tl.x, tr.y - tl.y);
    const bottomWidth = Math.hypot(br.x - bl.x, br.y - bl.y);
    const leftHeight = Math.hypot(bl.x - tl.x, bl.y - tl.y);
    const rightHeight = Math.hypot(br.x - tr.x, br.y - tr.y);

    const outWidth = Math.max(32, Math.round(Math.max(topWidth, bottomWidth)));
    const outHeight = Math.max(32, Math.round(Math.max(leftHeight, rightHeight)));

    // Cap extreme warp dimensions to prevent browser canvas memory exhaustion
    const maxDim = 4096;
    if (outWidth > maxDim || outHeight > maxDim) {
      const scale = Math.min(maxDim / outWidth, maxDim / outHeight);
      return {
        width: Math.max(32, Math.round(outWidth * scale)),
        height: Math.max(32, Math.round(outHeight * scale)),
      };
    }

    return { width: outWidth, height: outHeight };
  },

  /**
   * Warps the source canvas quadrilateral defined by normalized `corners`
   * into a flat rectangular canvas using projective homography + bilinear interpolation.
   */
  warpCanvas(
    srcCanvas: HTMLCanvasElement,
    corners: PerspectiveCorners
  ): HTMLCanvasElement {
    const srcW = srcCanvas.width;
    const srcH = srcCanvas.height;

    const { width: dstW, height: dstH } = this.computeTargetDimensions(
      srcW,
      srcH,
      corners
    );

    const srcPts: [Point2D, Point2D, Point2D, Point2D] = [
      { x: corners.tl.x * srcW, y: corners.tl.y * srcH },
      { x: corners.tr.x * srcW, y: corners.tr.y * srcH },
      { x: corners.br.x * srcW, y: corners.br.y * srcH },
      { x: corners.bl.x * srcW, y: corners.bl.y * srcH },
    ];

    const H = computeInverseHomography(dstW, dstH, srcPts);
    if (!H) {
      throw new Error('Selected corners are collinear and cannot form a valid document quadrilateral.');
    }

    const srcCtx = srcCanvas.getContext('2d', { willReadFrequently: true });
    if (!srcCtx) {
      throw new Error('Unable to acquire 2D canvas context for perspective correction.');
    }

    const srcData = srcCtx.getImageData(0, 0, srcW, srcH).data;
    const dstCanvas = document.createElement('canvas');
    dstCanvas.width = dstW;
    dstCanvas.height = dstH;

    const dstCtx = dstCanvas.getContext('2d');
    if (!dstCtx) {
      throw new Error('Unable to create output canvas for perspective correction.');
    }

    const dstImageData = dstCtx.createImageData(dstW, dstH);
    const dstData = dstImageData.data;

    const [h0, h1, h2, h3, h4, h5, h6, h7, h8] = H;
    const maxSrcX = srcW - 1;
    const maxSrcY = srcH - 1;

    for (let dy = 0; dy < dstH; dy++) {
      const rowOffset = dy * dstW * 4;
      const h1dy = h1 * dy + h2;
      const h4dy = h4 * dy + h5;
      const h7dy = h7 * dy + h8;

      for (let dx = 0; dx < dstW; dx++) {
        const w = h6 * dx + h7dy;
        if (Math.abs(w) < 1e-8) continue;

        const sx = (h0 * dx + h1dy) / w;
        const sy = (h3 * dx + h4dy) / w;

        if (sx < 0 || sx > maxSrcX || sy < 0 || sy > maxSrcY) {
          continue;
        }

        const x0 = sx | 0;
        const y0 = sy | 0;
        const x1 = x0 < maxSrcX ? x0 + 1 : x0;
        const y1 = y0 < maxSrcY ? y0 + 1 : y0;

        const fx = sx - x0;
        const fy = sy - y0;
        const fx1 = 1 - fx;
        const fy1 = 1 - fy;

        const w00 = fx1 * fy1;
        const w10 = fx * fy1;
        const w01 = fx1 * fy;
        const w11 = fx * fy;

        const i00 = (y0 * srcW + x0) * 4;
        const i10 = (y0 * srcW + x1) * 4;
        const i01 = (y1 * srcW + x0) * 4;
        const i11 = (y1 * srcW + x1) * 4;

        const outIdx = rowOffset + dx * 4;
        dstData[outIdx] =
          srcData[i00] * w00 +
          srcData[i10] * w10 +
          srcData[i01] * w01 +
          srcData[i11] * w11;
        dstData[outIdx + 1] =
          srcData[i00 + 1] * w00 +
          srcData[i10 + 1] * w10 +
          srcData[i01 + 1] * w01 +
          srcData[i11 + 1] * w11;
        dstData[outIdx + 2] =
          srcData[i00 + 2] * w00 +
          srcData[i10 + 2] * w10 +
          srcData[i01 + 2] * w01 +
          srcData[i11 + 2] * w11;
        dstData[outIdx + 3] =
          srcData[i00 + 3] * w00 +
          srcData[i10 + 3] * w10 +
          srcData[i01 + 3] * w01 +
          srcData[i11 + 3] * w11;
      }
    }

    dstCtx.putImageData(dstImageData, 0, 0);
    return dstCanvas;
  },
};
