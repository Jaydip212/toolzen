/** Pure helpers for rasterising PDF pages into an image-only PDF. */

export const DPI_OPTIONS = [72, 150, 200, 300] as const
export type ScanDpi = (typeof DPI_OPTIONS)[number]

export function targetWidth(pageWidthPoints: number, dpi: number): number {
  return Math.max(1, Math.round((pageWidthPoints / 72) * dpi))
}

/** Decode a canvas data URL into bytes without a network request. */
export function dataUrlBytes(dataUrl: string): Uint8Array {
  const comma = dataUrl.indexOf(',')
  if (comma < 0) throw new Error('The rendered page was not a data URL.')
  const payload = dataUrl.slice(comma + 1)
  const binary = atob(payload)
  const bytes = new Uint8Array(binary.length)
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index)
  return bytes
}

export function scannedName(source: string): string {
  const dot = source.lastIndexOf('.')
  const stem = dot > 0 ? source.slice(0, dot) : source
  return `${stem}-scanned.pdf`
}

export function scanSummary(pages: number, dpi: number): string {
  return (
    `${pages} page${pages === 1 ? '' : 's'} rendered at ${dpi} DPI. ` +
    'The result contains page images, so its text will no longer be selectable or searchable.'
  )
}
