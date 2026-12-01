import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { PointerEvent as ReactPointerEvent } from 'react'

import { Button } from '@/components/ui/Button'
import { Checkbox, Input, Select, Textarea } from '@/components/ui/Form'
import { Icon, type IconName } from '@/components/ui/Icon'
import { Modal } from '@/components/ui/Modal'
import { SegmentedControl } from '@/tools/shared'
import { DownloadButton, FileDrop, ToolPanel } from '@/tools/shared'
import { StatTile } from '@/components/tools/StatTile'
import { cn, formatBytes } from '@/lib/utils'

import {
  customFontDefinition,
  disposeCustomFont,
  ensureFontLoaded,
  FONT_CATEGORIES,
  FONT_LIBRARY,
  loadCustomFont,
  searchFonts,
  type CustomFont,
  type FontDefinition,
} from './fonts'
import {
  canvasToBlob,
  commit,
  createBrushStroke,
  createLayer,
  createRectStroke,
  drawDocument,
  drawStrokes,
  drawTextLayer,
  exportConfig,
  EXPORT_FORMATS,
  fontShorthand,
  handleAt,
  handlePoints,
  initialHistory,
  makeId,
  outputName,
  pointInLayer,
  redo,
  resizeLayer,
  rotatePoint,
  sampleColor,
  snapTo,
  undo,
  validateImageFile,
  wrapText,
  type CoverStroke,
  type EditorDocument,
  type ExportFormat,
  type HandleId,
  type History,
  type Point,
  type TextAlign,
  type TextLayer,
} from './logic'

interface LoadedImage {
  source: ImageBitmap | HTMLImageElement
  file: File
  width: number
  height: number
}

type EditorTool = 'select' | 'cover' | 'brush' | 'eyedropper'

interface Interaction {
  type: 'move' | 'resize' | 'rotate' | 'rect' | 'brush'
  before: EditorDocument
  id?: string
  handle?: HandleId
  start?: Point
  original?: TextLayer
  startAngle?: number
}

const EMPTY_DOCUMENT: EditorDocument = { layers: [], strokes: [] }

/** Toolbar button used across the editor's compact control rows. */
function ToolButton({
  icon,
  label,
  active = false,
  disabled = false,
  title,
  onClick,
}: {
  icon: IconName
  label: string
  active?: boolean
  disabled?: boolean
  title?: string
  onClick: () => void
}) {
  return (
    <button
      type="button"
      title={title ?? label}
      aria-label={label}
      aria-pressed={active}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        'inline-flex h-9 items-center gap-1.5 rounded-xl border px-2.5 text-xs font-medium transition-colors',
        'disabled:cursor-not-allowed disabled:opacity-45',
        active
          ? 'border-brand bg-brand-soft text-brand'
          : 'border-line bg-surface text-muted hover:border-brand/40 hover:text-fg',
      )}
    >
      <Icon name={icon} size={15} />
      <span className="hidden sm:inline">{label}</span>
    </button>
  )
}

/** Compact labelled control used in the properties panel. */
function Property({
  label,
  children,
  className,
}: {
  label: string
  children: React.ReactNode
  className?: string
}) {
  return (
    <label className={cn('flex flex-col gap-1.5', className)}>
      <span className="text-xs font-medium text-muted">{label}</span>
      {children}
    </label>
  )
}

/**
 * Image Text Editor.
 *
 * The source image is decoded once and kept in memory. Text layers and cover
 * strokes are stored as data, so history holds small snapshots rather than
 * full-resolution image copies. Every paint — on screen and at export — goes
 * through the same drawing functions in ./logic, which is what keeps the
 * downloaded file faithful to what the user saw.
 */
export default function ImageTextEditor() {
  const [image, setImage] = useState<LoadedImage | null>(null)
  const [history, setHistory] = useState<History<EditorDocument>>(initialHistory(EMPTY_DOCUMENT))
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [tool, setTool] = useState<EditorTool>('select')
  const [zoom, setZoom] = useState(1)
  const [draft, setDraft] = useState<CoverStroke | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const [coverMode, setCoverMode] = useState<'cover' | 'erase'>('cover')
  const [coverColor, setCoverColor] = useState('#ffffff')
  const [coverGradient, setCoverGradient] = useState('')
  const [coverOpacity, setCoverOpacity] = useState(1)
  const [brushSize, setBrushSize] = useState(24)
  const [brushHardness, setBrushHardness] = useState(1)

  const [fontPickerOpen, setFontPickerOpen] = useState(false)
  const [fontQuery, setFontQuery] = useState('')
  const [customFonts, setCustomFonts] = useState<CustomFont[]>([])
  const [fontError, setFontError] = useState<string | null>(null)

  const [exportFormat, setExportFormat] = useState<ExportFormat>('png')
  const [quality, setQuality] = useState(0.9)
  const [filename, setFilename] = useState('')
  const [exportBlob, setExportBlob] = useState<Blob | null>(null)
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)

  const canvasRef = useRef<HTMLCanvasElement>(null)
  const baseCanvasRef = useRef<HTMLCanvasElement>(null)
  const measureCanvasRef = useRef<HTMLCanvasElement | null>(null)
  const viewportRef = useRef<HTMLDivElement>(null)
  const replaceInputRef = useRef<HTMLInputElement>(null)
  const fontInputRef = useRef<HTMLInputElement>(null)
  const interactionRef = useRef<Interaction | null>(null)
  const draftRef = useRef<CoverStroke | null>(null)
  const textBeforeRef = useRef<EditorDocument | null>(null)

  const doc = history.present
  const selected = doc.layers.find((layer) => layer.id === selectedId) ?? null
  const allFonts = useMemo<FontDefinition[]>(
    () => [...FONT_LIBRARY, ...customFonts.map(customFontDefinition)],
    [customFonts],
  )
  const filteredFonts = useMemo(() => searchFonts(allFonts, fontQuery), [allFonts, fontQuery])

  /* ------------------------------------------------------------------ */
  /* Painting                                                            */
  /* ------------------------------------------------------------------ */

  const paint = useCallback(() => {
    const canvas = canvasRef.current
    const base = baseCanvasRef.current
    if (!canvas || !base || !image) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    if (!measureCanvasRef.current) measureCanvasRef.current = document.createElement('canvas')
    const measureCtx = measureCanvasRef.current.getContext('2d')
    if (!measureCtx) return

    ctx.clearRect(0, 0, image.width, image.height)
    ctx.drawImage(base, 0, 0)
    if (draft) drawStrokes(ctx, [draft])

    for (const layer of doc.layers) {
      if (!layer.visible) continue
      measureCtx.font = fontShorthand(layer)
      const lines = wrapText(measureCtx, layer.text, layer.width, layer.letterSpacing)
      drawTextLayer(ctx, layer, lines)
    }

    if (selected && tool === 'select' && !selected.locked) {
      const radius = Math.max(3, 5 / zoom)
      ctx.save()
      ctx.strokeStyle = '#6366f1'
      ctx.lineWidth = Math.max(1, 1.5 / zoom)
      ctx.setLineDash([5 / zoom, 4 / zoom])
      const center = { x: selected.x + selected.width / 2, y: selected.y + selected.height / 2 }
      const corners: Point[] = [
        { x: selected.x, y: selected.y },
        { x: selected.x + selected.width, y: selected.y },
        { x: selected.x + selected.width, y: selected.y + selected.height },
        { x: selected.x, y: selected.y + selected.height },
      ].map((corner) => rotatePoint(corner, center, selected.rotation))
      ctx.beginPath()
      corners.forEach((corner, index) =>
        index === 0 ? ctx.moveTo(corner.x, corner.y) : ctx.lineTo(corner.x, corner.y),
      )
      ctx.closePath()
      ctx.stroke()
      ctx.setLineDash([])

      const points = handlePoints(selected, Math.max(24, 26 / zoom))
      for (const point of Object.values(points)) {
        ctx.beginPath()
        ctx.arc(point.x, point.y, radius, 0, Math.PI * 2)
        ctx.fillStyle = '#ffffff'
        ctx.fill()
        ctx.stroke()
      }
      ctx.restore()
    }
  }, [document, draft, image, selected, tool, zoom])

  // Rebuild the raster base whenever the image or the cover edits change.
  useEffect(() => {
    const base = baseCanvasRef.current
    if (!base || !image) return
    base.width = image.width
    base.height = image.height
    const ctx = base.getContext('2d')
    if (!ctx) return
    ctx.clearRect(0, 0, image.width, image.height)
    ctx.drawImage(image.source, 0, 0, image.width, image.height)
    drawStrokes(ctx, doc.strokes)
  }, [image, doc.strokes])

  useEffect(() => {
    paint()
  }, [paint, doc.strokes])

  // Fit once after the image is mounted.
  useEffect(() => {
    if (!image || !viewportRef.current) return
    const frame = requestAnimationFrame(() => {
      const viewport = viewportRef.current
      if (!viewport) return
      const padding = 40
      const scale = Math.min(
        (viewport.clientWidth - padding) / image.width,
        (viewport.clientHeight - padding) / image.height,
        1,
      )
      setZoom(Math.max(0.05, Math.min(3, scale)))
    })
    return () => cancelAnimationFrame(frame)
  }, [image])

  // Release custom faces and preview URLs only on unmount. Refs are used so
  // changing a font or regenerating a preview does not dispose live resources.
  const customFontsRef = useRef(customFonts)
  customFontsRef.current = customFonts
  const previewUrlRef = useRef(previewUrl)
  previewUrlRef.current = previewUrl
  useEffect(
    () => () => {
      customFontsRef.current.forEach(disposeCustomFont)
      if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current)
    },
    [],
  )

  /* ------------------------------------------------------------------ */
  /* Loading                                                             */
  /* ------------------------------------------------------------------ */

  async function loadImage(files: File[]) {
    const file = files[0]
    if (!file) return
    setError(null)
    setNotice(null)
    if (files.length > 1) {
      setNotice(
        `This editor works on one image at a time. “${file.name}” was loaded; the other ${files.length - 1} file${files.length === 2 ? '' : 's'} were ignored.`,
      )
    }
    const valid = validateImageFile(file)
    if (!valid.ok) {
      setError(valid.error)
      return
    }
    setBusy(true)
    try {
      const source = await createImageBitmap(file)
      setImage({ source, file, width: source.width, height: source.height })
      setHistory(initialHistory(EMPTY_DOCUMENT))
      setSelectedId(null)
      setDraft(null)
      draftRef.current = null
      setExportBlob(null)
      if (previewUrl) URL.revokeObjectURL(previewUrl)
      setPreviewUrl(null)
      setFilename(file.name.replace(/\.[^.]+$/, ''))
      if (files.length === 1) {
        setNotice(`${file.name} loaded at ${source.width} × ${source.height} pixels.`)
      }
    } catch {
      setError(`“${file.name}” could not be decoded. It may be damaged or not a real image.`)
    } finally {
      setBusy(false)
    }
  }

  /* ------------------------------------------------------------------ */
  /* Layer helpers                                                       */
  /* ------------------------------------------------------------------ */

  function updateLayer(id: string, patch: Partial<TextLayer>, record = true) {
    setHistory((current) => {
      const next: EditorDocument = {
        ...current.present,
        layers: current.present.layers.map((layer) => (layer.id === id ? { ...layer, ...patch } : layer)),
      }
      return record ? commit(current, next) : { ...current, present: next }
    })
  }

  function addText() {
    if (!image) return
    const layer = createLayer(image.width, image.height, doc.layers.length + 1)
    setHistory((current) => commit(current, { ...current.present, layers: [...current.present.layers, layer] }))
    setSelectedId(layer.id)
    setTool('select')
    void ensureFontLoaded(layer.fontFamily, layer.fontWeight, layer.italic, layer.text)
    setNotice('Text layer added. Drag it on the canvas or edit it in the panel.')
  }

  function deleteLayer(id: string) {
    setHistory((current) =>
      commit(current, {
        ...current.present,
        layers: current.present.layers.filter((layer) => layer.id !== id),
      }),
    )
    if (selectedId === id) setSelectedId(null)
  }

  function duplicateLayer(id: string) {
    const layer = doc.layers.find((entry) => entry.id === id)
    if (!layer) return
    const copy: TextLayer = {
      ...layer,
      id: makeId(),
      name: `${layer.name} copy`,
      x: layer.x + 12,
      y: layer.y + 12,
    }
    setHistory((current) => commit(current, { ...current.present, layers: [...current.present.layers, copy] }))
    setSelectedId(copy.id)
  }

  function moveLayer(id: string, direction: -1 | 1) {
    setHistory((current) => {
      const layers = [...current.present.layers]
      const index = layers.findIndex((layer) => layer.id === id)
      const target = index + direction
      if (index < 0 || target < 0 || target >= layers.length) return current
      ;[layers[index], layers[target]] = [layers[target]!, layers[index]!]
      return commit(current, { ...current.present, layers })
    })
  }

  function resetEditor() {
    setHistory(initialHistory(EMPTY_DOCUMENT))
    setSelectedId(null)
    setDraft(null)
    draftRef.current = null
    setExportBlob(null)
    if (previewUrl) URL.revokeObjectURL(previewUrl)
    setPreviewUrl(null)
    setNotice('Edits cleared. The uploaded image is unchanged.')
  }

  /* ------------------------------------------------------------------ */
  /* Pointer interaction                                                 */
  /* ------------------------------------------------------------------ */

  function toImagePoint(event: ReactPointerEvent<HTMLCanvasElement>): Point {
    const rect = event.currentTarget.getBoundingClientRect()
    return {
      x: ((event.clientX - rect.left) / rect.width) * (image?.width ?? 1),
      y: ((event.clientY - rect.top) / rect.height) * (image?.height ?? 1),
    }
  }

  function beginInteraction(interaction: Interaction) {
    interactionRef.current = interaction
    setExportBlob(null)
  }

  function finishInteraction() {
    const interaction = interactionRef.current
    interactionRef.current = null
    if (!interaction) return
    if (interaction.type === 'rect' || interaction.type === 'brush') {
      const stroke = draftRef.current
      draftRef.current = null
      setDraft(null)
      const isEmptyRect = stroke?.kind === 'rect' && stroke.width < 1 && stroke.height < 1
      if (stroke && !isEmptyRect) {
        const span =
          stroke.kind === 'rect'
            ? `${Math.round(Math.abs(stroke.width))} × ${Math.round(Math.abs(stroke.height))}`
            : `${stroke.points.length} points`
        setHistory((current) => commit(current, { ...current.present, strokes: [...current.present.strokes, stroke] }))
        setNotice(`${interaction.type === 'rect' ? 'Cover' : 'Brush'} applied (${span}).`)
      }
      return
    }
    // Move, resize and rotate were applied live without recording history;
    // commit the state before the gesture as one undoable step.
    setHistory((current) => {
      if (current.present === interaction.before) return current
      return commit({ ...current, present: interaction.before }, current.present)
    })
  }

  function onPointerDown(event: ReactPointerEvent<HTMLCanvasElement>) {
    if (!image || busy) return
    const point = toImagePoint(event)
    event.currentTarget.setPointerCapture(event.pointerId)

    if (tool === 'eyedropper') {
      const ctx = baseCanvasRef.current?.getContext('2d')
      if (ctx) {
        const clampedX = Math.max(0, Math.min(image.width - 1, point.x))
        const clampedY = Math.max(0, Math.min(image.height - 1, point.y))
        setCoverColor(sampleColor(ctx, clampedX, clampedY))
        setTool('cover')
        setNotice('Colour sampled from the image. Cover tool selected.')
      }
      return
    }

    if (tool === 'cover') {
      const stroke = createRectStroke(Math.round(point.x), Math.round(point.y), 0, 0, {
        mode: coverMode,
        color: coverColor,
        gradientTo: coverGradient.trim() || null,
        opacity: coverOpacity,
      })
      draftRef.current = stroke
      setDraft(stroke)
      beginInteraction({ type: 'rect', before: doc, start: point })
      return
    }

    if (tool === 'brush') {
      const stroke = createBrushStroke(point, {
        mode: coverMode,
        color: coverColor,
        opacity: coverOpacity,
        size: brushSize,
        hardness: brushHardness,
      })
      draftRef.current = stroke
      setDraft(stroke)
      beginInteraction({ type: 'brush', before: doc, start: point })
      return
    }

    // Select / move / resize / rotate.
    const layers = doc.layers
    const current = layers.find((layer) => layer.id === selectedId)
    if (current && !current.locked) {
      const handle = handleAt(current, point, Math.max(8, 9 / zoom))
      if (handle) {
        const center = { x: current.x + current.width / 2, y: current.y + current.height / 2 }
        const startAngle = (Math.atan2(point.y - center.y, point.x - center.x) * 180) / Math.PI
        beginInteraction({
          type: handle === 'rotate' ? 'rotate' : 'resize',
          before: doc,
          id: current.id,
          handle,
          original: current,
          start: point,
          startAngle,
        })
        return
      }
    }

    for (let index = layers.length - 1; index >= 0; index -= 1) {
      const layer = layers[index]!
      if (layer.visible && !layer.locked && pointInLayer(layer, point)) {
        setSelectedId(layer.id)
        beginInteraction({
          type: 'move',
          before: doc,
          id: layer.id,
          original: layer,
          start: point,
        })
        return
      }
    }
    setSelectedId(null)
  }

  function onPointerMove(event: ReactPointerEvent<HTMLCanvasElement>) {
    const interaction = interactionRef.current
    if (!interaction || !image) return
    const point = toImagePoint(event)

    if (interaction.type === 'rect' && draftRef.current && interaction.start) {
      const start = interaction.start
      const current = draftRef.current
      const x = Math.min(start.x, point.x)
      const y = Math.min(start.y, point.y)
      const next: CoverStroke = {
        ...current,
        x: Math.round(x),
        y: Math.round(y),
        width: Math.round(Math.abs(point.x - start.x)),
        height: Math.round(Math.abs(point.y - start.y)),
      }
      draftRef.current = next
      setDraft(next)
      return
    }

    if (interaction.type === 'brush' && draftRef.current) {
      const last = draftRef.current.points[draftRef.current.points.length - 1]
      if (last && Math.hypot(point.x - last.x, point.y - last.y) < Math.max(2, brushSize / 3)) return
      const next = { ...draftRef.current, points: [...draftRef.current.points, point] }
      draftRef.current = next
      setDraft(next)
      return
    }

    if (!interaction.id || !interaction.original || !interaction.start) return
    const original = interaction.original

    if (interaction.type === 'move') {
      const dx = point.x - interaction.start.x
      const dy = interaction.start.y
      const guidesX = [0, image.width / 2, image.width, ...doc.layers.map((l) => l.x + l.width / 2)]
      const guidesY = [0, image.height / 2, image.height, ...doc.layers.map((l) => l.y + l.height / 2)]
      const x = snapTo(original.x + dx, guidesX)
      const y = snapTo(original.y + point.y - dy, guidesY)
      updateLayer(interaction.id, { x: Math.round(x), y: Math.round(y) }, false)
      return
    }

    if (interaction.type === 'resize' && interaction.handle) {
      const resized = resizeLayer(original, interaction.handle, point)
      updateLayer(interaction.id, resized, false)
      return
    }

    if (interaction.type === 'rotate' && interaction.startAngle !== undefined) {
      const center = { x: original.x + original.width / 2, y: original.y + original.height / 2 }
      const angle = (Math.atan2(point.y - center.y, point.x - center.x) * 180) / Math.PI
      let rotation = original.rotation + angle - interaction.startAngle
      rotation = ((rotation % 360) + 360) % 360
      updateLayer(interaction.id, { rotation: Math.round(rotation) }, false)
    }
  }

  /* ------------------------------------------------------------------ */
  /* Keyboard shortcuts                                                  */
  /* ------------------------------------------------------------------ */

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      const target = event.target as HTMLElement | null
      if (
        target &&
        (/^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName) || target.isContentEditable)
      ) {
        return
      }
      const modifier = event.ctrlKey || event.metaKey
      const key = event.key.toLowerCase()
      if (modifier && key === 'z') {
        event.preventDefault()
        setHistory((current) => (event.shiftKey ? redo(current) : undo(current)))
      } else if (modifier && key === 'y') {
        event.preventDefault()
        setHistory((current) => redo(current))
      } else if (modifier && key === 'd' && selectedId) {
        event.preventDefault()
        duplicateLayer(selectedId)
      } else if ((event.key === 'Delete' || event.key === 'Backspace') && selectedId) {
        event.preventDefault()
        deleteLayer(selectedId)
      } else if (event.key === 'Escape') {
        setSelectedId(null)
        setFontPickerOpen(false)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [selectedId, doc.layers])

  /* ------------------------------------------------------------------ */
  /* Fonts                                                               */
  /* ------------------------------------------------------------------ */

  async function chooseFont(font: FontDefinition) {
    if (selected) {
      updateLayer(selected.id, { fontFamily: font.family })
      await ensureFontLoaded(font.family, selected.fontWeight, selected.italic, selected.text)
    }
    setFontPickerOpen(false)
  }

  async function handleFontFile(files: File[]) {
    const file = files[0]
    if (!file) return
    setFontError(null)
    try {
      const loaded = await loadCustomFont(file)
      setCustomFonts((current) => [...current, loaded])
      if (selected) updateLayer(selected.id, { fontFamily: loaded.family })
      setNotice(`“${file.name}” loaded and applied to the selected layer.`)
    } catch (cause) {
      setFontError(cause instanceof Error ? cause.message : 'That font could not be loaded.')
    }
  }

  /* ------------------------------------------------------------------ */
  /* Export                                                              */
  /* ------------------------------------------------------------------ */

  async function generateExport() {
    if (!image || busy) return
    setBusy(true)
    setError(null)
    setExportBlob(null)
    if (previewUrl) URL.revokeObjectURL(previewUrl)
    setPreviewUrl(null)
    try {
      await Promise.all(
        doc.layers
          .filter((layer) => layer.visible)
          .map((layer) => ensureFontLoaded(layer.fontFamily, layer.fontWeight, layer.italic, layer.text)),
      )
      const canvas = document.createElement('canvas')
      canvas.width = image.width
      canvas.height = image.height
      const ctx = canvas.getContext('2d')
      if (!ctx) throw new Error('This browser could not create an export canvas.')
      drawDocument(ctx, image.source, image.width, image.height, doc.layers, doc.strokes, ctx)
      const blob = await canvasToBlob(canvas, exportFormat, quality)
      setExportBlob(blob)
      setPreviewUrl(URL.createObjectURL(blob))
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'The image could not be exported.')
    } finally {
      setBusy(false)
    }
  }

  const exportName = filename.trim() ? outputName(filename, exportFormat) : outputName('image', exportFormat)

  /* ------------------------------------------------------------------ */
  /* Empty state                                                         */
  /* ------------------------------------------------------------------ */

  if (!image) {
    return (
      <div className="flex flex-col gap-5">
        <ToolPanel
          title="Choose an image"
          description="PNG, JPG or WebP, up to 20 MB. Decoded in this tab — never uploaded."
        >
          <FileDrop
            accept="image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp"
            label="Drop an image here, or choose one"
            hint="One image at a time. Original dimensions are preserved."
            maxFileSizeBytes={20 * 1024 * 1024}
            disabled={busy}
            onFiles={(files) => void loadImage(files)}
          />
          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            <StatTile label="Formats" value="PNG · JPG · WebP" />
            <StatTile label="Limit" value="20 MB" />
            <StatTile label="Processing" value="In your browser" />
          </div>
        </ToolPanel>

        {error && (
          <p role="alert" className="rounded-xl border border-danger/30 bg-danger/8 px-4 py-3 text-sm text-danger">
            {error}
          </p>
        )}

        <div className="tz-card p-5">
          <h2 className="text-sm font-semibold text-fg">What you can do here</h2>
          <ul className="mt-3 grid gap-2 text-sm leading-relaxed text-muted sm:grid-cols-2">
            <li>· Add, move, resize and rotate editable text layers.</li>
            <li>· Type Marathi, Hindi or English, including Devanagari Unicode.</li>
            <li>· Cover existing text by sampling a colour from the image.</li>
            <li>· Export at the original resolution as PNG, JPG or WebP.</li>
          </ul>
          <p className="mt-4 text-xs leading-relaxed text-muted">
            Text drawn into a photo is part of its pixels. Covering it is a manual operation here —
            there is no OCR, AI or automatic background reconstruction.
          </p>
        </div>
      </div>
    )
  }

  /* ------------------------------------------------------------------ */
  /* Workspace                                                           */
  /* ------------------------------------------------------------------ */

  return (
    <div className="flex flex-col gap-5">
      {/* Offscreen raster document: source image plus every committed cover
          edit. Text and selection handles are drawn on the visible canvas. */}
      <canvas ref={baseCanvasRef} className="hidden" aria-hidden="true" />

      <ToolPanel
        title="Editor"
        description={`${image.file.name} · ${image.width} × ${image.height} px · ${formatBytes(image.file.size)}`}
        actions={
          <>
            <input
              ref={replaceInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp"
              className="sr-only"
              onChange={(event) => {
                void loadImage(Array.from(event.target.files ?? []))
                event.target.value = ''
              }}
            />
            <Button variant="outline" size="sm" onClick={() => replaceInputRef.current?.click()}>
              <Icon name="refresh" size={15} />
              Replace
            </Button>
            <Button variant="ghost" size="sm" onClick={resetEditor}>
              Clear edits
            </Button>
          </>
        }
      >
        {notice && (
          <p role="status" className="rounded-xl border border-success/30 bg-success/8 px-3 py-2 text-xs text-fg">
            {notice}
          </p>
        )}
        {error && (
          <p role="alert" className="rounded-xl border border-danger/30 bg-danger/8 px-3 py-2 text-xs text-danger">
            {error}
          </p>
        )}

        {/* Toolbar */}
        <div className="flex flex-wrap items-center gap-1.5 rounded-2xl border border-line bg-surface-2/40 p-2">
          <ToolButton icon="scan" label="Select" active={tool === 'select'} onClick={() => setTool('select')} />
          <ToolButton icon="type" label="Add text" onClick={addText} />
          <ToolButton icon="droplet" label="Cover" active={tool === 'cover'} onClick={() => setTool('cover')} />
          <ToolButton icon="palette" label="Brush" active={tool === 'brush'} onClick={() => setTool('brush')} />
          <ToolButton
            icon="ruler"
            label="Eyedropper"
            active={tool === 'eyedropper'}
            onClick={() => setTool('eyedropper')}
          />
          <span className="mx-1 hidden h-6 w-px bg-line sm:block" />
          <ToolButton
            icon="refresh"
            label="Undo"
            title="Undo (Ctrl/Cmd + Z)"
            disabled={history.past.length === 0}
            onClick={() => setHistory((current) => undo(current))}
          />
          <ToolButton
            icon="refresh"
            label="Redo"
            title="Redo (Ctrl/Cmd + Shift + Z)"
            disabled={history.future.length === 0}
            onClick={() => setHistory((current) => redo(current))}
          />
          <span className="mx-1 hidden h-6 w-px bg-line sm:block" />
          <ToolButton icon="minus" label="Zoom out" onClick={() => setZoom((z) => Math.max(0.05, z / 1.25))} />
          <span className="min-w-[3.5rem] text-center text-xs font-medium tabular-nums text-muted">
            {Math.round(zoom * 100)}%
          </span>
          <ToolButton icon="plus" label="Zoom in" onClick={() => setZoom((z) => Math.min(4, z * 1.25))} />
          <ToolButton icon="crop" label="Fit" onClick={() => {
            const viewport = viewportRef.current
            if (!viewport) return
            const scale = Math.min(
              (viewport.clientWidth - 40) / image.width,
              (viewport.clientHeight - 40) / image.height,
              1,
            )
            setZoom(Math.max(0.05, Math.min(3, scale)))
          }} />
          <ToolButton icon="scan" label="100%" title="Actual size" onClick={() => setZoom(1)} />
        </div>

        {/* Canvas + side panels */}
        <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_300px]">
          <div
            ref={viewportRef}
            className="tz-scroll relative min-h-[340px] overflow-auto rounded-2xl border border-line bg-surface-2/30 p-4"
          >
            <div className="mx-auto w-fit">
              <canvas
                ref={canvasRef}
                width={image.width}
                height={image.height}
                style={{ width: image.width * zoom, height: image.height * zoom }}
                className="block max-w-none cursor-crosshair touch-none shadow-card"
                aria-label="Image editing canvas"
                onPointerDown={onPointerDown}
                onPointerMove={onPointerMove}
                onPointerUp={finishInteraction}
                onPointerCancel={finishInteraction}
              />
            </div>
          </div>

          <div className="flex flex-col gap-4">
            {/* Cover options */}
            {(tool === 'cover' || tool === 'brush' || tool === 'eyedropper') && (
              <div className="tz-card flex flex-col gap-3 p-4">
                <h3 className="text-sm font-semibold text-fg">Cover tools</h3>
                <SegmentedControl
                  label="Cover mode"
                  size="sm"
                  options={[
                    { value: 'cover', label: 'Fill colour' },
                    { value: 'erase', label: 'Erase' },
                  ]}
                  value={coverMode}
                  onChange={setCoverMode}
                />
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    aria-label="Cover colour"
                    value={coverColor}
                    onChange={(event) => setCoverColor(event.target.value)}
                    className="h-9 w-12 cursor-pointer rounded-lg border border-line bg-transparent"
                  />
                  <Input
                    aria-label="Cover colour hex"
                    value={coverColor}
                    onChange={(event) => setCoverColor(event.target.value)}
                    className="h-9 font-mono text-xs"
                  />
                  <ToolButton
                    icon="ruler"
                    label="Sample"
                    title="Sample a colour from the image"
                    onClick={() => setTool('eyedropper')}
                  />
                </div>
                <Property label="Gradient end colour (optional, rectangles only)">
                  <Input
                    value={coverGradient}
                    placeholder="#ffffff"
                    onChange={(event) => setCoverGradient(event.target.value)}
                    className="h-9 text-xs"
                  />
                </Property>
                <Property label={`Opacity — ${Math.round(coverOpacity * 100)}%`}>
                  <input
                    type="range"
                    min={0.05}
                    max={1}
                    step={0.05}
                    value={coverOpacity}
                    onChange={(event) => setCoverOpacity(Number(event.target.value))}
                    className="w-full accent-brand"
                    aria-label="Cover opacity"
                  />
                </Property>
                {tool === 'brush' && (
                  <>
                    <Property label={`Brush size — ${brushSize} px`}>
                      <input
                        type="range"
                        min={4}
                        max={160}
                        step={2}
                        value={brushSize}
                        onChange={(event) => setBrushSize(Number(event.target.value))}
                        className="w-full accent-brand"
                        aria-label="Brush size"
                      />
                    </Property>
                    <Property label={`Brush hardness — ${Math.round(brushHardness * 100)}%`}>
                      <input
                        type="range"
                        min={0}
                        max={1}
                        step={0.05}
                        value={brushHardness}
                        onChange={(event) => setBrushHardness(Number(event.target.value))}
                        className="w-full accent-brand"
                        aria-label="Brush hardness"
                      />
                    </Property>
                  </>
                )}
                <p className="text-xs leading-relaxed text-muted">
                  Complex backgrounds need careful manual work. No automatic reconstruction is performed.
                </p>
              </div>
            )}

            {/* Layers */}
            <div className="tz-card flex flex-col gap-3 p-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-fg">Layers</h3>
                <span className="text-xs text-muted">{doc.layers.length}</span>
              </div>
              {doc.layers.length === 0 ? (
                <p className="rounded-xl border border-dashed border-line px-3 py-6 text-center text-xs text-muted">
                  No text layers yet. Press “Add text” to create one.
                </p>
              ) : (
                <ul className="flex max-h-60 flex-col gap-1.5 overflow-auto">
                  {[...doc.layers].reverse().map((layer) => (
                    <li
                      key={layer.id}
                      className={cn(
                        'flex items-center gap-1 rounded-xl border px-2 py-1.5 text-xs',
                        layer.id === selectedId
                          ? 'border-brand bg-brand-soft/60'
                          : 'border-line bg-surface',
                      )}
                    >
                      <button
                        type="button"
                        aria-label={layer.visible ? `Hide ${layer.name}` : `Show ${layer.name}`}
                        title={layer.visible ? 'Hide layer' : 'Show layer'}
                        onClick={() => updateLayer(layer.id, { visible: !layer.visible })}
                        className="rounded-lg p-1 text-muted hover:text-fg"
                      >
                        <Icon name={layer.visible ? 'eye' : 'eye-off'} size={14} />
                      </button>
                      <button
                        type="button"
                        aria-label={layer.locked ? `Unlock ${layer.name}` : `Lock ${layer.name}`}
                        title={layer.locked ? 'Unlock layer' : 'Lock layer'}
                        onClick={() => updateLayer(layer.id, { locked: !layer.locked })}
                        className="rounded-lg p-1 text-muted hover:text-fg"
                      >
                        <Icon name={layer.locked ? 'lock' : 'unlock'} size={14} />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedId(layer.id)
                          setTool('select')
                        }}
                        className="min-w-0 flex-1 truncate text-left font-medium text-fg"
                      >
                        {layer.name}
                      </button>
                      <button
                        type="button"
                        aria-label={`Move ${layer.name} up`}
                        title="Move up"
                        onClick={() => moveLayer(layer.id, 1)}
                        className="rounded-lg p-1 text-muted hover:text-fg"
                      >
                        <Icon name="chevron-down" size={14} className="rotate-180" />
                      </button>
                      <button
                        type="button"
                        aria-label={`Move ${layer.name} down`}
                        title="Move down"
                        onClick={() => moveLayer(layer.id, -1)}
                        className="rounded-lg p-1 text-muted hover:text-fg"
                      >
                        <Icon name="chevron-down" size={14} />
                      </button>
                      <button
                        type="button"
                        aria-label={`Duplicate ${layer.name}`}
                        title="Duplicate"
                        onClick={() => duplicateLayer(layer.id)}
                        className="rounded-lg p-1 text-muted hover:text-fg"
                      >
                        <Icon name="copy" size={14} />
                      </button>
                      <button
                        type="button"
                        aria-label={`Delete ${layer.name}`}
                        title="Delete"
                        onClick={() => deleteLayer(layer.id)}
                        className="rounded-lg p-1 text-muted hover:text-danger"
                      >
                        <Icon name="trash" size={14} />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {/* Text properties */}
            {selected && (
              <div className="tz-card flex flex-col gap-3 p-4">
                <h3 className="text-sm font-semibold text-fg">Text properties</h3>
                <Property label="Layer name">
                  <Input
                    value={selected.name}
                    onChange={(event) => updateLayer(selected.id, { name: event.target.value })}
                    className="h-9 text-xs"
                  />
                </Property>
                <Property label="Text">
                  <Textarea
                    value={selected.text}
                    onFocus={() => {
                      textBeforeRef.current = doc
                    }}
                    onChange={(event) => updateLayer(selected.id, { text: event.target.value }, false)}
                    onBlur={() => {
                      const before = textBeforeRef.current
                      textBeforeRef.current = null
                      if (before) {
                        setHistory((current) =>
                          current.present === before ? current : commit({ ...current, present: before }, current.present),
                        )
                      }
                    }}
                    rows={3}
                    className="text-xs"
                    placeholder="Type in English, मराठी or हिंदी"
                  />
                </Property>
                <button
                  type="button"
                  onClick={() => {
                    setFontError(null)
                    setFontPickerOpen(true)
                  }}
                  className="flex items-center justify-between gap-2 rounded-xl border border-line bg-surface px-3 py-2 text-left text-xs text-fg hover:border-brand/40"
                >
                  <span className="min-w-0 truncate">
                    <span className="text-muted">Font: </span>
                    {selected.fontFamily}
                  </span>
                  <Icon name="chevron-right" size={14} className="shrink-0 text-muted" />
                </button>

                <div className="grid grid-cols-2 gap-2">
                  <Property label="Size">
                    <Input
                      type="number"
                      min={8}
                      max={400}
                      value={selected.fontSize}
                      onChange={(event) => updateLayer(selected.id, { fontSize: Number(event.target.value) || 8 })}
                      className="h-9 text-xs"
                    />
                  </Property>
                  <Property label="Weight">
                    <Select
                      value={String(selected.fontWeight)}
                      onChange={(event) => updateLayer(selected.id, { fontWeight: Number(event.target.value) })}
                      className="h-9 text-xs"
                    >
                      {[400, 500, 600, 700].map((weight) => (
                        <option key={weight} value={weight}>{weight}</option>
                      ))}
                    </Select>
                  </Property>
                  <Property label="Line height">
                    <Input
                      type="number"
                      min={0.8}
                      max={3}
                      step={0.05}
                      value={selected.lineHeight}
                      onChange={(event) => updateLayer(selected.id, { lineHeight: Number(event.target.value) || 1 })}
                      className="h-9 text-xs"
                    />
                  </Property>
                  <Property label="Letter spacing">
                    <Input
                      type="number"
                      min={-5}
                      max={30}
                      step={0.5}
                      value={selected.letterSpacing}
                      onChange={(event) => updateLayer(selected.id, { letterSpacing: Number(event.target.value) || 0 })}
                      className="h-9 text-xs"
                    />
                  </Property>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <Checkbox
                    label="Italic"
                    checked={selected.italic}
                    onChange={(event) => updateLayer(selected.id, { italic: event.target.checked })}
                  />
                  <Checkbox
                    label="Underline"
                    checked={selected.underline}
                    onChange={(event) => updateLayer(selected.id, { underline: event.target.checked })}
                  />
                  <Checkbox
                    label="Strike"
                    checked={selected.strikethrough}
                    onChange={(event) => updateLayer(selected.id, { strikethrough: event.target.checked })}
                  />
                </div>

                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    aria-label="Text colour"
                    value={selected.color}
                    onChange={(event) => updateLayer(selected.id, { color: event.target.value })}
                    className="h-9 w-12 cursor-pointer rounded-lg border border-line bg-transparent"
                  />
                  <SegmentedControl
                    label="Text alignment"
                    size="sm"
                    options={[
                      { value: 'left', label: 'Left' },
                      { value: 'center', label: 'Center' },
                      { value: 'right', label: 'Right' },
                    ]}
                    value={selected.align}
                    onChange={(value) => updateLayer(selected.id, { align: value as TextAlign })}
                  />
                </div>

                <Property label={`Opacity — ${Math.round(selected.opacity * 100)}%`}>
                  <input
                    type="range"
                    min={0.1}
                    max={1}
                    step={0.05}
                    value={selected.opacity}
                    onChange={(event) => updateLayer(selected.id, { opacity: Number(event.target.value) })}
                    className="w-full accent-brand"
                    aria-label="Text opacity"
                  />
                </Property>

                <div className="grid grid-cols-2 gap-2">
                  <Property label="X">
                    <Input type="number" value={selected.x} onChange={(event) => updateLayer(selected.id, { x: Number(event.target.value) })} className="h-9 text-xs" />
                  </Property>
                  <Property label="Y">
                    <Input type="number" value={selected.y} onChange={(event) => updateLayer(selected.id, { y: Number(event.target.value) })} className="h-9 text-xs" />
                  </Property>
                  <Property label="Box width">
                    <Input type="number" min={24} value={selected.width} onChange={(event) => updateLayer(selected.id, { width: Math.max(24, Number(event.target.value)) })} className="h-9 text-xs" />
                  </Property>
                  <Property label="Box height">
                    <Input type="number" min={24} value={selected.height} onChange={(event) => updateLayer(selected.id, { height: Math.max(24, Number(event.target.value)) })} className="h-9 text-xs" />
                  </Property>
                  <Property label="Rotation">
                    <Input type="number" value={selected.rotation} onChange={(event) => updateLayer(selected.id, { rotation: Number(event.target.value) })} className="h-9 text-xs" />
                  </Property>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <Property label="Background">
                    <input
                      type="color"
                      aria-label="Text background colour"
                      value={selected.background ?? '#000000'}
                      onChange={(event) => updateLayer(selected.id, { background: event.target.value })}
                      className="h-9 w-full cursor-pointer rounded-lg border border-line bg-transparent"
                    />
                  </Property>
                  <Property label="BG opacity">
                    <Input type="number" min={0} max={1} step={0.05} value={selected.backgroundOpacity} onChange={(event) => updateLayer(selected.id, { backgroundOpacity: Math.min(1, Math.max(0, Number(event.target.value))) })} className="h-9 text-xs" />
                  </Property>
                  <Property label="Outline">
                    <input
                      type="color"
                      aria-label="Text outline colour"
                      value={selected.strokeColor ?? '#000000'}
                      onChange={(event) => updateLayer(selected.id, { strokeColor: event.target.value })}
                      className="h-9 w-full cursor-pointer rounded-lg border border-line bg-transparent"
                    />
                  </Property>
                  <Property label="Outline width">
                    <Input type="number" min={0} max={12} step={0.5} value={selected.strokeWidth} onChange={(event) => updateLayer(selected.id, { strokeWidth: Math.max(0, Number(event.target.value)) })} className="h-9 text-xs" />
                  </Property>
                </div>
                <div className="flex items-center gap-2">
                  <Checkbox
                    label="Text shadow"
                    checked={selected.shadow !== null}
                    onChange={(event) =>
                      updateLayer(selected.id, {
                        shadow: event.target.checked
                          ? { color: 'rgba(0,0,0,0.55)', blur: 6, offsetX: 2, offsetY: 2 }
                          : null,
                      })
                    }
                  />
                  <Button variant="ghost" size="sm" onClick={() => deleteLayer(selected.id)}>
                    <Icon name="trash" size={14} />
                    Delete
                  </Button>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Export */}
        <ToolPanel title="Export" description="Rendered at the original image dimensions. Editor handles are never included.">
          <div className="flex flex-wrap items-end gap-3">
            <SegmentedControl
              label="Export format"
              options={EXPORT_FORMATS.map((entry) => ({ value: entry.value, label: entry.label }))}
              value={exportFormat}
              onChange={(value) => {
                setExportFormat(value as ExportFormat)
                setExportBlob(null)
              }}
            />
            {exportFormat !== 'png' && (
              <Property label={`Quality — ${Math.round(quality * 100)}%`} className="w-40">
                <input
                  type="range"
                  min={0.5}
                  max={1}
                  step={0.05}
                  value={quality}
                  onChange={(event) => setQuality(Number(event.target.value))}
                  className="w-full accent-brand"
                  aria-label="Export quality"
                />
              </Property>
            )}
            <Property label="File name" className="min-w-[12rem] flex-1">
              <Input value={filename} onChange={(event) => setFilename(event.target.value)} className="h-10 text-sm" />
            </Property>
            <Button onClick={() => void generateExport()} disabled={busy} size="md">
              {busy ? <Icon name="refresh" size={16} /> : <Icon name="image" size={16} />}
              {busy ? 'Rendering…' : 'Render preview'}
            </Button>
          </div>

          {exportFormat === 'jpeg' && (
            <p className="text-xs text-warning">
              JPG has no alpha channel. Transparent areas in the source image or erased areas will be flattened to black.
            </p>
          )}
          {exportFormat === 'webp' && (
            <p className="text-xs text-muted">WebP keeps transparency and is usually smaller than PNG.</p>
          )}

          {exportBlob && (
            <div className="mt-4 flex flex-wrap items-center gap-4 rounded-2xl border border-success/30 bg-success/8 p-4">
              {previewUrl && (
                <img
                  src={previewUrl}
                  alt="Preview of the exported image"
                  className="h-24 w-24 rounded-xl border border-line object-contain"
                />
              )}
              <div className="min-w-0">
                <p className="text-sm font-medium text-fg">Rendered and ready</p>
                <p className="text-xs text-muted">
                  {image.width} × {image.height} px · {formatBytes(exportBlob.size)} · {exportConfig(exportFormat).mime}
                </p>
              </div>
              <DownloadButton blob={exportBlob} filename={exportName} label="Download image" size="md" />
            </div>
          )}
        </ToolPanel>

        <p className="text-xs leading-relaxed text-muted">
          Everything happens in this browser tab. Your image and the text you type are never uploaded,
          never written to storage, and are discarded when you leave the page.
        </p>

        {/* Font picker */}
        <Modal
          open={fontPickerOpen}
          onClose={() => setFontPickerOpen(false)}
          title="Choose a font"
          description="A curated collection plus any fonts you upload. Search by name or category."
          size="lg"
        >
          <div className="flex flex-col gap-3">
            <Input
              aria-label="Search fonts"
              placeholder="Search fonts — try “serif”, “mono” or “devanagari”"
              value={fontQuery}
              onChange={(event) => setFontQuery(event.target.value)}
            />
            <div className="flex flex-wrap gap-1.5">
              {FONT_CATEGORIES.map((category) => (
                <button
                  key={category}
                  type="button"
                  onClick={() => setFontQuery(category)}
                  className={cn(
                    'rounded-full border px-2.5 py-1 text-[11px] font-medium',
                    fontQuery === category
                      ? 'border-brand bg-brand-soft text-brand'
                      : 'border-line bg-surface text-muted hover:text-fg',
                  )}
                >
                  {category}
                </button>
              ))}
            </div>
            <div className="tz-scroll tz-card max-h-80 overflow-y-auto p-2">
              {filteredFonts.length === 0 ? (
                <p className="px-3 py-8 text-center text-sm text-muted">No fonts match “{fontQuery}”.</p>
              ) : (
                <ul className="flex flex-col gap-1">
                  {filteredFonts.map((font) => (
                    <li key={font.family}>
                      <button
                        type="button"
                        onClick={() => void chooseFont(font)}
                        className={cn(
                          'flex w-full flex-col gap-1 rounded-xl px-3 py-2 text-left transition-colors hover:bg-surface-2',
                          selected?.fontFamily === font.family && 'bg-brand-soft/60',
                        )}
                      >
                        <span className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-fg">{font.label}</span>
                          <span className="text-[10px] uppercase tracking-wide text-muted">{font.category}</span>
                        </span>
                        <span
                          className="truncate text-lg text-fg"
                          style={{ fontFamily: font.family, fontWeight: 400 }}
                        >
                          {font.preview}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            {fontError && <p role="alert" className="text-xs text-danger">{fontError}</p>}
            <div className="flex flex-wrap items-center gap-2 border-t border-line pt-3">
              <input
                ref={fontInputRef}
                type="file"
                accept=".ttf,.otf,.woff,.woff2"
                className="sr-only"
                onChange={(event) => {
                  void handleFontFile(Array.from(event.target.files ?? []))
                  event.target.value = ''
                }}
              />
              <Button variant="outline" size="sm" onClick={() => fontInputRef.current?.click()}>
                <Icon name="upload" size={15} />
                Upload font
              </Button>
              <span className="text-xs text-muted">TTF, OTF, WOFF or WOFF2 · local only</span>
            </div>
          </div>
        </Modal>
      </ToolPanel>
    </div>
  )
}
