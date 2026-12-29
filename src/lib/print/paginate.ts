export interface PageSlice {
  top: number;
  bottom: number;
}

/**
 * Cuts a tall document into pages. A page ends at a forced break, else before
 * a block that would be cut in two (table rows, `break-inside: avoid`), else
 * at the page height when one block alone is taller than a page.
 */
export function paginate(
  total: number,
  pageHeight: number,
  { forcedBreaks = [], keepTogether = [] }: { forcedBreaks?: readonly number[]; keepTogether?: readonly PageSlice[] } = {},
): PageSlice[] {
  // Sub-pixel layout: ignore differences below one pixel.
  const slack = 1;
  const pages: PageSlice[] = [];
  let top = 0;
  while (total - top > slack || pages.length === 0) {
    const forced = forcedBreaks.filter((y) => y > top + slack && y < total - slack).sort((a, b) => a - b)[0];
    let bottom = Math.min(top + pageHeight, total);
    if (forced !== undefined && forced <= bottom + slack) {
      bottom = forced;
    } else if (bottom < total) {
      // Moving the cut up can land inside another block, so repeat until clear.
      for (let cut: PageSlice | undefined; (cut = keepTogether.find((block) => block.top < bottom - slack && block.bottom > bottom + slack && block.top > top + slack));) {
        bottom = cut.top;
      }
    }
    pages.push({ top, bottom });
    if (bottom <= top) break;
    top = bottom;
  }
  return pages;
}
