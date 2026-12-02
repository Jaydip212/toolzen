import { describe, expect, it } from 'vitest'

import { fitInto, sheetLayout, sheetName } from './logic'

describe('contact sheet layout', () => {
  it('fits images without changing aspect ratio', () => {
    expect(fitInto(200, 100, 100)).toEqual({ width: 100, height: 50 })
    expect(fitInto(100, 200, 100)).toEqual({ width: 50, height: 100 })
  })

  it('lays out cells in columns', () => {
    const layout = sheetLayout(5, 3, 100, true)
    expect(layout.cells).toHaveLength(5)
    expect(layout.cells[3]!.x).toBe(0)
    expect(layout.cells[3]!.y).toBeGreaterThan(0)
  })

  it('adds label space when labels are shown', () => {
    const withLabels = sheetLayout(2, 2, 100, true)
    const without = sheetLayout(2, 2, 100, false)
    expect(withLabels.height).toBeGreaterThan(without.height)
  })

  it('names output by format', () => {
    expect(sheetName('png')).toBe('contact-sheet.png')
    expect(sheetName('jpeg')).toBe('contact-sheet.jpg')
  })
})
