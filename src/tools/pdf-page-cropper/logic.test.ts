import { describe, expect, it } from 'vitest'

import { cropBox, DEFAULT_MARGINS, previewRect } from './logic'

describe('PDF page cropper', () => {
  it('converts percentage margins into a crop box', () => {
    const box = cropBox(600, 800, { left: 10, right: 10, top: 10, bottom: 10 })
    expect(box.x).toBe(60)
    expect(box.y).toBe(80)
    expect(box.width).toBe(480)
    expect(box.height).toBe(640)
  })

  it('keeps at least one point of crop area', () => {
    const box = cropBox(100, 100, { left: 50, right: 50, top: 50, bottom: 50 })
    expect(box.width).toBe(1)
    expect(box.height).toBe(1)
  })

  it('exposes preview percentages', () => {
    expect(previewRect(DEFAULT_MARGINS).left).toBe('10%')
  })
})
