import { useCallback, useState } from 'react'

import { DownloadButton, FileDrop, ToolPanel } from '@/tools/shared'
import { Button } from '@/components/ui/Button'
import { Icon } from '@/components/ui/Icon'
import { Spinner } from '@/components/ui/Spinner'
import { StatTile } from '@/components/tools/StatTile'
import { readPdfHeader } from '@/lib/pdf'
import { openForRendering, pageTextItems } from '@/lib/pdf-render'
import { positionedItems, tableSummary, tablesOnPage, tablesToRows, type DetectedTable } from '@/lib/pdf-tables'
import { formatBytes } from '@/lib/utils'

/** Extract table-like text regions from a PDF and write a real XLSX file. */
export default function PdfToExcel() {
  const [file, setFile] = useState<File | null>(null)
  const [pageCount, setPageCount] = useState<number | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [tables, setTables] = useState<DetectedTable[]>([])
  const [result, setResult] = useState<{ blob: Blob; name: string } | null>(null)

  const handleFile = useCallback(async (files: File[]) => {
    const chosen = files[0] ?? null
    setFile(chosen)
    setTables([])
    setResult(null)
    setError(null)
    setPageCount(null)
    if (!chosen) return
    try {
      const bytes = new Uint8Array(await chosen.arrayBuffer())
      const header = readPdfHeader(bytes)
      if (!header.ok) {
        setError(header.error ?? 'That file could not be read as a PDF.')
        return
      }
      const opened = await openForRendering(bytes)
      setPageCount(opened.numPages)
      await opened.destroy?.()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'That PDF could not be opened.')
    }
  }, [])

  async function handleExtract() {
    if (!file) return
    setBusy(true)
    setError(null)
    setTables([])
    setResult(null)
    let opened: Awaited<ReturnType<typeof openForRendering>> | null = null
    try {
      const bytes = new Uint8Array(await file.arrayBuffer())
      opened = await openForRendering(bytes)
      const found: DetectedTable[] = []
      for (let page = 1; page <= opened.numPages; page += 1) {
        const items = await pageTextItems(opened, page)
        found.push(...tablesOnPage(positionedItems(items as Array<Record<string, unknown>>), page))
      }
      setTables(found)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'The tables could not be extracted.')
    } finally {
      void opened?.destroy?.()
      setBusy(false)
    }
  }

  async function handleBuild() {
    if (!file) return
    setBusy(true)
    setError(null)
    setResult(null)
    try {
      const ExcelJS = (await import('exceljs')).default
      const workbook = new ExcelJS.Workbook()
      workbook.creator = 'TOOLZEN'
      workbook.created = new Date()
      const sheet = workbook.addWorksheet('Extracted tables')
      for (const row of tablesToRows(tables)) sheet.addRow(row)
      const headerRow = sheet.getRow(2)
      headerRow.font = { bold: true }
      sheet.columns.forEach((column) => {
        column.width = 22
      })
      const buffer = await workbook.xlsx.writeBuffer()
      setResult({
        blob: new Blob([buffer as ArrayBuffer], {
          type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        }),
        name: `${file.name.replace(/\.pdf$/i, '')}-tables.xlsx`,
      })
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'The spreadsheet could not be built.')
    } finally {
      setBusy(false)
    }
  }

  const grid = tablesToRows(tables)

  return (
    <div className="flex flex-col gap-5">
      <ToolPanel title="Choose the PDF" description="Read in this tab. Nothing is uploaded.">
        <FileDrop
          accept="application/pdf,.pdf"
          label="Drop a PDF here, or choose one"
          hint="Text-based PDFs give the best table detection."
          maxFileSizeBytes={50 * 1024 * 1024}
          onFiles={(files) => void handleFile(files)}
        />
        {file && pageCount !== null && (
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <StatTile label="File" value={file.name} />
            <StatTile label="Pages" value={String(pageCount)} />
          </div>
        )}
      </ToolPanel>

      <div className="flex flex-wrap items-center gap-3">
        <Button onClick={() => void handleExtract()} disabled={busy || !file} size="lg">
          {busy ? <Spinner size={16} label="Reading" /> : <Icon name="table" size={16} />}
          {busy ? 'Reading tables…' : 'Detect tables'}
        </Button>
      </div>

      {error && (
        <p role="alert" className="rounded-xl border border-danger/30 bg-danger/8 px-4 py-3 text-sm text-danger">
          {error}
        </p>
      )}

      {tables.length > 0 && (
        <ToolPanel title="Detected tables" description={tableSummary(tables)}>
          <div className="tz-scroll max-h-96 overflow-auto rounded-xl border border-line">
            <table className="min-w-full text-left text-xs">
              <tbody>
                {grid.map((row, rowIndex) => (
                  <tr key={rowIndex} className="border-b border-line last:border-0">
                    {row.map((cell, cellIndex) => (
                      <td key={cellIndex} className="whitespace-nowrap border-r border-line px-3 py-2 last:border-0">
                        {cell}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <Button onClick={() => void handleBuild()} disabled={busy} size="md">
              <Icon name="download" size={16} />
              Build the XLSX
            </Button>
            <span className="text-xs text-muted">A real .xlsx workbook, not a renamed CSV.</span>
          </div>
        </ToolPanel>
      )}

      {tables.length === 0 && file && pageCount !== null && !error && !busy && (
        <div className="tz-card p-5 text-sm text-muted">
          No tables have been detected yet. Press “Detect tables” to read the page text.
        </div>
      )}

      {result && (
        <ToolPanel title="Workbook ready" className="border-success/30">
          <div className="flex flex-wrap items-center gap-3">
            <DownloadButton blob={result.blob} filename={result.name} label="Download the XLSX" size="md" />
            <span className="text-sm text-muted">{formatBytes(result.blob.size)}</span>
          </div>
          <p className="mt-3 text-xs text-muted">
            Column boundaries are inferred from text positions, so review the sheet. A scanned PDF has no text layer
            and cannot produce table cells without OCR.
          </p>
        </ToolPanel>
      )}
    </div>
  )
}
