/** Pure placement and validation helpers for visual PDF signatures. */

export type SignatureMode = 'draw' | 'type' | 'upload'

export interface SignaturePlacement {
  page: number
  /** Fractions of the page, 0..1. */
  x: number
  y: number
  width: number
}

export function clampFraction(value: number): number {
  return Math.min(1, Math.max(0, value))
}

/** Convert a top-left fraction into a PDF bottom-left y coordinate. */
export function pdfY(pageHeight: number, placement: SignaturePlacement): number {
  return pageHeight * (1 - clampFraction(placement.y))
}

/** Signature width in points, with a sensible minimum and page cap. */
export function signatureWidth(pageWidth: number, fraction: number): number {
  const width = pageWidth * clampFraction(fraction)
  return Math.min(pageWidth, Math.max(24, width))
}

/** Height from the signature image aspect ratio. */
export function signatureHeight(width: number, imageWidth: number, imageHeight: number): number {
  if (imageWidth <= 0 || imageHeight <= 0) return width * 0.4
  return width * (imageHeight / imageWidth)
}

export function signatureName(source: string): string {
  const dot = source.lastIndexOf('.')
  const stem = dot > 0 ? source.slice(0, dot) : source
  return `${stem}-signed.pdf`
}

export function validateSignatureImage(file: File): { ok: true } | { ok: false; error: string } {
  if (!/^image\/(png|jpeg|webp)$/.test(file.type)) {
    return { ok: false, error: 'Upload a PNG, JPG or WebP signature image.' }
  }
  if (file.size > 10 * 1024 * 1024) {
    return { ok: false, error: 'Signature images must be under 10 MB.' }
  }
  return { ok: true }
}
