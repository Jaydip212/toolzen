import { useState } from 'react'

import { DownloadButton, FileDrop, SegmentedControl, ToolPanel } from '@/tools/shared'
import { Button } from '@/components/ui/Button'
import { Icon } from '@/components/ui/Icon'
import { Spinner } from '@/components/ui/Spinner'
import { Input } from '@/components/ui/Form'
import { StatTile } from '@/components/tools/StatTile'
import { readPdfHeader, parsePageGroups } from '@/lib/pdf'
import { openForRendering, renderPage } from '@/lib/pdf-render'
import { formatBytes } from '@/lib/utils'

import { DPI_OPTIONS, dataUrlBytes, scanSummary, scannedName, targetWidth, type ScanDpi } from './logic'

const DPI_LABELS = DPI_OPTIONS.map((dpi) => ({ value: String(dpi), label: `${dpi} DPI` }))

/** Rasterise selected PDF pages into a new PDF made only of page images. */
export default function PdfToScanned() {
  const [file, setFile] = useState<File | null>(null)
  const [pageCount, setPageCount] = useState<number | null>(null)
  const [dpi, setDpi] = useState<ScanDpi>(150)
  const [range, setRange] = useState('')
  const [quality, setQuality] = useState(0.8)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<{ blob: Blob; name: string; pages: number } | null>(null)

  async function handleFile(files: File[]) {
    const chosen = files[0] ?? null
    setFile(chosen)
    setResult(null)
    setError(null)
    setPageCount(null)
    setRange('')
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
      setRange(`1-${opened.numPages}`)
      await opened.destroy?.()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'That PDF could not be opened.')
    }
  }

  async function handleBuild() {
    if (!file || pageCount === null) return
    const parsed = parsePageGroups(range, pageCount)
    if (!parsed.ok) {
      setError(parsed.error ?? 'Enter a valid page range.')
      return
    }
    setBusy(true)
    setError(null)
    setResult(null)
    let opened: Awaited<ReturnType<typeof openForRendering>> | null = null
    try {
      const bytes = new Uint8Array(await file.arrayBuffer())
      opened = await openForRendering(bytes)
      const { PDFDocument } = await import('pdf-lib')
      const output = await PDFDocument.create()
      output.setProducer('TOOLZEN')

      for (const pageNumber of parsed.selected) {
        const page = await opened.getPage(pageNumber)
        const viewport = page.getViewport({ scale: 1 })
        const width = targetWidth(viewport.width, dpi)
        const rendered = await renderPage(opened, pageNumber, width, 'image/jpeg', quality)
        const image = await output.embedJpg(dataUrlBytes(rendered.dataUrl))
        const ratio = viewport.height / viewport.width
        const pageDoc = output.addPage([viewport.width, viewport.height])
        pageDoc.drawImage(image, { x: 0, y: 0, width: viewport.width, height: viewport.width * ratio })
      }

      const saved = await output.save()
      setResult({
        blob: new Blob([saved.buffer as ArrayBuffer], { type: 'application/pdf' }),
        name: scannedName(file.name),
        pages: parsed.selected.length,
      })
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'The scanned PDF could not be built.')
    } finally {
      void opened?.destroy?.()
      setBusy(false)
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <ToolPanel title="Choose the PDF" description="Each selected page becomes a page image in a new PDF.">
        <FileDrop
          accept="application/pdf,.pdf"
          label="Drop a PDF here, or choose one"
          hint="Processed in this tab — never uploaded."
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

      {file && pageCount !== null && (
        <ToolPanel title="Rendering options">
          <SegmentedControl
            label="Resolution"
            options={DPI_LABELS}
            value={String(dpi)}
            onChange={(value) => setDpi(Number(value) as ScanDpi)}
          />
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <Input
              label="Pages to rasterise"
              value={range}
              onChange={(event) => setRange(event.target.value)}
              hint={`Example: 1-3, 5. This PDF has ${pageCount} pages.`}
            />
            <Input
              label={`JPEG quality — ${Math.round(quality * 100)}%`}
              type="number"
              min={0.4}
              max={1}
              step={0.05}
              value={quality}
              onChange={(event) => setQuality(Math.min(1, Math.max(0.4, Number(event.target.value))))}
            />
          </div>
          <p className="mt-3 text-xs leading-relaxed text-muted">
            {scanSummary(parsePageGroups(range, pageCount).selected.length, dpi)}
          </p>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <Button onClick={() => void handleBuild()} disabled={busy} size="lg">
              {busy ? <Spinner size={16} label="Rendering" /> : <Icon name="scan" size={16} />}
              {busy ? 'Rendering pages…' : 'Build scanned PDF'}
            </Button>
          </div>
        </ToolPanel>
      )}

      {error && (
        <p role="alert" className="rounded-xl border border-danger/30 bg-danger/8 px-4 py-3 text-sm text-danger">
          {error}
        </p>
      )}

      {result && (
        <ToolPanel title="Scanned PDF ready" className="border-success/30">
          <div className="flex flex-wrap items-center gap-3">
            <DownloadButton blob={result.blob} filename={result.name} label="Download the PDF" size="md" />
            <span className="text-sm text-muted">
              {formatBytes(result.blob.size)} — {result.pages} page{result.pages === 1 ? '' : 's'}
            </span>
          </div>
        </ToolPanel>
      )}
    </div>
  )
}
