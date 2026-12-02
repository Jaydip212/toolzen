import { describe, expect, it } from 'vitest'

import { fitPage, PAGE_SIZES, pageSizeById } from './logic'

describe('PDF page size converter', () => {
  it('lists real page sizes in points', () => {
    expect(pageSizeById('a4')?.width).toBeCloseTo(595.28)
    expect(pageSizeById('letter')?.height).toBe(792)
    expect(PAGE_SIZES.length).toBeGreaterThanOrEqual(4)
  })

  it('fits content inside a page and centres it', () => {
    const box = fitPage(612, 792, 595.28, 841.89, 36)
    expect(box.scale).toBeLessThan(1)
    expect(box.width).toBeLessThanOrEqual(595.28 - 72)
    expect(box.x).toBeCloseTo((595.28 - box.width) / 2)
  })

  it('never produces a negative usable area', () => {
    const box = fitPage(100, 100, 50, 50, 100)
    expect(box.width).toBeGreaterThan(0)
  })
})
