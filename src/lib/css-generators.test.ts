import { describe, expect, it } from 'vitest'

import {
  animationCss,
  DEFAULT_TRANSFORM,
  emptyGrid,
  escapeHtml,
  flexboxCss,
  gridCss,
  tableHtml,
  transformCss,
} from './css-generators'

describe('CSS generators', () => {
  it('emits only non-default transforms', () => {
    expect(transformCss(DEFAULT_TRANSFORM)).toBe('transform: none;')
    expect(transformCss({ ...DEFAULT_TRANSFORM, rotate: 45 })).toContain('rotate(45deg)')
    expect(transformCss({ ...DEFAULT_TRANSFORM, scaleX: 2, scaleY: 0.5 })).toContain('scale(2, 0.5)')
  })

  it('includes keyframes and the animation declaration', () => {
    const css = animationCss({ preset: 'fade', duration: 2, delay: 0.5, timing: 'ease', iteration: '1', direction: 'normal' })
    expect(css).toContain('@keyframes tz-fade')
    expect(css).toContain('tz-fade 2s ease 0.5s 1 normal')
  })

  it('generates flex and grid declarations', () => {
    expect(flexboxCss({ direction: 'column', justify: 'center', align: 'start', wrap: 'wrap', gap: 8 })).toContain('flex-direction: column')
    expect(gridCss({ columns: 4, rows: 2, gap: 10, align: 'center' })).toContain('repeat(4, 1fr)')
  })

  it('escapes HTML cell content', () => {
    expect(escapeHtml('<b>&</b>')).toBe('&lt;b&gt;&amp;&lt;/b&gt;')
  })

  it('builds a valid table with a header row', () => {
    const html = tableHtml([['A', 'B'], ['1', '2']], true)
    expect(html).toContain('<th>A</th>')
    expect(html).toContain('<td>1</td>')
    expect(html.match(/<tr>/g)).toHaveLength(2)
  })

  it('creates bounded empty grids', () => {
    expect(emptyGrid(2, 3)).toHaveLength(2)
    expect(emptyGrid(2, 3)[0]).toHaveLength(3)
    expect(emptyGrid(99, 99)[0]).toHaveLength(12)
  })
})
