/** Contact sheet layout decisions, kept pure for testing. */

export interface SheetItem {
  name: string
  width: number
  height: number
  image: CanvasImageSource
}

export interface SheetCell {
  x: number
  y: number
  width: number
  height: number
}

export const LABEL_HEIGHT = 24
export const CELL_PADDING = 12

/** Fit an image into a thumbnail box while preserving its aspect ratio. */
export function fitInto(width: number, height: number, box: number): { width: number; height: number } {
  if (width <= 0 || height <= 0 || box <= 0) return { width: box, height: box }
  const ratio = Math.min(box / width, box / height)
  return { width: Math.round(width * ratio), height: Math.round(height * ratio) }
}

/** Compute sheet dimensions and one cell per item. */
export function sheetLayout(itemCount: number, columns: number, thumbSize: number, showLabels: boolean) {
  const cols = Math.max(1, Math.min(8, columns))
  const rows = Math.ceil(itemCount / cols)
  const cellWidth = thumbSize + CELL_PADDING * 2
  const cellHeight = thumbSize + CELL_PADDING * 2 + (showLabels ? LABEL_HEIGHT : 0)
  const cells: SheetCell[] = Array.from({ length: itemCount }, (_, index) => ({
    x: (index % cols) * cellWidth,
    y: Math.floor(index / cols) * cellHeight,
    width: cellWidth,
    height: cellHeight,
  }))
  return {
    width: cols * cellWidth,
    height: Math.max(1, rows) * cellHeight,
    cells,
  }
}

export function sheetName(format: 'png' | 'jpeg'): string {
  return `contact-sheet.${format === 'png' ? 'png' : 'jpg'}`
}
