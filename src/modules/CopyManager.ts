import { CanvasItem, PaperConfig, XeroxDocument } from '../types/xerox';

export const CopyManager = {
  duplicateItem(
    item: CanvasItem,
    existingItems: CanvasItem[],
    paper: PaperConfig
  ): CanvasItem {
    const maxZ = existingItems.reduce((acc, it) => Math.max(acc, it.zIndex), 0);
    const offset = 8;
    let nextX = item.xMm + offset;
    let nextY = item.yMm + offset;

    if (nextX + item.widthMm > paper.widthMm - paper.marginMm) {
      nextX = paper.marginMm;
    }
    if (nextY + item.heightMm > paper.heightMm - paper.marginMm) {
      nextY = paper.marginMm;
    }

    return {
      ...item,
      id: `item_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`,
      label: `${item.label} (Copy)`,
      xMm: Number(nextX.toFixed(2)),
      yMm: Number(nextY.toFixed(2)),
      locked: false,
      zIndex: maxZ + 1,
    };
  },

  /**
   * Synchronizes canvas items when a document's edited image or crop ratio updates.
   * Preserves user-chosen positions and physical width while ensuring aspect-locked
   * items never distort disproportionately after a crop.
   */
  syncItemsAfterDocumentEdit(
    items: CanvasItem[],
    updatedDoc: XeroxDocument
  ): CanvasItem[] {
    const imgAspect =
      updatedDoc.editedWidthPx > 0 && updatedDoc.editedHeightPx > 0
        ? updatedDoc.editedWidthPx / updatedDoc.editedHeightPx
        : updatedDoc.physicalWidthMm / updatedDoc.physicalHeightMm;

    return items.map((item) => {
      if (item.documentId !== updatedDoc.id) return item;
      if (!item.lockAspectRatio) return item;

      const currentAspect = item.widthMm / Math.max(0.1, item.heightMm);
      const diff = Math.abs(currentAspect - imgAspect) / imgAspect;
      if (diff < 0.01) return item;

      // Preserve physical widthMm and adjust heightMm cleanly to match cropped pixel ratio
      const adjustedHeight = Number((item.widthMm / imgAspect).toFixed(2));
      return {
        ...item,
        heightMm: adjustedHeight,
      };
    });
  },
};
