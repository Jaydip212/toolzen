import { describe, expect, it } from 'vitest'

import { differenceData, differenceRatio, ratioLabel } from './logic'

describe('image difference', () => {
  const red = new Uint8ClampedArray([255, 0, 0, 255])
  const blue = new Uint8ClampedArray([0, 0, 255, 255])

  it('computes per-pixel mean absolute difference', () => {
    const diff = differenceData(red, blue)
    expect(diff[0]).toBeCloseTo(170, 0)
    expect(diff[3]).toBe(255)
  })

  it('returns zero for identical pixels', () => {
    expect(differenceRatio(differenceData(red, red))).toBe(0)
  })

  it('reports one differing pixel', () => {
    expect(differenceRatio(differenceData(red, blue))).toBe(1)
  })

  it('labels the ratio', () => {
    expect(ratioLabel(0.25)).toContain('25.0%')
  })
})
