/** HTML text extraction for the browser-side HTML-to-PDF tool. */

export interface HtmlBlock {
  kind: 'heading' | 'paragraph' | 'list' | 'quote' | 'code'
  text: string
  level?: number
}

/** Extract readable text blocks. Scripts, styles and other hidden nodes are ignored. */
export function extractBlocks(html: string): HtmlBlock[] {
  const document = new DOMParser().parseFromString(html, 'text/html')
  document.querySelectorAll('script,style,noscript,svg,iframe').forEach((node) => node.remove())
  const blocks: HtmlBlock[] = []

  const append = (node: Element, kind: HtmlBlock['kind'], level?: number) => {
    const text = (node.textContent ?? '').replace(/\s+/g, ' ').trim()
    if (text) blocks.push({ kind, text, level })
  }

  document.querySelectorAll('h1,h2,h3,h4,h5,h6,p,li,blockquote,pre').forEach((node) => {
    switch (node.tagName.toLowerCase()) {
      case 'h1':
      case 'h2':
      case 'h3':
      case 'h4':
      case 'h5':
      case 'h6':
        append(node, 'heading', Number(node.tagName.slice(1)))
        break
      case 'li':
        append(node, 'list')
        break
      case 'blockquote':
        append(node, 'quote')
        break
      case 'pre':
        append(node, 'code')
        break
      default:
        append(node, 'paragraph')
    }
  })

  if (blocks.length === 0) {
    const body = document.body?.textContent?.replace(/\s+/g, ' ').trim() ?? ''
    if (body) blocks.push({ kind: 'paragraph', text: body })
  }
  return blocks
}

/** Plain-text view of the extracted content. */
export function blocksToText(blocks: HtmlBlock[]): string {
  return blocks
    .map((block) => {
      if (block.kind === 'heading') return `${'#'.repeat(block.level ?? 1)} ${block.text}`
      if (block.kind === 'list') return `- ${block.text}`
      if (block.kind === 'quote') return `> ${block.text}`
      return block.text
    })
    .join('\n\n')
}

/**
 * Wrap one block into lines of at most `width` characters.
 * Long words are broken rather than dropped.
 */
export function wrapBlock(text: string, width: number): string[] {
  const lines: string[] = []
  let current = ''
  for (const word of text.split(/\s+/).filter(Boolean)) {
    if (current === '') current = word
    else if (`${current} ${word}`.length <= width) current = `${current} ${word}`
    else {
      lines.push(current)
      current = word
    }
    while (current.length > width) {
      lines.push(current.slice(0, width))
      current = current.slice(width)
    }
  }
  if (current !== '') lines.push(current)
  return lines
}

/** A short honest note shown next to the tool. */
export const HTML_NOTE =
  'This tool lays out the text content of HTML with standard PDF fonts. CSS styling, images, tables, columns and embedded media are not rendered — use your browser’s Print to PDF when visual fidelity matters.'
