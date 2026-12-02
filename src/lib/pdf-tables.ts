/**
 * Heuristic table extraction from positioned PDF text items.
 *
 * A PDF stores text as positioned glyph runs, not as cells. This module
 * clusters those runs into rows by their vertical coordinate, then into
 * columns by horizontal gaps, and treats long vertical gaps as table
 * boundaries. The result is a best-effort grid that the user can inspect
 * before downloading — the UI says so rather than promising a perfect table.
 */

export interface PositionedItem {
  str: string
  x: number
  y: number
}

/** Convert pdfjs text items into the positioned subset used here. */
export function positionedItems(items: Array<Record<string, unknown>>): PositionedItem[] {
  const result: PositionedItem[] = []
  for (const item of items) {
    if (typeof item.str !== 'string' || item.str.trim() === '') continue
    const transform = item.transform
    if (!Array.isArray(transform) || transform.length < 6) continue
    const x = Number(transform[4])
    const y = Number(transform[5])
    if (!Number.isFinite(x) || !Number.isFinite(y)) continue
    result.push({ str: item.str, x, y })
  }
  return result
}

interface Row {
  y: number
  cells: PositionedItem[]
}

/** Group positioned items into rows sharing a baseline. */
export function clusterRows(items: PositionedItem[], tolerance = 3): Row[] {
  const sorted = [...items].sort((a, b) => b.y - a.y)
  const rows: Row[] = []
  for (const item of sorted) {
    const row = rows.find((candidate) => Math.abs(candidate.y - item.y) <= tolerance)
    if (row) {
      row.cells.push(item)
    } else {
      rows.push({ y: item.y, cells: [item] })
    }
  }
  for (const row of rows) row.cells.sort((a, b) => a.x - b.x)
  return rows.sort((a, b) => b.y - a.y)
}

/** Split one row into columns wherever the horizontal gap is large. */
export function rowCells(row: Row, gap = 12): string[] {
  const cells: string[] = []
  let current = ''
  let previousRight = -Infinity
  for (const item of row.cells) {
    if (current !== '' && item.x - previousRight > gap) {
      cells.push(current)
      current = ''
    }
    current += (current === '' ? '' : ' ') + item.str.trim()
    previousRight = item.x + item.str.length * 5
  }
  if (current !== '') cells.push(current)
  return cells.map((cell) => cell.replace(/\s+/g, ' ').trim()).filter(Boolean)
}

/** A detected grid plus the page it came from. */
export interface DetectedTable {
  page: number
  rows: string[][]
  startY: number
}

/**
 * Detect tables on one page.
 *
 * Rows separated by more than `breakGap` form separate tables. Each table
 * must have at least two rows and one row with two or more columns, which
 * keeps ordinary paragraphs from being reported as tables.
 */
export function tablesOnPage(
  items: PositionedItem[],
  pageNumber: number,
  gap = 12,
  breakGap = 24,
): DetectedTable[] {
  const rows = clusterRows(items)
  if (rows.length === 0) return []

  // A fixed threshold mistakes normal line spacing for a table boundary. Use
  // the median row spacing as the baseline and only break on a clearly larger
  // gap, with the caller's value as a floor.
  const gaps = rows
    .slice(1)
    .map((row, index) => rows[index]!.y - row.y)
    .filter((gap) => gap > 0)
    .sort((a, b) => a - b)
  const medianGap = gaps.length > 0 ? gaps[Math.floor(gaps.length / 2)]! : breakGap
  const limit = Math.max(breakGap, medianGap * 2.5)

  const groups: Row[][] = []
  let current: Row[] = []
  for (let index = 0; index < rows.length; index += 1) {
    const row = rows[index]!
    if (current.length > 0) {
      const previous = current[current.length - 1]!
      if (previous.y - row.y > limit) {
        groups.push(current)
        current = []
      }
    }
    current.push(row)
  }
  if (current.length > 0) groups.push(current)

  const tables: DetectedTable[] = []
  for (const group of groups) {
    const grid = group.map((row) => rowCells(row, gap))
    const hasColumns = grid.some((row) => row.length >= 2)
    if (grid.length >= 2 && hasColumns) {
      tables.push({ page: pageNumber, rows: grid, startY: group[0]!.y })
    }
  }
  return tables
}

/** Flatten all detected tables into rows with a page marker column. */
export function tablesToRows(tables: DetectedTable[]): string[][] {
  const rows: string[][] = []
  for (const table of tables) {
    rows.push([`Page ${table.page}`])
    rows.push(...table.rows)
    rows.push([])
  }
  return rows
}

/** A short honest description of what was detected. */
export function tableSummary(tables: DetectedTable[]): string {
  const totalRows = tables.reduce((sum, table) => sum + table.rows.length, 0)
  const pages = new Set(tables.map((table) => table.page)).size
  if (tables.length === 0) {
    return 'No table-like regions were detected. You can still download the raw page text.'
  }
  return (
    `${tables.length} table${tables.length === 1 ? '' : 's'} detected on ${pages} page${pages === 1 ? '' : 's'}, ` +
    `${totalRows} row${totalRows === 1 ? '' : 's'} in total. Review the preview before downloading — ` +
    'PDF tables are positioned text, so column boundaries are inferred.'
  )
}
