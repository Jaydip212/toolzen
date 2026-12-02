/** Encode SVG markup as a data URI without touching the network. */

export function svgDataUri(svg: string): string {
  const trimmed = svg.trim()
  if (trimmed === '') return ''
  const compact = trimmed.replace(/\s+/g, ' ').replace(/\s*([=<>])\s*/g, '$1')
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(compact)}`
}

/** Reject markup that tries to run scripts when the SVG is previewed. */
export function unsafeSvg(svg: string): boolean {
  return /<script|on\w+\s*=|javascript:/i.test(svg)
}
