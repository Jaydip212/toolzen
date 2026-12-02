import { useMemo, useRef, useState } from 'react'

import { DownloadButton, SegmentedControl, ToolPanel } from '@/tools/shared'
import { Button } from '@/components/ui/Button'
import { Icon } from '@/components/ui/Icon'
import { Spinner } from '@/components/ui/Spinner'
import { Input, Textarea } from '@/components/ui/Form'
import { StatTile } from '@/components/tools/StatTile'
import { formatBytes } from '@/lib/utils'

import { blocksToText, extractBlocks, HTML_NOTE, wrapBlock, type HtmlBlock } from './logic'

const SIZES = [
  { value: 'a4', label: 'A4' },
  { value: 'letter', label: 'US Letter' },
] as const
const ORIENTATIONS = [
  { value: 'portrait', label: 'Portrait' },
  { value: 'landscape', label: 'Landscape' },
] as const

/** Convert HTML text content into a PDF using standard fonts, in the browser. */
export default function HtmlToPdf() {
  const [html, setHtml] = useState('<h1>My document</h1>\n<p>Type or paste HTML here.</p>')
  const [size, setSize] = useState<'a4' | 'letter'>('a4')
  const [orientation, setOrientation] = useState<'portrait' | 'landscape'>('portrait')
  const [margin, setMargin] = useState(56)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<{ blob: Blob; name: string; pages: number } | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  const blocks = useMemo<HtmlBlock[]>(() => extractBlocks(html), [html])
  const text = useMemo(() => blocksToText(blocks), [blocks])

  async function handleFile(files: File[]) {
    const chosen = files[0]
    if (!chosen) return
    if (!/\.html?$/i.test(chosen.name) && chosen.type !== 'text/html') {
      setError('Choose an .html or .htm file.')
      return
    }
    if (chosen.size > 5 * 1024 * 1024) {
      setError('HTML files must be under 5 MB.')
      return
    }
    setError(null)
    setHtml(await chosen.text())
    setResult(null)
  }

  async function handleBuild() {
    if (blocks.length === 0) {
      setError('No readable text was found in that HTML.')
      return
    }
    setBusy(true)
    setError(null)
    setResult(null)
    try {
      const { PDFDocument, StandardFonts } = await import('pdf-lib')
      const width = size === 'a4' ? 595.28 : 612
      const height = size === 'a4' ? 841.89 : 792
      const pageWidth = orientation === 'landscape' ? height : width
      const pageHeight = orientation === 'landscape' ? width : height
      const document = await PDFDocument.create()
      const regular = await document.embedFont(StandardFonts.Helvetica)
      const bold = await document.embedFont(StandardFonts.HelveticaBold)
      const usable = pageWidth - margin * 2
      const chars = Math.max(20, Math.floor(usable / 5.4))
      const lineHeight = 15

      let page = document.addPage([pageWidth, pageHeight])
      let y = pageHeight - margin
      let pages = 1

      for (const block of blocks) {
        const fontSize = block.kind === 'heading' ? 18 - Math.min(5, (block.level ?? 1) - 1) * 2 : 11
        const lines = wrapBlock(`${block.kind === 'list' ? '• ' : ''}${block.text}`, Math.floor(chars * (11 / fontSize)))
        for (const line of lines) {
          if (y < margin + lineHeight) {
            page = document.addPage([pageWidth, pageHeight])
            pages += 1
            y = pageHeight - margin
          }
          page.drawText(line, {
            x: margin + (block.kind === 'quote' ? 18 : 0),
            y: y - fontSize,
            size: fontSize,
            font: block.kind === 'heading' ? bold : regular,
          })
          y -= lineHeight
        }
        y -= 6
      }

      document.setTitle('HTML to PDF')
      document.setProducer('TOOLZEN')
      const saved = await document.save()
      setResult({
        blob: new Blob([saved.buffer as ArrayBuffer], { type: 'application/pdf' }),
        name: 'html-document.pdf',
        pages,
      })
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'The PDF could not be built.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <ToolPanel title="HTML input">
        <div className="flex flex-wrap gap-2">
          <input
            ref={fileRef}
            type="file"
            accept=".html,.htm,text/html"
            className="sr-only"
            onChange={(event) => {
              void handleFile(Array.from(event.target.files ?? []))
              event.target.value = ''
            }}
          />
          <Button variant="outline" size="sm" onClick={() => fileRef.current?.click()}>
            <Icon name="upload" size={15} />
            Upload HTML file
          </Button>
        </div>
        <Textarea
          aria-label="HTML source"
          value={html}
          onChange={(event) => {
            setHtml(event.target.value)
            setResult(null)
          }}
          rows={12}
          spellCheck={false}
          className="mt-3 font-mono text-xs"
        />
        <p className="mt-2 text-xs text-muted">Nothing is uploaded. Rendering happens in this tab.</p>
      </ToolPanel>

      <ToolPanel title="Extracted text preview">
        <div className="grid gap-3 sm:grid-cols-3">
          <StatTile label="Blocks" value={String(blocks.length)} />
          <StatTile label="Characters" value={String(text.length)} />
          <StatTile label="Words" value={text.trim() === '' ? '0' : String(text.trim().split(/\s+/).length)} />
        </div>
        <pre className="tz-scroll mt-3 max-h-56 overflow-auto rounded-xl border border-line bg-surface-2/40 p-3 text-xs text-fg">
          {text === '' ? '(no readable text found)' : text}
        </pre>
      </ToolPanel>

      <ToolPanel title="Page setup">
        <div className="flex flex-wrap gap-6">
          <SegmentedControl label="Page size" options={SIZES} value={size} onChange={(value) => setSize(value as 'a4' | 'letter')} />
          <SegmentedControl label="Orientation" options={ORIENTATIONS} value={orientation} onChange={(value) => setOrientation(value as 'portrait' | 'landscape')} />
          <Input label="Margin (points)" type="number" min={20} max={140} value={margin} onChange={(event) => setMargin(Math.min(140, Math.max(20, Number(event.target.value))))} className="w-36" />
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <Button onClick={() => void handleBuild()} disabled={busy} size="lg">
            {busy ? <Spinner size={16} label="Building" /> : <Icon name="file-text" size={16} />}
            {busy ? 'Building…' : 'Build the PDF'}
          </Button>
        </div>
        <p className="mt-3 text-xs leading-relaxed text-muted">{HTML_NOTE}</p>
      </ToolPanel>

      {error && (
        <p role="alert" className="rounded-xl border border-danger/30 bg-danger/8 px-4 py-3 text-sm text-danger">
          {error}
        </p>
      )}

      {result && (
        <ToolPanel title="PDF ready" className="border-success/30">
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
