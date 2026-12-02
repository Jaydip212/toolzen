import { useEffect, useState } from 'react'

import { DownloadButton, FileDrop, ToolPanel } from '@/tools/shared'
import { Input } from '@/components/ui/Form'
import { Button } from '@/components/ui/Button'
import { Icon } from '@/components/ui/Icon'
import { Spinner } from '@/components/ui/Spinner'
import { readPdfHeader } from '@/lib/pdf'
import { openForRendering, renderPage } from '@/lib/pdf-render'
import { formatBytes } from '@/lib/utils'

import { cropBox, DEFAULT_MARGINS, previewRect, type Margins } from './logic'

/** Crop PDF pages by setting a real crop box, with a visual preview. */
export default function PdfPageCropper() {
  const [file, setFile] = useState<File | null>(null)
  const [pageCount, setPageCount] = useState<number | null>(null)
  const [page, setPage] = useState(1)
  const [margins, setMargins] = useState<Margins>(DEFAULT_MARGINS)
  const [preview, setPreview] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<{ blob: Blob; name: string } | null>(null)

  async function handleFile(files: File[]) {
    const chosen = files[0] ?? null
    setFile(chosen); setResult(null); setError(null); setPage(1); setPreview(null)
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

  useEffect(() => {
    if (!file || !pageCount) return
    let cancelled = false
    async function render() {
      try {
        const bytes = new Uint8Array(await file!.arrayBuffer())
        const opened = await openForRendering(bytes)
        const rendered = await renderPage(opened, page, 700, 'image/png')
        if (!cancelled) setPreview(rendered.dataUrl)
        await opened.destroy?.()
      } catch { if (!cancelled) setPreview(null) }
    }
    void render()
    return () => { cancelled = true }
  }, [file, pageCount, page])

  async function handleCrop() {
    if (!file) return
    setBusy(true); setError(null); setResult(null)
    try {
      const bytes = new Uint8Array(await file.arrayBuffer())
      const { PDFDocument } = await import('pdf-lib')
      const pdf = await PDFDocument.load(bytes)
      for (const target of pdf.getPages()) {
        const { width, height } = target.getSize()
        const box = cropBox(width, height, margins)
        target.setCropBox(box.x, box.y, box.width, box.height)
      }
      const saved = await pdf.save()
      setResult({ blob: new Blob([saved.buffer as ArrayBuffer], { type: 'application/pdf' }), name: `${file.name.replace(/\.pdf$/i, '')}-cropped.pdf` })
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'The PDF could not be cropped.')
    } finally { setBusy(false) }
  }

  const set = (key: keyof Margins, value: number) => setMargins((current) => ({ ...current, [key]: Math.min(45, Math.max(0, value)) }))

  return (
    <div className="flex flex-col gap-5">
      <ToolPanel title="Choose the PDF">
        <FileDrop accept="application/pdf,.pdf" label="Drop a PDF here, or choose one" maxFileSizeBytes={50 * 1024 * 1024} onFiles={(files) => void handleFile(files)} />
      </ToolPanel>

      {file && pageCount !== null && (
        <ToolPanel title="Crop margins" description="Percentages removed from each edge. Applied to every page.">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Input label="Left %" type="number" min={0} max={45} value={margins.left} onChange={(event) => set('left', Number(event.target.value))} />
            <Input label="Right %" type="number" min={0} max={45} value={margins.right} onChange={(event) => set('right', Number(event.target.value))} />
            <Input label="Top %" type="number" min={0} max={45} value={margins.top} onChange={(event) => set('top', Number(event.target.value))} />
            <Input label="Bottom %" type="number" min={0} max={45} value={margins.bottom} onChange={(event) => set('bottom', Number(event.target.value))} />
          </div>
          <div className="mt-3 max-w-52"><Input label="Preview page" type="number" min={1} max={pageCount} value={page} onChange={(event) => setPage(Math.min(pageCount, Math.max(1, Number(event.target.value))))} /></div>
          {preview && (
            <div className="mt-4 w-fit max-w-full overflow-hidden rounded-xl border border-line">
              <div className="relative">
                <img src={preview} alt="Page preview" className="max-w-full" />
                <div className="pointer-events-none absolute border-2 border-brand bg-brand/10" style={previewRect(margins)} aria-hidden="true" />
              </div>
            </div>
          )}
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <Button onClick={() => void handleCrop()} disabled={busy} size="lg">{busy ? <Spinner size={16} label="Cropping" /> : <Icon name="crop" size={16} />}{busy ? 'Cropping…' : 'Crop the PDF'}</Button>
          </div>
          <p className="mt-3 text-xs text-muted">A real crop box is written to the PDF. Viewers can still zoom out to see content outside the crop area; this tool does not delete that content.</p>
        </ToolPanel>
      )}

      {error && <p role="alert" className="rounded-xl border border-danger/30 bg-danger/8 px-4 py-3 text-sm text-danger">{error}</p>}
      {result && (
        <ToolPanel title="Cropped PDF ready" className="border-success/30">
          <div className="flex flex-wrap items-center gap-3"><DownloadButton blob={result.blob} filename={result.name} label="Download the PDF" size="md" /><span className="text-sm text-muted">{formatBytes(result.blob.size)}</span></div>
        </ToolPanel>
      )}
    </div>
  )
}
