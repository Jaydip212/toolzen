/** Page-size definitions and fit arithmetic for the PDF page size converter. */

export interface PageSize { id: string; label: string; width: number; height: number }

export const PAGE_SIZES: PageSize[] = [
  { id: 'a4', label: 'A4', width: 595.28, height: 841.89 },
  { id: 'a3', label: 'A3', width: 841.89, height: 1190.55 },
  { id: 'letter', label: 'US Letter', width: 612, height: 792 },
  { id: 'legal', label: 'US Legal', width: 612, height: 1008 },
]

/** Fit one page into another, centred, preserving aspect ratio. */
export function fitPage(
  sourceWidth: number,
  sourceHeight: number,
  targetWidth: number,
  targetHeight: number,
  margin: number,
): { width: number; height: number; x: number; y: number; scale: number } {
  const usableW = Math.max(1, targetWidth - margin * 2)
  const usableH = Math.max(1, targetHeight - margin * 2)
  const scale = Math.min(usableW / sourceWidth, usableH / sourceHeight)
  const width = sourceWidth * scale
  const height = sourceHeight * scale
  return {
    width,
    height,
    x: (targetWidth - width) / 2,
    y: (targetHeight - height) / 2,
    scale,
  }
}

export function pageSizeById(id: string): PageSize | undefined {
  return PAGE_SIZES.find((size) => size.id === id)
}
