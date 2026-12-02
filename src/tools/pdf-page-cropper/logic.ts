/** Crop rectangle arithmetic for the PDF page cropper. */

export interface Margins { left: number; right: number; top: number; bottom: number }

export const DEFAULT_MARGINS: Margins = { left: 10, right: 10, top: 10, bottom: 10 }

/** Convert percentage margins into a PDF crop box in bottom-left coordinates. */
export function cropBox(width: number, height: number, margins: Margins) {
  const x = width * (margins.left / 100)
  const right = width * (margins.right / 100)
  const top = height * (margins.top / 100)
  const bottom = height * (margins.bottom / 100)
  return {
    x,
    y: bottom,
    width: Math.max(1, width - x - right),
    height: Math.max(1, height - top - bottom),
  }
}

/** The same crop rectangle in top-left percentages, for the preview overlay. */
export function previewRect(margins: Margins) {
  return {
    left: `${margins.left}%`,
    top: `${margins.top}%`,
    right: `${margins.right}%`,
    bottom: `${margins.bottom}%`,
  }
}
