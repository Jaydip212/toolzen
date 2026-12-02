import { describe, expect, it } from 'vitest'

import { blocksToText, extractBlocks, HTML_NOTE, wrapBlock } from './logic'

describe('HTML to PDF logic', () => {
  it('extracts headings, paragraphs and list items', () => {
    const blocks = extractBlocks('<h1>Title</h1><p>Hello world</p><ul><li>One</li><li>Two</li></ul>')
    expect(blocks.map((block) => block.kind)).toEqual(['heading', 'paragraph', 'list', 'list'])
    expect(blocks[0]!.level).toBe(1)
  })

  it('ignores scripts and styles', () => {
    const blocks = extractBlocks('<style>p{color:red}</style><script>alert(1)</script><p>Safe text</p>')
    expect(blocksToText(blocks)).toBe('Safe text')
  })

  it('falls back to body text', () => {
    expect(extractBlocks('<div>Just text in a div</div>')[0]!.text).toBe('Just text in a div')
  })

  it('renders readable preview text', () => {
    const text = blocksToText(extractBlocks('<h2>Heading</h2><li>Item</li>'))
    expect(text).toContain('## Heading')
    expect(text).toContain('- Item')
  })

  it('wraps long text without dropping words', () => {
    const lines = wrapBlock('one two three four', 9)
    expect(lines.join(' ')).toBe('one two three four')
    expect(lines.every((line) => line.length <= 9)).toBe(true)
  })

  it('states the visual-fidelity limitation', () => {
    expect(HTML_NOTE).toContain('not rendered')
  })
})
