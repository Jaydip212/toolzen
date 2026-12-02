import { useEffect, useRef, useState } from 'react'

import { DownloadButton, FileDrop, SegmentedControl, ToolPanel } from '@/tools/shared'
import { Button } from '@/components/ui/Button'
import { Icon } from '@/components/ui/Icon'
import { Spinner } from '@/components/ui/Spinner'
import { Input, Textarea } from '@/components/ui/Form'
import { StatTile } from '@/components/tools/StatTile'
import { readPdfHeader } from '@/lib/pdf'
import { openForRendering, renderPage } from '@/lib/pdf-render'
import { formatBytes } from '@/lib/utils'

import {
  commitEdit,
  createOperation,
  editSummary,
  editedName,
  initialEditHistory,
  redoEdit,
  undoEdit,
  type EditKind,
  type EditOperation,
  type Point,
} from './logic'

const KINDS = [
  { value: 'text', label: 'Text' },
  { value: 'rect', label: 'Shape' },
  { value: 'highlight', label: 'Highlight' },
  { value: 'draw', label: 'Draw' },
] as const

/** Add text, shapes, highlights and freehand marks to a PDF, then export. */
export default function EditPdf() {
  const [file, setFile] = useState<File | null>(null)
  const [pageCount, setPageCount] = useState<number | null>(null)
  const [page, setPage] = useState(1)
  const [kind, setKind] = useState<EditKind>('text')
  const [history, setHistory] = useState(initialEditHistory())
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [text, setText] = useState('Your text')
  const [color, setColor] = useState('#111827')
  const [opacity, setOpacity] = useState(1)
  const [fontSize, setFontSize] = useState(14)
  const [preview, setPreview] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<{ blob: Blob; name: string } | null>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const drawingRef = useRef<Point[]>([])

  const operations = history.present
  const selected = operations.find((operation) => operation.id === selectedId) ?? null
  const pageOperations = operations.filter((operation) => operation.page === page)

  async function handleFile(files: File[]) {
    const chosen = files[0] ?? null
    setFile(chosen)
    setHistory(initialEditHistory())
    setSelectedId(null)
    setResult(null)
    setError(null)
    setPageCount(null)
    setPage(1)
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
  }

  useEffect(() => {
    if (!file || !pageCount) return
    let cancelled = false
    async function render() {
      try {
        const bytes = new Uint8Array(await file!.arrayBuffer())
        const opened = await openForRendering(bytes)
        const rendered = await renderPage(opened, page, 800, 'image/png')
        if (!cancelled) setPreview(rendered.dataUrl)
        await opened.destroy?.()
      } catch {
        if (!cancelled) setPreview(null)
      }
    }
    void render()
    return () => {
      cancelled = true
    }
  }, [file, pageCount, page])

  // Draw the page plus the current operations onto a preview canvas.
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas || !preview) return
    const ctx = canvas.getContext('2d')
    const image = new Image()
    image.onload = () => {
      ctx!.clearRect(0, 0, canvas.width, canvas.height)
      ctx!.drawImage(image, 0, 0, canvas.width, canvas.height)
      for (const operation of pageOperations) {
        ctx!.save()
        ctx!.globalAlpha = operation.opacity
        const x = operation.x * canvas.width
        const y = operation.y * canvas.height
        if (operation.kind === 'text') {
          ctx!.fillStyle = operation.color
          ctx!.font = `${operation.fontSize * 2}px sans-serif`
          ctx!.fillText(operation.text, x, y)
        } else if (operation.kind === 'draw' && operation.points.length > 1) {
          ctx!.strokeStyle = operation.color
          ctx!.lineWidth = 3
          ctx!.beginPath()
          operation.points.forEach((point, index) =>
            index === 0
              ? ctx!.moveTo(point.x * canvas.width, point.y * canvas.height)
              : ctx!.lineTo(point.x * canvas.width, point.y * canvas.height),
          )
          ctx!.stroke()
        } else {
          ctx!.fillStyle = operation.color
          ctx!.fillRect(x, y, operation.width * canvas.width, Math.max(3, operation.height * canvas.height))
        }
        ctx!.restore()
      }
      if (selected) {
        ctx!.save()
        ctx!.strokeStyle = '#6366f1'
        ctx!.setLineDash([5, 4])
        ctx!.strokeRect(
          selected.x * canvas.width,
          selected.y * canvas.height,
          selected.width * canvas.width,
          Math.max(8, selected.height * canvas.height),
        )
        ctx!.restore()
      }
    }
    image.src = preview
  }, [preview, pageOperations, selected])

  function addOperation(point: Point) {
    if (!pageCount) return
    if (kind === 'draw') {
      drawingRef.current = [point]
      return
    }
    const operation = createOperation(kind, page, point.x, point.y, {
      text: kind === 'text' ? text : '',
      color,
      opacity,
      fontSize,
    })
    setHistory((current) => commitEdit(current, [...current.present, operation]))
    setSelectedId(operation.id)
  }

  function onPointerDown(event: React.PointerEvent<HTMLCanvasElement>) {
    const rect = event.currentTarget.getBoundingClientRect()
    addOperation({
      x: (event.clientX - rect.left) / rect.width,
      y: (event.clientY - rect.top) / rect.height,
    })
    event.currentTarget.setPointerCapture(event.pointerId)
  }

  function onPointerMove(event: React.PointerEvent<HTMLCanvasElement>) {
    if (kind !== 'draw' || drawingRef.current.length === 0) return
    const rect = event.currentTarget.getBoundingClientRect()
    drawingRef.current = [
      ...drawingRef.current,
      {
        x: (event.clientX - rect.left) / rect.width,
        y: (event.clientY - rect.top) / rect.height,
      },
    ]
  }

  function onPointerUp() {
    if (kind !== 'draw' || drawingRef.current.length === 0) return
    const points = drawingRef.current
    drawingRef.current = []
    if (points.length < 2) return
    const operation = createOperation('draw', page, points[0]!.x, points[0]!.y, { color, opacity, points })
    setHistory((current) => commitEdit(current, [...current.present, operation]))
    setSelectedId(operation.id)
  }

  function updateSelected(patch: Partial<EditOperation>) {
    if (!selectedId) return
    setHistory((current) =>
      commitEdit(
        current,
        current.present.map((operation) => (operation.id === selectedId ? { ...operation, ...patch } : operation)),
      ),
    )
  }

  function deleteSelected() {
    if (!selectedId) return
    setHistory((current) => commitEdit(current, current.present.filter((operation) => operation.id !== selectedId)))
    setSelectedId(null)
  }

  async function handleExport() {
    if (!file || !pageCount) return
    setBusy(true)
    setError(null)
    setResult(null)
    try {
      const bytes = new Uint8Array(await file.arrayBuffer())
      const { PDFDocument, rgb } = await import('pdf-lib')
      function pdfColor(hex: string) {
        const value = hex.replace('#', '')
        const full = value.length === 3 ? value.split('').map((c) => c + c).join('') : value
        return rgb(
          parseInt(full.slice(0, 2), 16) / 255,
          parseInt(full.slice(2, 4), 16) / 255,
          parseInt(full.slice(4, 6), 16) / 255,
        )
      }
      const pdf = await PDFDocument.load(bytes)
      const docPages = pdf.getPages()
      for (const operation of operations) {
        const target = docPages[operation.page - 1]
        if (!target) continue
        const { width, height } = target.getSize()
        const x = operation.x * width
        const y = height - operation.y * height
        const colorValue = pdfColor(operation.color)
        if (operation.kind === 'text') {
          const font = await pdf.embedFont(
            (await import('pdf-lib')).StandardFonts.Helvetica,
          )
          target.drawText(operation.text, {
            x,
            y: y - operation.fontSize,
            size: operation.fontSize,
            font,
            color: colorValue,
            opacity: operation.opacity,
          })
        } else if (operation.kind === 'draw' && operation.points.length > 1) {
          for (let index = 1; index < operation.points.length; index += 1) {
            const from = operation.points[index - 1]!
            const to = operation.points[index]!
            target.drawLine({
              start: { x: from.x * width, y: height - from.y * height },
              end: { x: to.x * width, y: height - to.y * height },
              thickness: 2,
              color: colorValue,
              opacity: operation.opacity,
            })
          }
        } else {
          target.drawRectangle({
            x,
            y: y - Math.max(3, operation.height * height),
            width: operation.width * width,
            height: Math.max(3, operation.height * height),
            color: colorValue,
            opacity: operation.opacity,
          })
        }
      }
      const saved = await pdf.save()
      setResult({
        blob: new Blob([saved.buffer as ArrayBuffer], { type: 'application/pdf' }),
        name: editedName(file.name),
      })
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'The edited PDF could not be built.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <ToolPanel title="Choose the PDF" description="Edits are added on top of the original content, which is preserved.">
        <FileDrop
          accept="application/pdf,.pdf"
          label="Drop a PDF here, or choose one"
          hint="All edits are made in this tab."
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
        <ToolPanel
          title="Edit workspace"
          description="Choose a tool, then click the page to place an element."
          actions={
            <>
              <Button variant="outline" size="sm" disabled={history.past.length === 0} onClick={() => setHistory((h) => undoEdit(h))}>
                <Icon name="refresh" size={14} className="scale-x-[-1]" />
                Undo
              </Button>
              <Button variant="outline" size="sm" disabled={history.future.length === 0} onClick={() => setHistory((h) => redoEdit(h))}>
                <Icon name="refresh" size={14} />
                Redo
              </Button>
            </>
          }
        >
          <div className="flex flex-wrap items-center gap-4">
            <SegmentedControl label="Edit tool" options={KINDS} value={kind} onChange={(value) => setKind(value as EditKind)} />
            <Input label="Page" type="number" min={1} max={pageCount} value={page} onChange={(event) => setPage(Math.min(pageCount, Math.max(1, Number(event.target.value))))} className="w-24" />
          </div>

          <div className="mt-4 grid gap-4 xl:grid-cols-[minmax(0,1fr)_260px]">
            <div className="tz-scroll overflow-auto rounded-xl border border-line bg-surface-2/30 p-3">
              <canvas
                ref={canvasRef}
                width={800}
                height={1000}
                className="mx-auto block max-w-full cursor-crosshair touch-none rounded-lg"
                aria-label="PDF page editing canvas"
                onPointerDown={onPointerDown}
                onPointerMove={onPointerMove}
                onPointerUp={onPointerUp}
                onPointerCancel={onPointerUp}
              />
            </div>
            <div className="flex flex-col gap-3">
              <h3 className="text-sm font-semibold text-fg">Element settings</h3>
              {kind === 'text' && (
                <Textarea label="Text" value={text} onChange={(event) => setText(event.target.value)} rows={3} />
              )}
              <div className="flex items-center gap-2">
                <input type="color" aria-label="Element colour" value={color} onChange={(event) => setColor(event.target.value)} className="h-9 w-12 cursor-pointer rounded-lg border border-line" />
                <Input label="Opacity" type="number" min={0.1} max={1} step={0.05} value={opacity} onChange={(event) => setOpacity(Math.min(1, Math.max(0.1, Number(event.target.value))))} className="w-28" />
              </div>
              {kind === 'text' && (
                <Input label="Font size" type="number" min={8} max={72} value={fontSize} onChange={(event) => setFontSize(Number(event.target.value))} />
              )}
              {selected && (
                <div className="flex flex-col gap-2 rounded-xl border border-line p-3">
                  <span className="text-xs font-medium text-muted">Selected element</span>
                  <Input label="X %" type="number" min={0} max={1} step={0.01} value={selected.x} onChange={(event) => updateSelected({ x: Number(event.target.value) })} />
                  <Input label="Y %" type="number" min={0} max={1} step={0.01} value={selected.y} onChange={(event) => updateSelected({ y: Number(event.target.value) })} />
                  <Input label="Width %" type="number" min={0.01} max={1} step={0.01} value={selected.width} onChange={(event) => updateSelected({ width: Number(event.target.value) })} />
                  <Button variant="danger" size="sm" onClick={deleteSelected}>
                    <Icon name="trash" size={14} />
                    Delete element
                  </Button>
                </div>
              )}
              <p className="text-xs text-muted">{editSummary(operations)}</p>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-3">
            <Button onClick={() => void handleExport()} disabled={busy || operations.length === 0} size="lg">
              {busy ? <Spinner size={16} label="Exporting" /> : <Icon name="download" size={16} />}
              {busy ? 'Exporting…' : 'Download edited PDF'}
            </Button>
          </div>
          <p className="mt-3 text-xs leading-relaxed text-muted">
            This tool adds new content on top of existing pages. It does not edit or remove text that is already in
            the PDF; use Cover or Highlight for that. Text is drawn with standard PDF fonts, so non-Latin scripts
            are not supported here.
          </p>
        </ToolPanel>
      )}

      {error && (
        <p role="alert" className="rounded-xl border border-danger/30 bg-danger/8 px-4 py-3 text-sm text-danger">
          {error}
        </p>
      )}

      {result && (
        <ToolPanel title="Edited PDF ready" className="border-success/30">
          <div className="flex flex-wrap items-center gap-3">
            <DownloadButton blob={result.blob} filename={result.name} label="Download the PDF" size="md" />
            <span className="text-sm text-muted">{formatBytes(result.blob.size)}</span>
          </div>
        </ToolPanel>
      )}
    </div>
  )
}
