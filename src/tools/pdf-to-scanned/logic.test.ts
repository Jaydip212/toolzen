import { describe, expect, it } from 'vitest'

import { dataUrlBytes, scannedName, scanSummary, targetWidth } from './logic'

describe('PDF to scanned PDF logic', () => {
  it('scales page width from points to the requested DPI', () => {
    expect(targetWidth(612, 72)).toBe(612)
    expect(targetWidth(612, 150)).toBe(1275)
  })

  it('decodes a canvas data URL into bytes', () => {
    const dataUrl = `data:text/plain;base64,${btoa('hello')}`
    expect(new TextDecoder().decode(dataUrlBytes(dataUrl))).toBe('hello')
  })

  it('rejects a malformed data URL', () => {
    expect(() => dataUrlBytes('not-a-data-url')).toThrow()
  })

  it('names the output', () => {
    expect(scannedName('report.pdf')).toBe('report-scanned.pdf')
  })

  it('states that text is lost', () => {
    expect(scanSummary(2, 150)).toContain('no longer be selectable')
  })
})
