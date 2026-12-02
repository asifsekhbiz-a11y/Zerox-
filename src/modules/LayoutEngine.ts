import {
  CanvasItem,
  LayoutPresetId,
  PaperConfig,
  XeroxDocument,
} from '../types/xerox';

export interface LayoutResult {
  items: CanvasItem[];
  pageCount: number;
  warnings: string[];
}

export interface CustomLayoutOptions {
  copyCount: number;
  widthMm: number;
  heightMm: number;
  marginMm: number;
  spacingMm: number;
  orientation: 'horizontal' | 'vertical';
}

function makeItemId(): string {
  return `item_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export const LayoutEngine = {
  /**
   * Computes intelligent non-overlapping physical placement on paper without
   * silently shrinking physical document dimensions.
   */
  generateLayout(
    preset: LayoutPresetId,
    documents: XeroxDocument[],
    paper: PaperConfig,
    options?: Partial<CustomLayoutOptions>
  ): LayoutResult {
    const warnings: string[] = [];
    if (documents.length === 0) {
      return { items: [], pageCount: 1, warnings: ['Add at least one document to build a layout.'] };
    }

    const marginMm = options?.marginMm ?? paper.marginMm;
    const spacingMm = options?.spacingMm ?? 6;
    const availW = Math.max(10, paper.widthMm - marginMm * 2);
    const availH = Math.max(10, paper.heightMm - marginMm * 2);

    const primaryDoc = documents[0];
    const items: CanvasItem[] = [];
    let maxPage = 0;

    const pushBoundsWarning = (w: number, h: number, label: string) => {
      if (w > availW + 0.1 || h > availH + 0.1) {
        warnings.push(
          `"${label}" (${w.toFixed(1)} × ${h.toFixed(1)} mm) exceeds printable area (${availW.toFixed(
            1
          )} × ${availH.toFixed(1)} mm). Adjust paper size, margins, or document dimensions.`
        );
      }
    };

    if (preset === 'single_copy') {
      const w = primaryDoc.physicalWidthMm;
      const h = primaryDoc.physicalHeightMm;
      pushBoundsWarning(w, h, primaryDoc.name);
      const x = Math.max(marginMm, (paper.widthMm - w) / 2);
      const y = marginMm;
      items.push({
        id: makeItemId(),
        documentId: primaryDoc.id,
        pageIndex: 0,
        label: primaryDoc.name,
        xMm: Number(x.toFixed(2)),
        yMm: Number(y.toFixed(2)),
        widthMm: w,
        heightMm: h,
        rotationDeg: 0,
        lockAspectRatio: primaryDoc.lockAspectRatio,
        locked: false,
        zIndex: 1,
      });
    } else if (preset === 'two_horizontal') {
      const w = primaryDoc.physicalWidthMm;
      const h = primaryDoc.physicalHeightMm;
      pushBoundsWarning(w, h, primaryDoc.name);

      const totalW = w * 2 + spacingMm;
      if (totalW <= availW + 0.1) {
        const startX = (paper.widthMm - totalW) / 2;
        for (let i = 0; i < 2; i++) {
          items.push({
            id: makeItemId(),
            documentId: primaryDoc.id,
            pageIndex: 0,
            label: `${primaryDoc.name} (${i + 1})`,
            xMm: Number((startX + i * (w + spacingMm)).toFixed(2)),
            yMm: Number(marginMm.toFixed(2)),
            widthMm: w,
            heightMm: h,
            rotationDeg: 0,
            lockAspectRatio: primaryDoc.lockAspectRatio,
            locked: false,
            zIndex: i + 1,
          });
        }
      } else {
        warnings.push(
          `Two horizontal copies (${totalW.toFixed(1)} mm) exceed printable width (${availW.toFixed(
            1
          )} mm). Placed across separate rows/pages to preserve exact physical dimensions.`
        );
        return this.packCopiesAcrossPages(primaryDoc, 2, w, h, paper, marginMm, spacingMm, warnings);
      }
    } else if (preset === 'two_vertical') {
      const w = primaryDoc.physicalWidthMm;
      const h = primaryDoc.physicalHeightMm;
      pushBoundsWarning(w, h, primaryDoc.name);
      const totalH = h * 2 + spacingMm;
      const startX = Math.max(marginMm, (paper.widthMm - w) / 2);

      if (totalH <= availH + 0.1) {
        for (let i = 0; i < 2; i++) {
          items.push({
            id: makeItemId(),
            documentId: primaryDoc.id,
            pageIndex: 0,
            label: `${primaryDoc.name} (${i + 1})`,
            xMm: Number(startX.toFixed(2)),
            yMm: Number((marginMm + i * (h + spacingMm)).toFixed(2)),
            widthMm: w,
            heightMm: h,
            rotationDeg: 0,
            lockAspectRatio: primaryDoc.lockAspectRatio,
            locked: false,
            zIndex: i + 1,
          });
        }
      } else {
        warnings.push(
          `Two vertical copies (${totalH.toFixed(1)} mm) exceed printable height (${availH.toFixed(
            1
          )} mm). Placed on separate pages to preserve exact physical dimensions.`
        );
        return this.packCopiesAcrossPages(primaryDoc, 2, w, h, paper, marginMm, spacingMm, warnings);
      }
    } else if (preset === 'four_grid') {
      const w = primaryDoc.physicalWidthMm;
      const h = primaryDoc.physicalHeightMm;
      pushBoundsWarning(w, h, primaryDoc.name);
      return this.packCopiesAcrossPages(primaryDoc, 4, w, h, paper, marginMm, spacingMm, warnings);
    } else if (preset === 'front_back_horizontal' || preset === 'front_back_vertical') {
      const frontDoc =
        documents.find((d) => d.side === 'front') ?? documents[0];
      const backDoc =
        documents.find((d) => d.side === 'back' && d.id !== frontDoc.id) ??
        documents[1] ??
        documents[0];

      if (documents.length < 2) {
        warnings.push(
          'Only one document uploaded; placed two slots using the current document. Upload or assign a Back side document to replace slot 2.'
        );
      }

      const fw = frontDoc.physicalWidthMm;
      const fh = frontDoc.physicalHeightMm;
      const bw = backDoc.physicalWidthMm;
      const bh = backDoc.physicalHeightMm;
      pushBoundsWarning(fw, fh, frontDoc.name);
      pushBoundsWarning(bw, bh, backDoc.name);

      if (preset === 'front_back_horizontal') {
        const totalW = fw + bw + spacingMm;
        if (totalW <= availW + 0.1) {
          const startX = (paper.widthMm - totalW) / 2;
          items.push(
            {
              id: makeItemId(),
              documentId: frontDoc.id,
              pageIndex: 0,
              label: `${frontDoc.name} (Front)`,
              xMm: Number(startX.toFixed(2)),
              yMm: Number(marginMm.toFixed(2)),
              widthMm: fw,
              heightMm: fh,
              rotationDeg: 0,
              lockAspectRatio: frontDoc.lockAspectRatio,
              locked: false,
              zIndex: 1,
            },
            {
              id: makeItemId(),
              documentId: backDoc.id,
              pageIndex: 0,
              label: `${backDoc.name} (Back)`,
              xMm: Number((startX + fw + spacingMm).toFixed(2)),
              yMm: Number(marginMm.toFixed(2)),
              widthMm: bw,
              heightMm: bh,
              rotationDeg: 0,
              lockAspectRatio: backDoc.lockAspectRatio,
              locked: false,
              zIndex: 2,
            }
          );
        } else {
          warnings.push(
            `Side-by-side width (${totalW.toFixed(1)} mm) exceeds printable width (${availW.toFixed(
              1
            )} mm). Arranged vertically to preserve exact physical dimensions.`
          );
          return this.generateLayout('front_back_vertical', documents, paper, options);
        }
      } else {
        const totalH = fh + bh + spacingMm;
        const fx = Math.max(marginMm, (paper.widthMm - fw) / 2);
        const bx = Math.max(marginMm, (paper.widthMm - bw) / 2);
        if (totalH <= availH + 0.1) {
          items.push(
            {
              id: makeItemId(),
              documentId: frontDoc.id,
              pageIndex: 0,
              label: `${frontDoc.name} (Front)`,
              xMm: Number(fx.toFixed(2)),
              yMm: Number(marginMm.toFixed(2)),
              widthMm: fw,
              heightMm: fh,
              rotationDeg: 0,
              lockAspectRatio: frontDoc.lockAspectRatio,
              locked: false,
              zIndex: 1,
            },
            {
              id: makeItemId(),
              documentId: backDoc.id,
              pageIndex: 0,
              label: `${backDoc.name} (Back)`,
              xMm: Number(bx.toFixed(2)),
              yMm: Number((marginMm + fh + spacingMm).toFixed(2)),
              widthMm: bw,
              heightMm: bh,
              rotationDeg: 0,
              lockAspectRatio: backDoc.lockAspectRatio,
              locked: false,
              zIndex: 2,
            }
          );
        } else {
          warnings.push(
            `Stacked front & back height (${totalH.toFixed(1)} mm) exceeds printable height (${availH.toFixed(
              1
            )} mm). Placed on separate pages.`
          );
          items.push(
            {
              id: makeItemId(),
              documentId: frontDoc.id,
              pageIndex: 0,
              label: `${frontDoc.name} (Front)`,
              xMm: Number(fx.toFixed(2)),
              yMm: Number(marginMm.toFixed(2)),
              widthMm: fw,
              heightMm: fh,
              rotationDeg: 0,
              lockAspectRatio: frontDoc.lockAspectRatio,
              locked: false,
              zIndex: 1,
            },
            {
              id: makeItemId(),
              documentId: backDoc.id,
              pageIndex: 1,
              label: `${backDoc.name} (Back)`,
              xMm: Number(bx.toFixed(2)),
              yMm: Number(marginMm.toFixed(2)),
              widthMm: bw,
              heightMm: bh,
              rotationDeg: 0,
              lockAspectRatio: backDoc.lockAspectRatio,
              locked: false,
              zIndex: 2,
            }
          );
          maxPage = 1;
        }
      }
    } else if (preset === 'passport_sheet') {
      const photoW = options?.widthMm ?? primaryDoc.physicalWidthMm;
      const photoH = options?.heightMm ?? primaryDoc.physicalHeightMm;
      const copyCount = Math.max(1, options?.copyCount ?? 8);
      pushBoundsWarning(photoW, photoH, primaryDoc.name);
      return this.packCopiesAcrossPages(
        primaryDoc,
        copyCount,
        photoW,
        photoH,
        paper,
        marginMm,
        spacingMm,
        warnings
      );
    } else if (preset === 'custom') {
      const w = options?.widthMm ?? primaryDoc.physicalWidthMm;
      const h = options?.heightMm ?? primaryDoc.physicalHeightMm;
      const copyCount = Math.max(1, options?.copyCount ?? 2);
      pushBoundsWarning(w, h, primaryDoc.name);
      return this.packCopiesAcrossPages(
        primaryDoc,
        copyCount,
        w,
        h,
        paper,
        marginMm,
        spacingMm,
        warnings
      );
    } else {
      // multi_documents — shelf packing of all documents across pages
      let pageIdx = 0;
      let cursorX = marginMm;
      let cursorY = marginMm;
      let rowHeight = 0;

      documents.forEach((doc, idx) => {
        const w = doc.physicalWidthMm;
        const h = doc.physicalHeightMm;
        pushBoundsWarning(w, h, doc.name);

        if (cursorX > marginMm && cursorX + w > paper.widthMm - marginMm + 0.1) {
          cursorX = marginMm;
          cursorY += rowHeight + spacingMm;
          rowHeight = 0;
        }

        if (cursorY > marginMm && cursorY + h > paper.heightMm - marginMm + 0.1) {
          pageIdx++;
          cursorX = marginMm;
          cursorY = marginMm;
          rowHeight = 0;
        }

        items.push({
          id: makeItemId(),
          documentId: doc.id,
          pageIndex: pageIdx,
          label: doc.name,
          xMm: Number(cursorX.toFixed(2)),
          yMm: Number(cursorY.toFixed(2)),
          widthMm: w,
          heightMm: h,
          rotationDeg: 0,
          lockAspectRatio: doc.lockAspectRatio,
          locked: false,
          zIndex: idx + 1,
        });

        cursorX += w + spacingMm;
        rowHeight = Math.max(rowHeight, h);
        maxPage = Math.max(maxPage, pageIdx);
      });
    }

    return {
      items,
      pageCount: Math.max(1, maxPage + 1),
      warnings,
    };
  },

  packCopiesAcrossPages(
    doc: XeroxDocument,
    copyCount: number,
    w: number,
    h: number,
    paper: PaperConfig,
    marginMm: number,
    spacingMm: number,
    warnings: string[]
  ): LayoutResult {
    const availW = Math.max(10, paper.widthMm - marginMm * 2);
    const availH = Math.max(10, paper.heightMm - marginMm * 2);

    const cols = Math.max(1, Math.floor((availW + spacingMm) / (w + spacingMm)));
    const rowsPerPage = Math.max(1, Math.floor((availH + spacingMm) / (h + spacingMm)));
    const perPage = cols * rowsPerPage;

    // Center the grid horizontally within printable area
    const usedRowW = Math.min(copyCount, cols) * w + (Math.min(copyCount, cols) - 1) * spacingMm;
    const startX = usedRowW <= availW + 0.1 ? (paper.widthMm - usedRowW) / 2 : marginMm;

    const items: CanvasItem[] = [];
    let maxPage = 0;

    for (let i = 0; i < copyCount; i++) {
      const pageIndex = Math.floor(i / perPage);
      const indexInPage = i % perPage;
      const row = Math.floor(indexInPage / cols);
      const col = indexInPage % cols;

      const xMm = startX + col * (w + spacingMm);
      const yMm = marginMm + row * (h + spacingMm);

      items.push({
        id: makeItemId(),
        documentId: doc.id,
        pageIndex,
        label: copyCount > 1 ? `${doc.name} (${i + 1})` : doc.name,
        xMm: Number(xMm.toFixed(2)),
        yMm: Number(yMm.toFixed(2)),
        widthMm: w,
        heightMm: h,
        rotationDeg: 0,
        lockAspectRatio: doc.lockAspectRatio,
        locked: false,
        zIndex: i + 1,
      });

      maxPage = Math.max(maxPage, pageIndex);
    }

    if (maxPage > 0) {
      warnings.push(
        `${copyCount} copies at ${w.toFixed(1)} × ${h.toFixed(1)} mm span across ${
          maxPage + 1
        } pages (${perPage} per page) to maintain exact physical dimensions.`
      );
    }

    return {
      items,
      pageCount: maxPage + 1,
      warnings,
    };
  },

  validateItemBounds(item: CanvasItem, paper: PaperConfig): {
    outOfPaper: boolean;
    outOfMargins: boolean;
  } {
    const outOfPaper =
      item.xMm < -0.1 ||
      item.yMm < -0.1 ||
      item.xMm + item.widthMm > paper.widthMm + 0.1 ||
      item.yMm + item.heightMm > paper.heightMm + 0.1;

    const outOfMargins =
      item.xMm < paper.marginMm - 0.1 ||
      item.yMm < paper.marginMm - 0.1 ||
      item.xMm + item.widthMm > paper.widthMm - paper.marginMm + 0.1 ||
      item.yMm + item.heightMm > paper.heightMm - paper.marginMm + 0.1;

    return { outOfPaper, outOfMargins };
  },

  alignItem(
    item: CanvasItem,
    alignment: 'left' | 'right' | 'center_h' | 'top' | 'bottom' | 'center_v',
    paper: PaperConfig
  ): CanvasItem {
    const m = paper.marginMm;
    switch (alignment) {
      case 'left':
        return { ...item, xMm: Number(m.toFixed(2)) };
      case 'right':
        return { ...item, xMm: Number((paper.widthMm - m - item.widthMm).toFixed(2)) };
      case 'center_h':
        return { ...item, xMm: Number(((paper.widthMm - item.widthMm) / 2).toFixed(2)) };
      case 'top':
        return { ...item, yMm: Number(m.toFixed(2)) };
      case 'bottom':
        return { ...item, yMm: Number((paper.heightMm - m - item.heightMm).toFixed(2)) };
      case 'center_v':
        return { ...item, yMm: Number(((paper.heightMm - item.heightMm) / 2).toFixed(2)) };
    }
  },
};
