import { useState } from 'react'

import { DownloadButton, FileDrop, SegmentedControl, ToolPanel } from '@/tools/shared'
import { Button } from '@/components/ui/Button'
import { Icon } from '@/components/ui/Icon'
import { Input } from '@/components/ui/Form'
import { Spinner } from '@/components/ui/Spinner'
import { StatTile } from '@/components/tools/StatTile'
import { readPdfHeader } from '@/lib/pdf'
import { openForRendering } from '@/lib/pdf-render'
import { formatBytes } from '@/lib/utils'

import { fitPage, PAGE_SIZES, pageSizeById } from './logic'

/** Reflow PDF pages onto a different page size, keeping content vector where possible. */
export default function PdfPageSizeConverter() {
  const [file, setFile] = useState<File | null>(null)
  const [pageCount, setPageCount] = useState<number | null>(null)
  const [size, setSize] = useState('a4')
  const [custom, setCustom] = useState({ width: 600, height: 800 })
  const [margin, setMargin] = useState(36)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<{ blob: Blob; name: string } | null>(null)

  async function handleFile(files: File[]) {
    const chosen = files[0] ?? null
    setFile(chosen); setResult(null); setError(null); setPageCount(null)
    if (!chosen) return
    try {
      const bytes = new Uint8Array(await chosen.arrayBuffer())
      const header = readPdfHeader(bytes)
      if (!header.ok) { setError(header.error ?? 'That file could not be read as a PDF.'); return }
      const opened = await openForRendering(bytes)
      setPageCount(opened.numPages)
      await opened.destroy?.()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'That PDF could not be opened.')
    }
  }

  async function handleConvert() {
    if (!file) return
    setBusy(true); setError(null); setResult(null)
    try {
      const bytes = new Uint8Array(await file.arrayBuffer())
      const { PDFDocument } = await import('pdf-lib')
      const source = await PDFDocument.load(bytes)
      const preset = pageSizeById(size)
      const width = preset?.width ?? custom.width
      const height = preset?.height ?? custom.height
      const output = await PDFDocument.create()
      output.setProducer('TOOLZEN')
      for (const sourcePage of source.getPages()) {
        const { width: sourceW, height: sourceH } = sourcePage.getSize()
        const box = fitPage(sourceW, sourceH, width, height, margin)
        const target = output.addPage([width, height])
        const embedded = await output.embedPage(sourcePage)
        target.drawPage(embedded, { x: box.x, y: box.y, width: box.width, height: box.height })
      }
      const saved = await output.save()
      setResult({
        blob: new Blob([saved.buffer as ArrayBuffer], { type: 'application/pdf' }),
        name: `${file.name.replace(/\.pdf$/i, '')}-${size}.pdf`,
      })
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'The PDF could not be converted.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <ToolPanel title="Choose the PDF">
        <FileDrop accept="application/pdf,.pdf" label="Drop a PDF here, or choose one" maxFileSizeBytes={50 * 1024 * 1024} onFiles={(files) => void handleFile(files)} />
        {file && pageCount !== null && (
          <div className="mt-3 grid gap-3 sm:grid-cols-2"><StatTile label="File" value={file.name} /><StatTile label="Pages" value={String(pageCount)} /></div>
        )}
      </ToolPanel>

      {file && (
        <ToolPanel title="Target page size">
          <SegmentedControl label="Page size" options={[...PAGE_SIZES.map((entry) => ({ value: entry.id, label: entry.label })), { value: 'custom', label: 'Custom' }]} value={size} onChange={setSize} />
          {size === 'custom' && (
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <Input label="Width (pt)" type="number" min={100} max={2000} value={custom.width} onChange={(event) => setCustom((c) => ({ ...c, width: Number(event.target.value) }))} />
              <Input label="Height (pt)" type="number" min={100} max={2000} value={custom.height} onChange={(event) => setCustom((c) => ({ ...c, height: Number(event.target.value) }))} />
            </div>
          )}
          <div className="mt-4"><Input label="Margin (pt)" type="number" min={0} max={150} value={margin} onChange={(event) => setMargin(Math.min(150, Math.max(0, Number(event.target.value))))} /></div>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <Button onClick={() => void handleConvert()} disabled={busy} size="lg">{busy ? <Spinner size={16} label="Converting" /> : <Icon name="file" size={16} />}{busy ? 'Converting…' : 'Convert pages'}</Button>
          </div>
          <p className="mt-3 text-xs text-muted">Pages are scaled to fit and centred. Content remains vector where the source was vector; no rasterisation is performed.</p>
        </ToolPanel>
      )}

      {error && <p role="alert" className="rounded-xl border border-danger/30 bg-danger/8 px-4 py-3 text-sm text-danger">{error}</p>}
      {result && (
        <ToolPanel title="PDF ready" className="border-success/30">
          <div className="flex flex-wrap items-center gap-3"><DownloadButton blob={result.blob} filename={result.name} label="Download the PDF" size="md" /><span className="text-sm text-muted">{formatBytes(result.blob.size)}</span></div>
        </ToolPanel>
      )}
    </div>
  )
}
