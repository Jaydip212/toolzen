import { describe, expect, it } from 'vitest'

import {
  clusterRows,
  positionedItems,
  rowCells,
  tableSummary,
  tablesOnPage,
  tablesToRows,
} from './pdf-tables'

const item = (str: string, x: number, y: number) => ({ str, transform: [1, 0, 0, 1, x, y] })

describe('PDF table extraction', () => {
  it('keeps only positioned text items', () => {
    const items = positionedItems([
      item('Name', 10, 700),
      item('', 50, 700),
      { str: 'NoTransform' },
    ] as Array<Record<string, unknown>>)
    expect(items).toEqual([{ str: 'Name', x: 10, y: 700 }])
  })

  it('clusters items into rows by vertical position', () => {
    const rows = clusterRows([
      { str: 'A', x: 10, y: 700 },
      { str: 'B', x: 60, y: 699 },
      { str: 'C', x: 10, y: 650 },
    ])
    expect(rows).toHaveLength(2)
    expect(rows[0]!.cells.map((cell) => cell.str)).toEqual(['A', 'B'])
  })

  it('splits a row into columns on a horizontal gap', () => {
    const cells = rowCells({
      y: 700,
      cells: [
        { str: 'Name', x: 10, y: 700 },
        { str: 'Qty', x: 90, y: 700 },
      ],
    })
    expect(cells).toEqual(['Name', 'Qty'])
  })

  it('detects a multi-row table with ordinary line spacing and separates distant groups', () => {
    const items = [
      { str: 'Name', x: 10, y: 700 },
      { str: 'Qty', x: 90, y: 700 },
      { str: 'Pen', x: 10, y: 680 },
      { str: '2', x: 90, y: 680 },
      { str: 'Pad', x: 10, y: 660 },
      { str: '3', x: 90, y: 660 },
      { str: 'A paragraph far below', x: 10, y: 300 },
    ]
    const tables = tablesOnPage(items, 1)
    expect(tables).toHaveLength(1)
    expect(tables[0]!.page).toBe(1)
    expect(tables[0]!.rows[0]).toEqual(['Name', 'Qty'])
    expect(tables[0]!.rows).toHaveLength(3)
  })

  it('does not report ordinary paragraphs as tables', () => {
    const items = [
      { str: 'A sentence', x: 10, y: 700 },
      { str: 'Another sentence', x: 10, y: 680 },
    ]
    expect(tablesOnPage(items, 1)).toEqual([])
  })

  it('flattens tables with page markers', () => {
    expect(tablesToRows([{ page: 2, rows: [['A', 'B']], startY: 700 }])[0]).toEqual(['Page 2'])
  })

  it('reports honest expectations', () => {
    expect(tableSummary([])).toContain('No table-like regions')
    expect(tableSummary([{ page: 1, rows: [['a'], ['b']], startY: 700 }])).toContain('Review the preview')
  })
})
