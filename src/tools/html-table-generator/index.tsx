import { useState } from 'react'

import { CopyButton } from '@/components/ui/CopyButton'
import { Checkbox, Input } from '@/components/ui/Form'
import { Button } from '@/components/ui/Button'
import { Icon } from '@/components/ui/Icon'
import { ToolPanel } from '@/tools/shared'
import { DownloadButton } from '@/tools/shared'

import { emptyGrid, tableHtml } from '@/lib/css-generators'

/** Build a simple HTML table with editable cells. */
export default function HtmlTableGenerator() {
  const [rows, setRows] = useState(3)
  const [columns, setColumns] = useState(4)
  const [header, setHeader] = useState(true)
  const [cells, setCells] = useState<string[][]>(() => emptyGrid(3, 4))
  const html = tableHtml(cells, header)

  function resize(newRows: number, newColumns: number) {
    setRows(newRows)
    setColumns(newColumns)
    setCells((current) =>
      Array.from({ length: newRows }, (_, row) =>
        Array.from({ length: newColumns }, (_, column) => current[row]?.[column] ?? `${String.fromCharCode(65 + column)}${row + 1}`),
      ),
    )
  }

  return (
    <div className="flex flex-col gap-5">
      <ToolPanel title="Table structure">
        <div className="flex flex-wrap items-end gap-3">
          <Input label="Rows" type="number" min={1} max={20} value={rows} onChange={(event) => resize(Math.min(20, Math.max(1, Number(event.target.value))), columns)} className="w-28" />
          <Input label="Columns" type="number" min={1} max={12} value={columns} onChange={(event) => resize(rows, Math.min(12, Math.max(1, Number(event.target.value))))} className="w-28" />
          <Checkbox label="First row is a header" checked={header} onChange={(event) => setHeader(event.target.checked)} />
        </div>
      </ToolPanel>

      <ToolPanel title="Edit cells">
        <div className="tz-scroll overflow-auto rounded-xl border border-line">
          <table className="w-full text-xs">
            <tbody>
              {cells.map((row, rowIndex) => (
                <tr key={rowIndex}>
                  {row.map((cell, columnIndex) => (
                    <td key={columnIndex} className="border border-line p-1">
                      <input
                        aria-label={`Cell ${rowIndex + 1}, ${columnIndex + 1}`}
                        value={cell}
                        onChange={(event) =>
                          setCells((current) =>
                            current.map((entry, r) => r === rowIndex ? entry.map((value, c) => c === columnIndex ? event.target.value : value) : entry),
                          )
                        }
                        className="w-full min-w-20 rounded-lg border border-transparent bg-transparent px-2 py-1.5 text-fg outline-none focus:border-brand"
                      />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </ToolPanel>

      <ToolPanel title="Generated HTML" actions={<CopyButton value={html} />}>
        <pre className="tz-scroll max-h-72 overflow-auto rounded-xl border border-line bg-surface-2/40 p-4 text-xs text-fg">{html}</pre>
        <div className="mt-3 flex flex-wrap gap-2">
          <DownloadButton text={html} filename="table.html" mimeType="text/html" label="Download HTML" size="md" />
          <Button variant="ghost" size="sm" onClick={() => setCells(emptyGrid(rows, columns))}>
            <Icon name="refresh" size={14} />
            Reset cells
          </Button>
        </div>
        <p className="mt-2 text-xs text-muted">Cell values are HTML-escaped, so pasted markup is shown as text rather than executed.</p>
      </ToolPanel>
    </div>
  )
}
