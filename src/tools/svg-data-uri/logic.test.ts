import { describe, expect, it } from 'vitest'

import { svgDataUri, unsafeSvg } from './logic'

describe('SVG to data URI', () => {
  it('encodes SVG markup', () => {
    const uri = svgDataUri('<svg xmlns="http://www.w3.org/2000/svg"></svg>')
    expect(uri).toContain('data:image/svg+xml;charset=utf-8,')
    expect(decodeURIComponent(uri.split(',')[1]!)).toContain('<svg')
  })

  it('returns empty for blank input', () => {
    expect(svgDataUri('   ')).toBe('')
  })

  it('detects active content', () => {
    expect(unsafeSvg('<svg><script>alert(1)</script></svg>')).toBe(true)
    expect(unsafeSvg('<svg onload="x()">')).toBe(true)
    expect(unsafeSvg('<svg><circle/></svg>')).toBe(false)
  })
})
