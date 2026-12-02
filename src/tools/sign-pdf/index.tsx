import { useEffect, useRef, useState } from 'react'

import { DownloadButton, FileDrop, SegmentedControl, ToolPanel } from '@/tools/shared'
import { Button } from '@/components/ui/Button'
import { Icon } from '@/components/ui/Icon'
import { Spinner } from '@/components/ui/Spinner'
import { Input } from '@/components/ui/Form'
import { StatTile } from '@/components/tools/StatTile'
import { readPdfHeader } from '@/lib/pdf'
import { openForRendering, renderPage } from '@/lib/pdf-render'
import { dataUrlBytes } from '@/tools/pdf-to-scanned/logic'
import { formatBytes } from '@/lib/utils'

import {
  clampFraction,
  pdfY,
  signatureHeight,
  signatureName,
  signatureWidth,
  validateSignatureImage,
  type SignatureMode,
} from './logic'

const MODES = [
  { value: 'draw', label: 'Draw' },
  { value: 'type', label: 'Type' },
  { value: 'upload', label: 'Upload' },
] as const

/** Add a visual signature to a PDF. Not a qualified digital signature. */
export default function SignPdf() {
  const [file, setFile] = useState<File | null>(null)
  const [pageCount, setPageCount] = useState<number | null>(null)
  const [mode, setMode] = useState<SignatureMode>('draw')
  const [typed, setTyped] = useState('')
  const [signatureDataUrl, setSignatureDataUrl] = useState<string | null>(null)
  const [signatureSize, setSignatureSize] = useState({ width: 300, height: 120 })
  const [page, setPage] = useState(1)
  const [x, setX] = useState(0.5)
  const [y, setY] = useState(0.8)
  const [width, setWidth] = useState(0.35)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<{ blob: Blob; name: string } | null>(null)
  const [preview, setPreview] = useState<string | null>(null)

  const drawCanvasRef = useRef<HTMLCanvasElement>(null)
  const drawingRef = useRef(false)
  const uploadRef = useRef<HTMLInputElement>(null)

  async function handleFile(files: File[]) {
    const chosen = files[0] ?? null
    setFile(chosen)
    setResult(null)
    setError(null)
    setPageCount(null)
    setPreview(null)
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
        const rendered = await renderPage(opened, page, 700, 'image/png')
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

  function drawingPoint(event: React.PointerEvent<HTMLCanvasElement>) {
    const rect = event.currentTarget.getBoundingClientRect()
    return {
      x: ((event.clientX - rect.left) / rect.width) * drawCanvasRef.current!.width,
      y: ((event.clientY - rect.top) / rect.height) * drawCanvasRef.current!.height,
    }
  }

  function startDraw(event: React.PointerEvent<HTMLCanvasElement>) {
    const canvas = drawCanvasRef.current
    if (!canvas) return
    event.currentTarget.setPointerCapture(event.pointerId)
    drawingRef.current = true
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    const point = drawingPoint(event)
    ctx.beginPath()
    ctx.moveTo(point.x, point.y)
  }

  function continueDraw(event: React.PointerEvent<HTMLCanvasElement>) {
    if (!drawingRef.current) return
    const ctx = drawCanvasRef.current?.getContext('2d')
    if (!ctx) return
    const point = drawingPoint(event)
    ctx.strokeStyle = '#111827'
    ctx.lineWidth = 6
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    ctx.lineTo(point.x, point.y)
    ctx.stroke()
  }

  function finishDraw() {
    if (!drawingRef.current) return
    drawingRef.current = false
    const canvas = drawCanvasRef.current
    if (!canvas) return
    // Trim the transparent margins so placement sizing is predictable.
    const trimmed = document.createElement('canvas')
    const source = canvas.getContext('2d')!
    const data = source.getImageData(0, 0, canvas.width, canvas.height).data
    let minX = canvas.width
    let minY = canvas.height
    let maxX = 0
    let maxY = 0
    for (let py = 0; py < canvas.height; py += 1) {
      for (let px = 0; px < canvas.width; px += 1) {
        if (data[(py * canvas.width + px) * 4 + 3] === 0) continue
        minX = Math.min(minX, px)
        minY = Math.min(minY, py)
        maxX = Math.max(maxX, px)
        maxY = Math.max(maxY, py)
      }
    }
    if (maxX > minX) {
      trimmed.width = maxX - minX + 8
      trimmed.height = maxY - minY + 8
      trimmed.getContext('2d')!.drawImage(
        canvas,
        minX - 4,
        minY - 4,
        trimmed.width,
        trimmed.height,
        0,
        0,
        trimmed.width,
        trimmed.height,
      )
      setSignatureDataUrl(trimmed.toDataURL('image/png'))
      setSignatureSize({ width: trimmed.width, height: trimmed.height })
    } else {
      setSignatureDataUrl(null)
    }
  }

  function clearSignature() {
    setSignatureDataUrl(null)
    const canvas = drawCanvasRef.current
    if (canvas) canvas.getContext('2d')?.clearRect(0, 0, canvas.width, canvas.height)
  }

  function useTyped() {
    if (typed.trim() === '') return
    const canvas = document.createElement('canvas')
    canvas.width = 700
    canvas.height = 180
    const ctx = canvas.getContext('2d')!
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    ctx.fillStyle = '#111827'
    ctx.font = 'italic 64px "Pacifico", cursive'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(typed.trim(), canvas.width / 2, canvas.height / 2)
    setSignatureDataUrl(canvas.toDataURL('image/png'))
    setSignatureSize({ width: canvas.width, height: canvas.height })
  }

  async function useUpload(files: File[]) {
    const chosen = files[0]
    if (!chosen) return
    const valid = validateSignatureImage(chosen)
    if (!valid.ok) {
      setError(valid.error)
      return
    }
    setError(null)
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader()
      reader.onload = () => resolve(String(reader.result))
      reader.onerror = () => reject(new Error('The signature image could not be read.'))
      reader.readAsDataURL(chosen)
    })
    const image = new Image()
    image.onload = () => {
      setSignatureDataUrl(dataUrl)
      setSignatureSize({ width: image.naturalWidth, height: image.naturalHeight })
    }
    image.onerror = () => setError('That image could not be decoded.')
    image.src = dataUrl
  }

  async function handleSign() {
    if (!file || !signatureDataUrl || !pageCount) return
    setBusy(true)
    setError(null)
    setResult(null)
    let opened: Awaited<ReturnType<typeof openForRendering>> | null = null
    try {
      const bytes = new Uint8Array(await file.arrayBuffer())
      opened = await openForRendering(bytes)
      const currentPage = await opened.getPage(page)
      const viewport = currentPage.getViewport({ scale: 1 })
      const { PDFDocument } = await import('pdf-lib')
      const pdf = await PDFDocument.load(bytes)
      const target = pdf.getPage(Math.min(Math.max(1, page), pdf.getPageCount()))
      const image = pdf.embedPng
        ? await pdf.embedPng(dataUrlBytes(signatureDataUrl))
        : await pdf.embedJpg(dataUrlBytes(signatureDataUrl))
      const displayWidth = signatureWidth(viewport.width, width)
      const displayHeight = signatureHeight(displayWidth, signatureSize.width, signatureSize.height)
      target.drawImage(image, {
        x: viewport.width * clampFraction(x) - displayWidth / 2,
        y: pdfY(viewport.height, { page, x, y, width }),
        width: displayWidth,
        height: displayHeight,
      })
      const saved = await pdf.save()
      setResult({
        blob: new Blob([saved.buffer as ArrayBuffer], { type: 'application/pdf' }),
        name: signatureName(file.name),
      })
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'The PDF could not be signed.')
    } finally {
      void opened?.destroy?.()
      setBusy(false)
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <ToolPanel title="Choose the PDF">
        <FileDrop
          accept="application/pdf,.pdf"
          label="Drop a PDF here, or choose one"
          hint="Signed locally in this tab."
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
        <>
          <ToolPanel title="Create your signature">
            <SegmentedControl
              label="Signature mode"
              options={MODES}
              value={mode}
              onChange={(value) => setMode(value as SignatureMode)}
            />
            {mode === 'draw' && (
              <div className="mt-4 flex flex-col gap-3">
                <canvas
                  ref={drawCanvasRef}
                  width={600}
                  height={200}
                  className="w-full touch-none rounded-xl border border-line bg-white"
                  aria-label="Draw your signature here"
                  onPointerDown={startDraw}
                  onPointerMove={continueDraw}
                  onPointerUp={finishDraw}
                  onPointerCancel={finishDraw}
                />
                <div className="flex gap-2">
                  <Button variant="outline" size="sm" onClick={clearSignature}>Clear</Button>
                  <Button variant="outline" size="sm" onClick={finishDraw}>Use drawing</Button>
                </div>
              </div>
            )}
            {mode === 'type' && (
              <div className="mt-4 flex flex-wrap items-end gap-3">
                <Input
                  label="Your name"
                  value={typed}
                  onChange={(event) => setTyped(event.target.value)}
                  placeholder="Type your name"
                  className="min-w-[16rem] flex-1"
                />
                <Button variant="outline" onClick={useTyped} disabled={typed.trim() === ''}>Use typed name</Button>
              </div>
            )}
            {mode === 'upload' && (
              <div className="mt-4">
                <input
                  ref={uploadRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="sr-only"
                  onChange={(event) => {
                    void useUpload(Array.from(event.target.files ?? []))
                    event.target.value = ''
                  }}
                />
                <Button variant="outline" onClick={() => uploadRef.current?.click()}>
                  <Icon name="upload" size={16} />
                  Choose signature image
                </Button>
              </div>
            )}
            {signatureDataUrl && (
              <div className="mt-4 rounded-xl border border-line bg-white p-3">
                <img src={signatureDataUrl} alt="Signature preview" className="mx-auto h-20 object-contain" />
              </div>
            )}
          </ToolPanel>

          <ToolPanel title="Place the signature">
            <div className="grid gap-3 sm:grid-cols-2">
              <Input label="Page" type="number" min={1} max={pageCount} value={page} onChange={(event) => setPage(Math.min(pageCount, Math.max(1, Number(event.target.value))))} />
              <Input label={`Width — ${Math.round(width * 100)}% of page`} type="number" min={0.05} max={1} step={0.05} value={width} onChange={(event) => setWidth(Number(event.target.value))} />
              <Input label={`X — ${Math.round(x * 100)}%`} type="number" min={0} max={1} step={0.01} value={x} onChange={(event) => setX(Number(event.target.value))} />
              <Input label={`Y — ${Math.round(y * 100)}%`} type="number" min={0} max={1} step={0.01} value={y} onChange={(event) => setY(Number(event.target.value))} />
            </div>
            {preview && (
              <div className="mt-4 overflow-auto rounded-xl border border-line bg-surface-2/40 p-3">
                <div className="relative mx-auto w-fit">
                  <img src={preview} alt="Selected PDF page preview" className="max-w-full" />
                  {signatureDataUrl && (
                    <img
                      src={signatureDataUrl}
                      alt=""
                      aria-hidden="true"
                      className="absolute -translate-x-1/2 -translate-y-1/2 opacity-70"
                      style={{ left: `${x * 100}%`, top: `${y * 100}%`, width: `${width * 100}%` }}
                    />
                  )}
                </div>
              </div>
            )}
            <div className="mt-4 flex flex-wrap items-center gap-3">
              <Button onClick={() => void handleSign()} disabled={busy || !signatureDataUrl} size="lg">
                {busy ? <Spinner size={16} label="Signing" /> : <Icon name="pilcrow" size={16} />}
                {busy ? 'Signing…' : 'Sign the PDF'}
              </Button>
            </div>
            <p className="mt-3 text-xs leading-relaxed text-muted">
              This adds a visible image of your signature. It is not a qualified digital signature or a
              certificate-based electronic signature, and it does not verify identity.
            </p>
          </ToolPanel>
        </>
      )}

      {error && (
        <p role="alert" className="rounded-xl border border-danger/30 bg-danger/8 px-4 py-3 text-sm text-danger">
          {error}
        </p>
      )}

      {result && (
        <ToolPanel title="Signed PDF ready" className="border-success/30">
          <div className="flex flex-wrap items-center gap-3">
            <DownloadButton blob={result.blob} filename={result.name} label="Download the PDF" size="md" />
            <span className="text-sm text-muted">{formatBytes(result.blob.size)}</span>
          </div>
        </ToolPanel>
      )}
    </div>
  )
}
