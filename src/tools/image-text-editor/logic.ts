/**
 * Pure logic for the Image Text Editor.
 *
 * Everything here is either a data decision or a canvas drawing routine. No
 * module-level DOM state and no network access, so the behaviour can be tested
 * without a browser. The editor component owns the image, the history and the
 * pointer handling; this module decides how those things are interpreted.
 *
 * Text is drawn with canvas `fillText`, which uses the browser's own Unicode
 * shaper. That is what makes Devanagari (Marathi, Hindi) rendering correct —
 * the combining marks are shaped as a unit rather than reassembled here.
 */

/* -------------------------------------------------------------------------- */
/* Source image                                                               */
/* -------------------------------------------------------------------------- */

export const SUPPORTED_IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp'] as const
export const MAX_IMAGE_BYTES = 20 * 1024 * 1024

const EXTENSION_TYPES: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
}

export type Validation = { ok: true } | { ok: false; error: string }

/** Validate an upload before it is decoded. Corruption is checked by the caller. */
export function validateImageFile(file: File): Validation {
  if (file.size === 0) return { ok: false, error: `${file.name} is empty.` }
  if (file.size > MAX_IMAGE_BYTES) {
    return {
      ok: false,
      error: `${file.name} is larger than the 20 MB limit. Nothing was loaded.`,
    }
  }
  const mime = (file.type || '').toLowerCase()
  const dot = file.name.lastIndexOf('.')
  const extension = dot > 0 ? file.name.slice(dot + 1).toLowerCase() : ''
  const byType = SUPPORTED_IMAGE_TYPES.includes(mime as (typeof SUPPORTED_IMAGE_TYPES)[number])
  const byExtension = extension in EXTENSION_TYPES && (!mime || mime === EXTENSION_TYPES[extension])
  if (!byType && !byExtension) {
    return {
      ok: false,
      error: `${file.name} is not a PNG, JPG or WebP image.`,
    }
  }
  return { ok: true }
}

/* -------------------------------------------------------------------------- */
/* Text layers                                                                */
/* -------------------------------------------------------------------------- */

export type TextAlign = 'left' | 'center' | 'right'

export interface TextShadow {
  color: string
  blur: number
  offsetX: number
  offsetY: number
}

export interface TextLayer {
  id: string
  name: string
  text: string
  /** Top-left of the unrotated box, in source-image pixels. */
  x: number
  y: number
  width: number
  height: number
  /** Degrees clockwise. */
  rotation: number
  fontFamily: string
  fontSize: number
  /** 400 / 500 / 600 / 700. */
  fontWeight: number
  italic: boolean
  color: string
  align: TextAlign
  lineHeight: number
  letterSpacing: number
  opacity: number
  background: string | null
  backgroundOpacity: number
  strokeColor: string | null
  strokeWidth: number
  shadow: TextShadow | null
  underline: boolean
  strikethrough: boolean
  visible: boolean
  locked: boolean
}

let fallbackCounter = 0

/** A stable-enough id without requiring crypto in every environment. */
export function makeId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  fallbackCounter += 1
  return `item-${fallbackCounter}`
}

/**
 * Create a layer sized sensibly for the image it will sit on.
 *
 * The default box is 60% of the image width and stays inside the image, so a
 * newly added layer is visible without the user hunting for it.
 */
export function createLayer(imageWidth: number, imageHeight: number, index: number): TextLayer {
  const width = Math.max(80, Math.round(imageWidth * 0.6))
  const height = Math.max(40, Math.round(imageHeight * 0.14))
  return {
    id: makeId(),
    name: `Text ${index}`,
    text: 'Your text here',
    x: Math.round((imageWidth - width) / 2),
    y: Math.round((imageHeight - height) / 2),
    width,
    height,
    rotation: 0,
    fontFamily: 'Noto Sans Devanagari',
    fontSize: Math.max(16, Math.round(imageWidth / 28)),
    fontWeight: 400,
    italic: false,
    color: '#ffffff',
    align: 'left',
    lineHeight: 1.25,
    letterSpacing: 0,
    opacity: 1,
    background: null,
    backgroundOpacity: 0.6,
    strokeColor: null,
    strokeWidth: 2,
    shadow: { color: 'rgba(0,0,0,0.55)', blur: 6, offsetX: 2, offsetY: 2 },
    underline: false,
    strikethrough: false,
    visible: true,
    locked: false,
  }
}

/* -------------------------------------------------------------------------- */
/* Unicode-aware text layout                                                  */
/* -------------------------------------------------------------------------- */

/**
 * Split text into user-perceived characters.
 *
 * Devanagari combines a base consonant with dependent vowel signs, and an
 * emoji can be several code points. Splitting on code points alone would break
 * both, so `Intl.Segmenter` is preferred with a code-point fallback.
 */
export function graphemes(text: string): string[] {
  const Segmenter = (Intl as unknown as {
    Segmenter?: new (locale?: string, options?: { granularity: 'grapheme' }) => {
      segment(input: string): Iterable<{ segment: string }>
    }
  }).Segmenter
  if (Segmenter) {
    return [...new Segmenter(undefined, { granularity: 'grapheme' }).segment(text)].map(
      (part) => part.segment,
    )
  }
  return Array.from(text)
}

/** Apply canvas letter spacing when the browser supports it. */
function setLetterSpacing(ctx: CanvasRenderingContext2D, spacing: number): void {
  const canvasCtx = ctx as CanvasRenderingContext2D & { letterSpacing?: string }
  if ('letterSpacing' in canvasCtx) canvasCtx.letterSpacing = `${spacing}px`
}

/**
 * Wrap text to a maximum width, measuring with the canvas that will draw it.
 *
 * Wrapping happens at word boundaries; a word wider than the box is broken at
 * grapheme boundaries rather than dropped. Explicit newlines are always kept.
 */
export function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  letterSpacing = 0,
): string[] {
  const width = Math.max(1, maxWidth)
  setLetterSpacing(ctx, letterSpacing)
  const lines: string[] = []

  for (const paragraph of text.replace(/\r\n/g, '\n').split('\n')) {
    if (paragraph === '') {
      lines.push('')
      continue
    }
    const words = paragraph.split(/(\s+)/).filter((part) => part !== '')
    let current = ''
    for (const word of words) {
      if (/^\s+$/.test(word)) {
        if (current !== '') current += word
        continue
      }
      const candidate = current + word
      if (current.trim() !== '' && ctx.measureText(candidate).width > width) {
        lines.push(current.trimEnd())
        current = word
      } else {
        current = candidate
      }
      // A single word longer than the box is broken, never silently dropped.
      while (current.length > 0 && ctx.measureText(current).width > width) {
        const parts = graphemes(current)
        if (parts.length <= 1) break
        let take = 0
        let chunk = ''
        while (take < parts.length && ctx.measureText(chunk + parts[take]).width <= width) {
          chunk += parts[take]
          take += 1
        }
        if (take === 0) take = 1
        lines.push(graphemes(chunk).join(''))
        current = parts.slice(take).join('')
      }
    }
    lines.push(current)
  }

  setLetterSpacing(ctx, 0)
  return lines
}

/** The CSS font shorthand used for both measuring and drawing a layer. */
export function fontShorthand(layer: TextLayer): string {
  const style = layer.italic ? 'italic ' : ''
  const stack = fallbackStack(layer.fontFamily)
  return `${style}${layer.fontWeight} ${layer.fontSize}px ${stack}`
}

/** Fallbacks keep text visible while a custom or web font is still loading. */
export function fallbackStack(family: string): string {
  const lower = family.toLowerCase()
  if (/devanagari|marathi|hindi|mangal|nirmala|kohinoor/.test(lower)) {
    return `"${family}", "Noto Sans Devanagari", "Nirmala UI", "Mangal", sans-serif`
  }
  if (/mono|code|courier/.test(lower)) return `"${family}", "Courier New", monospace`
  if (/serif|lora|playfair|georgia|times/.test(lower)) return `"${family}", Georgia, serif`
  if (/hand|script|pacifico|comic/.test(lower)) return `"${family}", cursive`
  if (/display|bangers|impact/.test(lower)) return `"${family}", Impact, sans-serif`
  return `"${family}", Arial, sans-serif`
}

/**
 * Draw a text layer at the origin of the current transform.
 *
 * The caller sets up translation/rotation and has already set the font on the
 * context. Keeping this as a separate routine makes the export path identical
 * to the on-screen path.
 */
export function drawTextLayer(
  ctx: CanvasRenderingContext2D,
  layer: TextLayer,
  lines: string[],
): void {
  ctx.save()
  ctx.globalAlpha = layer.opacity
  ctx.translate(layer.x + layer.width / 2, layer.y + layer.height / 2)
  ctx.rotate((layer.rotation * Math.PI) / 180)

  const left = -layer.width / 2
  const top = -layer.height / 2

  if (layer.background && layer.backgroundOpacity > 0) {
    ctx.save()
    ctx.globalAlpha = layer.opacity * layer.backgroundOpacity
    ctx.fillStyle = layer.background
    ctx.fillRect(left, top, layer.width, layer.height)
    ctx.restore()
  }

  ctx.font = fontShorthand(layer)
  setLetterSpacing(ctx, layer.letterSpacing)
  ctx.textBaseline = 'top'
  ctx.textAlign = layer.align
  const anchorX = layer.align === 'left' ? left : layer.align === 'center' ? 0 : -left
  const lineHeight = Math.max(1, layer.fontSize * layer.lineHeight)

  lines.forEach((line, index) => {
    const y = top + index * lineHeight
    if (layer.shadow) {
      ctx.shadowColor = layer.shadow.color
      ctx.shadowBlur = layer.shadow.blur
      ctx.shadowOffsetX = layer.shadow.offsetX
      ctx.shadowOffsetY = layer.shadow.offsetY
    }
    if (layer.strokeColor && layer.strokeWidth > 0) {
      ctx.lineWidth = layer.strokeWidth
      ctx.lineJoin = 'round'
      ctx.strokeStyle = layer.strokeColor
      ctx.strokeText(line, anchorX, y)
    }
    ctx.fillStyle = layer.color
    ctx.fillText(line, anchorX, y)
    ctx.shadowColor = 'transparent'
    ctx.shadowBlur = 0
    ctx.shadowOffsetX = 0
    ctx.shadowOffsetY = 0

    if (line !== '' && (layer.underline || layer.strikethrough)) {
      const metrics = ctx.measureText(line)
      const lineWidth = metrics.width
      const startX =
        layer.align === 'left'
          ? anchorX
          : layer.align === 'center'
            ? anchorX - lineWidth / 2
            : anchorX - lineWidth
      const thickness = Math.max(1, Math.round(layer.fontSize / 14))
      if (layer.underline) {
        ctx.fillStyle = layer.color
        ctx.fillRect(startX, y + layer.fontSize * 0.95, lineWidth, thickness)
      }
      if (layer.strikethrough) {
        ctx.fillStyle = layer.color
        ctx.fillRect(startX, y + layer.fontSize * 0.5, lineWidth, thickness)
      }
    }
  })
  ctx.restore()
}

/* -------------------------------------------------------------------------- */
/* Cover and eraser strokes                                                   */
/* -------------------------------------------------------------------------- */

export interface BrushPoint {
  x: number
  y: number
}

/** The editable state: small data snapshots, never full image copies. */
export interface EditorDocument {
  layers: TextLayer[]
  strokes: CoverStroke[]
}

export interface CoverStroke {
  id: string
  kind: 'rect' | 'brush'
  mode: 'cover' | 'erase'
  color: string
  /** Optional second colour for a linear gradient fill on rectangles. */
  gradientTo: string | null
  opacity: number
  /** Rectangle geometry. */
  x: number
  y: number
  width: number
  height: number
  /** Brush geometry. */
  points: BrushPoint[]
  size: number
  /** 0 = very soft edge, 1 = hard edge. Only used by brush strokes. */
  hardness: number
}

/**
 * Convert a CSS hex colour to the rgb triplet used by gradient stops.
 * Named colours and rgba() strings fall back to white rather than throwing —
 * the picker only produces hex values, so this is a safety net.
 */
export function rgbTriplet(color: string): string {
  const hex = color.trim()
  if (/^#[\da-f]{3}$/i.test(hex)) {
    return hex
      .slice(1)
      .split('')
      .map((digit) => digit + digit)
      .map((pair) => parseInt(pair, 16))
      .join(',')
  }
  if (/^#[\da-f]{6}$/i.test(hex)) {
    return [0, 2, 4]
      .map((offset) => parseInt(hex.slice(offset + 1, offset + 3), 16))
      .join(',')
  }
  const rgba = hex.match(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i)
  return rgba ? `${rgba[1]},${rgba[2]},${rgba[3]}` : '255,255,255'
}

/** Points spaced along a brush path so soft stamps join without gaps. */
export function brushStamps(points: BrushPoint[], spacing: number): BrushPoint[] {
  if (points.length === 0) return []
  if (points.length === 1) return [points[0]!]
  const gap = Math.max(1, spacing)
  const result: BrushPoint[] = [points[0]!]
  for (let index = 1; index < points.length; index += 1) {
    const from = points[index - 1]!
    const to = points[index]!
    const distance = Math.hypot(to.x - from.x, to.y - from.y)
    const steps = Math.max(1, Math.ceil(distance / gap))
    for (let step = 1; step <= steps; step += 1) {
      const ratio = step / steps
      result.push({
        x: from.x + (to.x - from.x) * ratio,
        y: from.y + (to.y - from.y) * ratio,
      })
    }
  }
  return result
}

export function createRectStroke(
  x: number,
  y: number,
  width: number,
  height: number,
  options: Partial<CoverStroke> = {},
): CoverStroke {
  return {
    id: makeId(),
    kind: 'rect',
    mode: 'cover',
    color: '#ffffff',
    gradientTo: null,
    opacity: 1,
    x,
    y,
    width,
    height,
    points: [],
    size: 0,
    hardness: 1,
    ...options,
  }
}

export function createBrushStroke(point: BrushPoint, options: Partial<CoverStroke> = {}): CoverStroke {
  return {
    id: makeId(),
    kind: 'brush',
    mode: 'cover',
    color: '#ffffff',
    gradientTo: null,
    opacity: 1,
    x: 0,
    y: 0,
    width: 0,
    height: 0,
    points: [point],
    size: 24,
    hardness: 1,
    ...options,
  }
}

/** Draw every cover stroke in order onto a context holding the source image. */
export function drawStrokes(ctx: CanvasRenderingContext2D, strokes: CoverStroke[]): void {
  for (const stroke of strokes) {
    ctx.save()
    ctx.globalAlpha = stroke.opacity
    if (stroke.mode === 'erase') ctx.globalCompositeOperation = 'destination-out'
    else ctx.globalCompositeOperation = 'source-over'

    if (stroke.kind === 'rect') {
      if (stroke.gradientTo) {
        const gradient = ctx.createLinearGradient(
          stroke.x,
          stroke.y,
          stroke.x + stroke.width,
          stroke.y + stroke.height,
        )
        gradient.addColorStop(0, stroke.color)
        gradient.addColorStop(1, stroke.gradientTo)
        ctx.fillStyle = gradient
      } else {
        ctx.fillStyle = stroke.color
      }
      ctx.fillRect(stroke.x, stroke.y, stroke.width, stroke.height)
    } else if (stroke.points.length > 0) {
      const hardness = Math.min(1, Math.max(0, stroke.hardness ?? 1))
      if (hardness >= 0.99) {
        // A hard brush is one continuous round-capped line.
        ctx.strokeStyle = stroke.color
        ctx.lineWidth = Math.max(1, stroke.size)
        ctx.lineCap = 'round'
        ctx.lineJoin = 'round'
        ctx.beginPath()
        ctx.moveTo(stroke.points[0]!.x, stroke.points[0]!.y)
        for (let i = 1; i < stroke.points.length; i += 1) {
          ctx.lineTo(stroke.points[i]!.x, stroke.points[i]!.y)
        }
        // A single tap still paints a dot.
        if (stroke.points.length === 1) ctx.lineTo(stroke.points[0]!.x + 0.01, stroke.points[0]!.y)
        ctx.stroke()
      } else {
        // A soft brush is a chain of radial-gradient stamps. Only the alpha
        // channel matters for erase, so a black gradient works for both modes.
        const triplet = stroke.mode === 'erase' ? '0,0,0' : rgbTriplet(stroke.color)
        const radius = Math.max(1, stroke.size / 2)
        const core = Math.max(0.01, Math.min(0.99, hardness))
        for (const point of brushStamps(stroke.points, radius * 0.5)) {
          const gradient = ctx.createRadialGradient(point.x, point.y, 0, point.x, point.y, radius)
          gradient.addColorStop(0, `rgba(${triplet},1)`)
          gradient.addColorStop(core, `rgba(${triplet},1)`)
          gradient.addColorStop(1, `rgba(${triplet},0)`)
          ctx.fillStyle = gradient
          ctx.fillRect(point.x - radius, point.y - radius, radius * 2, radius * 2)
        }
      }
    }
    ctx.restore()
  }
}

/** Read one pixel from a canvas as a CSS hex colour, for the eyedropper. */
export function sampleColor(ctx: CanvasRenderingContext2D, x: number, y: number): string {
  const data = ctx.getImageData(Math.round(x), Math.round(y), 1, 1).data
  const hex = (value: number) => value.toString(16).padStart(2, '0')
  return `#${hex(data[0] ?? 0)}${hex(data[1] ?? 0)}${hex(data[2] ?? 0)}`
}

/* -------------------------------------------------------------------------- */
/* Selection geometry                                                         */
/* -------------------------------------------------------------------------- */

export type HandleId = 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w' | 'rotate'

export interface Point {
  x: number
  y: number
}

/** Rotate a point around a centre by degrees. */
export function rotatePoint(point: Point, center: Point, degrees: number): Point {
  const radians = (degrees * Math.PI) / 180
  const dx = point.x - center.x
  const dy = point.y - center.y
  return {
    x: center.x + dx * Math.cos(radians) - dy * Math.sin(radians),
    y: center.y + dx * Math.sin(radians) + dy * Math.cos(radians),
  }
}

/** Whether a point lies inside a layer's rotated box. */
export function pointInLayer(layer: TextLayer, point: Point): boolean {
  const center = { x: layer.x + layer.width / 2, y: layer.y + layer.height / 2 }
  const local = rotatePoint(point, center, -layer.rotation)
  return (
    local.x >= layer.x &&
    local.x <= layer.x + layer.width &&
    local.y >= layer.y &&
    local.y <= layer.y + layer.height
  )
}

/** Screen positions of the eight resize handles and the rotation handle. */
export function handlePoints(layer: TextLayer, rotateOffset: number): Record<HandleId, Point> {
  const center = { x: layer.x + layer.width / 2, y: layer.y + layer.height / 2 }
  const { x, y, width, height } = layer
  const local: Record<HandleId, Point> = {
    nw: { x, y },
    n: { x: x + width / 2, y },
    ne: { x: x + width, y },
    e: { x: x + width, y: y + height / 2 },
    se: { x: x + width, y: y + height },
    s: { x: x + width / 2, y: y + height },
    sw: { x, y: y + height },
    w: { x, y: y + height / 2 },
    rotate: { x: x + width / 2, y: y - rotateOffset },
  }
  const result = {} as Record<HandleId, Point>
  for (const key of Object.keys(local) as HandleId[]) {
    result[key] = rotatePoint(local[key], center, layer.rotation)
  }
  return result
}

/** Which handle, if any, is under a point. */
export function handleAt(layer: TextLayer, point: Point, radius: number): HandleId | null {
  const points = handlePoints(layer, Math.max(20, radius * 3))
  for (const key of Object.keys(points) as HandleId[]) {
    const handle = points[key]
    if (Math.hypot(handle.x - point.x, handle.y - point.y) <= radius) return key
  }
  return null
}

/** Snap a coordinate to any guide within a tolerance, else return it unchanged. */
export function snapTo(value: number, guides: number[], tolerance = 6): number {
  let best = value
  let distance = tolerance
  for (const guide of guides) {
    const delta = Math.abs(value - guide)
    if (delta < distance) {
      distance = delta
      best = guide
    }
  }
  return best
}

/** Apply a resize handle to a layer, keeping a minimum usable box. */
export function resizeLayer(layer: TextLayer, handle: HandleId, point: Point): TextLayer {
  // Resizing is done in the layer's unrotated space.
  const center = { x: layer.x + layer.width / 2, y: layer.y + layer.height / 2 }
  const local = rotatePoint(point, center, -layer.rotation)
  let { x, y, width, height } = layer
  const min = 24

  if (handle.includes('w')) {
    const right = x + width
    x = Math.min(local.x, right - min)
    width = right - x
  }
  if (handle.includes('e')) width = Math.max(min, local.x - x)
  if (handle === 'n') {
    const bottom = y + height
    y = Math.min(local.y, bottom - min)
    height = bottom - y
  }
  if (handle === 's') height = Math.max(min, local.y - y)
  if (handle === 'nw' || handle === 'ne' || handle === 'sw' || handle === 'se') {
    // Corners already adjusted width via w/e; vertical is handled here.
    if (handle.startsWith('n')) {
      const bottom = y + height
      y = Math.min(local.y, bottom - min)
      height = bottom - y
    } else {
      height = Math.max(min, local.y - y)
    }
  }
  return { ...layer, x: Math.round(x), y: Math.round(y), width: Math.round(width), height: Math.round(height) }
}

/* -------------------------------------------------------------------------- */
/* History                                                                    */
/* -------------------------------------------------------------------------- */

export interface History<T> {
  past: T[]
  present: T
  future: T[]
}

export function initialHistory<T>(present: T): History<T> {
  return { past: [], present, future: [] }
}

/** Commit a new state, dropping the redo branch and capping memory use. */
export function commit<T>(history: History<T>, next: T, limit = 50): History<T> {
  if (next === history.present) return history
  const past = [...history.past, history.present]
  return {
    past: past.length > limit ? past.slice(past.length - limit) : past,
    present: next,
    future: [],
  }
}

export function undo<T>(history: History<T>): History<T> {
  if (history.past.length === 0) return history
  const previous = history.past[history.past.length - 1]!
  return {
    past: history.past.slice(0, -1),
    present: previous,
    future: [history.present, ...history.future],
  }
}

export function redo<T>(history: History<T>): History<T> {
  if (history.future.length === 0) return history
  const [next, ...rest] = history.future
  return {
    past: [...history.past, history.present],
    present: next!,
    future: rest,
  }
}

/* -------------------------------------------------------------------------- */
/* Export                                                                     */
/* -------------------------------------------------------------------------- */

export type ExportFormat = 'png' | 'jpeg' | 'webp'

export const EXPORT_FORMATS: { value: ExportFormat; label: string; mime: string; extension: string }[] = [
  { value: 'png', label: 'PNG', mime: 'image/png', extension: 'png' },
  { value: 'jpeg', label: 'JPG', mime: 'image/jpeg', extension: 'jpg' },
  { value: 'webp', label: 'WebP', mime: 'image/webp', extension: 'webp' },
]

export function exportConfig(format: ExportFormat) {
  return EXPORT_FORMATS.find((entry) => entry.value === format) ?? EXPORT_FORMATS[0]!
}

/** Compose the source image, cover edits and every visible text layer. */
export function drawDocument(
  ctx: CanvasRenderingContext2D,
  image: CanvasImageSource,
  width: number,
  height: number,
  layers: TextLayer[],
  strokes: CoverStroke[],
  measureCtx: CanvasRenderingContext2D,
): void {
  ctx.clearRect(0, 0, width, height)
  ctx.drawImage(image, 0, 0, width, height)
  drawStrokes(ctx, strokes)

  // Set the font once per layer on the measuring context before wrapping, then
  // draw with the same font on the target context.
  for (const layer of layers) {
    if (!layer.visible) continue
    measureCtx.font = fontShorthand(layer)
    setLetterSpacing(measureCtx, layer.letterSpacing)
    const lines = wrapText(measureCtx, layer.text, layer.width, layer.letterSpacing)
    drawTextLayer(ctx, layer, lines)
  }
}

export function canvasToBlob(
  canvas: HTMLCanvasElement,
  format: ExportFormat,
  quality: number,
): Promise<Blob> {
  const config = exportConfig(format)
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('The browser could not encode the image.'))),
      config.mime,
      format === 'png' ? undefined : Math.min(1, Math.max(0, quality)),
    )
  })
}

/** Output filename, always with the chosen extension and never a reserved name. */
export function outputName(sourceName: string, format: ExportFormat): string {
  const dot = sourceName.lastIndexOf('.')
  const stem = dot > 0 ? sourceName.slice(0, dot) : sourceName
  const safe = stem.replace(/[^\p{L}\p{N}._-]+/gu, '-').replace(/^-+|-+$/g, '') || 'edited-image'
  return `${safe}-edited.${exportConfig(format).extension}`
}
