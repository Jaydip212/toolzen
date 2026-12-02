/** Pure CSS/HTML generation helpers for the design playgrounds. */

export interface TransformValues {
  rotate: number
  scaleX: number
  scaleY: number
  translateX: number
  translateY: number
  skewX: number
  skewY: number
}

export const DEFAULT_TRANSFORM: TransformValues = {
  rotate: 0,
  scaleX: 1,
  scaleY: 1,
  translateX: 0,
  translateY: 0,
  skewX: 0,
  skewY: 0,
}

export function transformCss(values: TransformValues): string {
  const parts: string[] = []
  if (values.translateX || values.translateY) {
    parts.push(`translate(${values.translateX}px, ${values.translateY}px)`)
  }
  if (values.rotate) parts.push(`rotate(${values.rotate}deg)`)
  if (values.skewX || values.skewY) parts.push(`skew(${values.skewX}deg, ${values.skewY}deg)`)
  if (values.scaleX !== 1 || values.scaleY !== 1) parts.push(`scale(${values.scaleX}, ${values.scaleY})`)
  return parts.length > 0 ? `transform: ${parts.join(' ')};` : 'transform: none;'
}

export interface AnimationOptions {
  preset: 'fade' | 'slide' | 'pulse' | 'spin'
  duration: number
  delay: number
  timing: string
  iteration: string
  direction: string
}

const KEYFRAMES: Record<AnimationOptions['preset'], string> = {
  fade: '@keyframes tz-fade { from { opacity: 0; } to { opacity: 1; } }',
  slide: '@keyframes tz-slide { from { transform: translateX(-40px); opacity: 0; } to { transform: translateX(0); opacity: 1; } }',
  pulse: '@keyframes tz-pulse { 0%, 100% { transform: scale(1); } 50% { transform: scale(1.12); } }',
  spin: '@keyframes tz-spin { to { transform: rotate(360deg); } }',
}

export function animationCss(options: AnimationOptions): string {
  const name = `tz-${options.preset}`
  return [
    KEYFRAMES[options.preset],
    `.animated {\n  animation: ${name} ${options.duration}s ${options.timing} ${options.delay}s ${options.iteration} ${options.direction};\n}`,
  ].join('\n\n')
}

export interface FlexOptions {
  direction: string
  justify: string
  align: string
  wrap: string
  gap: number
}

export function flexboxCss(options: FlexOptions): string {
  return [
    '.container {',
    '  display: flex;',
    `  flex-direction: ${options.direction};`,
    `  justify-content: ${options.justify};`,
    `  align-items: ${options.align};`,
    `  flex-wrap: ${options.wrap};`,
    `  gap: ${options.gap}px;`,
    '}',
  ].join('\n')
}

export interface GridOptions {
  columns: number
  rows: number
  gap: number
  align: string
}

export function gridCss(options: GridOptions): string {
  return [
    '.container {',
    '  display: grid;',
    `  grid-template-columns: repeat(${Math.max(1, options.columns)}, 1fr);`,
    `  grid-template-rows: repeat(${Math.max(1, options.rows)}, minmax(60px, auto));`,
    `  gap: ${options.gap}px;`,
    `  align-items: ${options.align};`,
    '}',
  ].join('\n')
}

/** Escape text placed into HTML table cells. */
export function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

/** Build a complete HTML table from a grid of cell strings. */
export function tableHtml(cells: string[][], headerRow: boolean): string {
  if (cells.length === 0) return ''
  const lines = ['<table>']
  cells.forEach((row, rowIndex) => {
    const tag = headerRow && rowIndex === 0 ? 'th' : 'td'
    lines.push('  <tr>')
    row.forEach((cell) => lines.push(`    <${tag}>${escapeHtml(cell)}</${tag}>`))
    lines.push('  </tr>')
  })
  lines.push('</table>')
  return lines.join('\n')
}

/** Build a 2D grid of empty cells. */
export function emptyGrid(rows: number, columns: number): string[][] {
  return Array.from({ length: Math.max(1, Math.min(20, rows)) }, (_, row) =>
    Array.from({ length: Math.max(1, Math.min(12, columns)) }, (_, column) =>
      headerLabel(column, row),
    ),
  )
}

function headerLabel(column: number, row: number): string {
  return `${String.fromCharCode(65 + (column % 26))}${row + 1}`
}
