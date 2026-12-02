import { describe, expect, it } from 'vitest'

import {
  clampFraction,
  pdfY,
  signatureHeight,
  signatureName,
  signatureWidth,
  validateSignatureImage,
} from './logic'

function imageFile(type: string, size = 1024): File {
  const file = new File(['x'], 'signature.png', { type })
  Object.defineProperty(file, 'size', { value: size })
  return file
}

describe('Sign PDF logic', () => {
  it('clamps placement fractions', () => {
    expect(clampFraction(-1)).toBe(0)
    expect(clampFraction(2)).toBe(1)
    expect(clampFraction(0.4)).toBe(0.4)
  })

  it('converts top-left Y to a PDF bottom-left coordinate', () => {
    expect(pdfY(800, { page: 1, x: 0, y: 0, width: 0.2 })).toBe(800)
    expect(pdfY(800, { page: 1, x: 0, y: 1, width: 0.2 })).toBe(0)
  })

  it('sizes a signature within the page', () => {
    expect(signatureWidth(600, 0.3)).toBe(180)
    expect(signatureWidth(600, 10)).toBe(600)
    expect(signatureHeight(180, 300, 100)).toBe(60)
  })

  it('validates signature images', () => {
    expect(validateSignatureImage(imageFile('image/png'))).toEqual({ ok: true })
    expect(validateSignatureImage(imageFile('image/gif')).ok).toBe(false)
    expect(validateSignatureImage(imageFile('image/png', 11 * 1024 * 1024)).ok).toBe(false)
  })

  it('names the output', () => {
    expect(signatureName('contract.pdf')).toBe('contract-signed.pdf')
  })
})
