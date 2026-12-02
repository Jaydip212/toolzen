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

import { DPI_OPTIONS, scanSummary, targetWidth, type ScanDpi } from '@/tools/pdf-to-scanned/logic'

const DPI_LABELS = DPI_OPTIONS.map((dpi) => ({ value: String(dpi), label: `${dpi} DPI` }))

/** Convert PDF pages into a PPTX with one full-page image per slide. */
export default function PdfToPpt() {
  const [file, setFile] = useState<File | null>(null)
  const [pageCount, setPageCount] = useState<number | null>(null)
  const [dpi, setDpi] = useState<ScanDpi>(150)
  const [range, setRange] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<{ blob: Blob; name: string; slides: number } | null>(null)

  async function handleFile(files: File[]) {
    const chosen = files[0] ?? null
    setFile(chosen)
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
      const firstPage = await opened.getPage(1)
      const unit = firstPage.getViewport({ scale: 1 })
      const widthInches = Math.min(56, unit.width / 72)
      const heightInches = Math.min(56, unit.height / 72)

      const { default: PptxGenJS } = await import('pptxgenjs')
      const pptx = new PptxGenJS()
      pptx.defineLayout({ name: 'TOOLZEN_PAGE', width: widthInches, height: heightInches })
      pptx.layout = 'TOOLZEN_PAGE'
      pptx.author = 'TOOLZEN'

      for (const pageNumber of parsed.selected) {
        const page = await opened.getPage(pageNumber)
        const viewport = page.getViewport({ scale: 1 })
        const rendered = await renderPage(
          opened,
          pageNumber,
          targetWidth(viewport.width, dpi),
          'image/jpeg',
          0.85,
        )
        const slide = pptx.addSlide()
        slide.addImage({ data: rendered.dataUrl, x: 0, y: 0, w: widthInches, h: heightInches })
      }

      const blob = (await pptx.write({ outputType: 'blob' })) as Blob
      setResult({
        blob,
        name: `${file.name.replace(/\.pdf$/i, '')}-slides.pptx`,
        slides: parsed.selected.length,
      })
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'The presentation could not be built.')
    } finally {
      void opened?.destroy?.()
      setBusy(false)
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <ToolPanel title="Choose the PDF" description="One rendered page becomes one slide.">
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
        <ToolPanel title="Slide options">
          <SegmentedControl
            label="Rendering resolution"
            options={DPI_LABELS}
            value={String(dpi)}
            onChange={(value) => setDpi(Number(value) as ScanDpi)}
          />
          <div className="mt-4">
            <Input
              label="Pages to include"
              value={range}
              onChange={(event) => setRange(event.target.value)}
              hint={`Example: 1-3, 5. This PDF has ${pageCount} pages.`}
            />
          </div>
          <p className="mt-3 text-xs leading-relaxed text-muted">
            {scanSummary(parsePageGroups(range, pageCount).selected.length, dpi)} Slides are page images, not
            editable text boxes. This is the reliable baseline — no layout is guessed.
          </p>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <Button onClick={() => void handleBuild()} disabled={busy} size="lg">
              {busy ? <Spinner size={16} label="Building" /> : <Icon name="grid" size={16} />}
              {busy ? 'Building slides…' : 'Build the PPTX'}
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
        <ToolPanel title="Presentation ready" className="border-success/30">
          <div className="flex flex-wrap items-center gap-3">
            <DownloadButton blob={result.blob} filename={result.name} label="Download the PPTX" size="md" />
            <span className="text-sm text-muted">
              {formatBytes(result.blob.size)} — {result.slides} slide{result.slides === 1 ? '' : 's'}
            </span>
          </div>
        </ToolPanel>
      )}
    </div>
  )
}
