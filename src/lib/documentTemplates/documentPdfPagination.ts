export function getPageIndex(y: number, pageHeightPx: number): number {
  if (pageHeightPx <= 0) return 0;
  return Math.floor(Math.max(0, y) / pageHeightPx);
}

export function getPageEnd(pageIndex: number, pageHeightPx: number): number {
  return (pageIndex + 1) * pageHeightPx;
}

/**
 * End of the page containing `y`, minus `reservedEndPx` (e.g. a footer band reserved on
 * every page). Always returns a value strictly greater than `y`, advancing to the next
 * page if `y` already falls inside the reserved band.
 */
export function getPageEndForPosition(y: number, pageHeightPx: number, reservedEndPx = 0): number {
  if (pageHeightPx <= 0) return 0;
  let pageIndex = getPageIndex(y, pageHeightPx);
  let end = getPageEnd(pageIndex, pageHeightPx) - reservedEndPx;
  while (end <= y) {
    pageIndex += 1;
    end = getPageEnd(pageIndex, pageHeightPx) - reservedEndPx;
  }
  return end;
}

export function isOnPageBoundary(top: number, pageHeightPx: number): boolean {
  if (top <= 0) return true;
  const pageStart = getPageIndex(top, pageHeightPx) * pageHeightPx;
  return Math.abs(top - pageStart) < 1;
}

export function blockCrossesPageEnd(
  top: number,
  blockHeight: number,
  pageHeightPx: number,
  reservedEndPx = 0,
): boolean {
  const pageEnd = getPageEndForPosition(top, pageHeightPx, reservedEndPx);
  return top + blockHeight > pageEnd + 1;
}

export function computePageBreakPadding(top: number, pageHeightPx: number, reservedEndPx = 0): number {
  if (top <= 0 || isOnPageBoundary(top, pageHeightPx)) {
    return 0;
  }
  return Math.max(0, getPageEndForPosition(top, pageHeightPx, reservedEndPx) - top);
}

export function resolvePageBreakPadding(top: number, pageHeightPx: number, reservedEndPx = 0): number {
  const padding = computePageBreakPadding(top, pageHeightPx, reservedEndPx);
  return padding > 0 ? padding : pageHeightPx - reservedEndPx;
}

export function rowCrossesBoundary(
  top: number,
  bottom: number,
  boundary: number,
  tolerancePx = 2,
): boolean {
  return top < boundary - tolerancePx && bottom > boundary + tolerancePx;
}

export function findCrossedPageBoundary(
  top: number,
  bottom: number,
  pageHeightPx: number,
  totalHeightPx: number,
  tolerancePx = 2,
): number | null {
  for (let boundary = pageHeightPx; boundary < totalHeightPx; boundary += pageHeightPx) {
    if (rowCrossesBoundary(top, bottom, boundary, tolerancePx)) {
      return boundary;
    }
  }
  return null;
}

export function computeCanvasSliceBoundaries(
  totalHeightPx: number,
  pageHeightPx: number,
  rowRanges: Array<{ top: number; bottom: number }>,
): number[] {
  if (totalHeightPx <= 0 || pageHeightPx <= 0) {
    return [0];
  }

  const boundaries = [0];
  let pageStart = 0;

  while (pageStart < totalHeightPx - 1) {
    let cut = Math.min(pageStart + pageHeightPx, totalHeightPx);

    for (const row of rowRanges) {
      if (rowCrossesBoundary(row.top, row.bottom, cut)) {
        cut = Math.max(pageStart + 1, row.top);
        break;
      }
    }

    if (cut <= pageStart) {
      cut = Math.min(pageStart + pageHeightPx, totalHeightPx);
    }

    boundaries.push(cut);
    pageStart = cut;
  }

  if (boundaries[boundaries.length - 1] < totalHeightPx) {
    boundaries.push(totalHeightPx);
  }

  return boundaries;
}
