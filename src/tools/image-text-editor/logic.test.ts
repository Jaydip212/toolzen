import { describe, expect, it, vi } from 'vitest'

import {
  brushStamps,
  canvasToBlob,
  commit,
  createBrushStroke,
  createLayer,
  createRectStroke,
  drawDocument,
  drawStrokes,
  drawTextLayer,
  exportConfig,
  fontShorthand,
  graphemes,
  handleAt,
  handlePoints,
  initialHistory,
  outputName,
  pointInLayer,
  redo,
  resizeLayer,
  rgbTriplet,
  rotatePoint,
  sampleColor,
  snapTo,
  undo,
  validateImageFile,
  wrapText,
  type TextLayer,
} from './logic'

/** A minimal 2D context: enough for the pure drawing decisions to be checked. */
function fakeContext(charWidth = 10): CanvasRenderingContext2D {
  return {
    font: '',
    textAlign: 'left',
    textBaseline: 'top',
    globalAlpha: 1,
    globalCompositeOperation: 'source-over',
    strokeStyle: '',
    fillStyle: '',
    lineWidth: 1,
    measureText: (text: string) => ({ width: text.length * charWidth }),
    save: vi.fn(),
    restore: vi.fn(),
    translate: vi.fn(),
    rotate: vi.fn(),
    fillRect: vi.fn(),
    clearRect: vi.fn(),
    fillText: vi.fn(),
    strokeText: vi.fn(),
    beginPath: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    stroke: vi.fn(),
    drawImage: vi.fn(),
    createLinearGradient: vi.fn(() => ({ addColorStop: vi.fn() })),
    createRadialGradient: vi.fn(() => ({ addColorStop: vi.fn() })),
    getImageData: () => ({ data: [12, 34, 56, 255] }),
  } as unknown as CanvasRenderingContext2D
}

function imageFile(name: string, type: string, size = 1024): File {
  const file = new File(['x'], name, { type })
  Object.defineProperty(file, 'size', { value: size })
  return file
}

function layer(overrides: Partial<TextLayer> = {}): TextLayer {
  return { ...createLayer(800, 600, 1), text: 'Hello', ...overrides }
}

describe('image upload validation', () => {
  it('accepts PNG, JPEG and WebP by MIME type', () => {
    for (const type of ['image/png', 'image/jpeg', 'image/webp']) {
      expect(validateImageFile(imageFile('photo.bin', type))).toEqual({ ok: true })
    }
  })

  it('accepts the right extensions when the browser reports no MIME type', () => {
    expect(validateImageFile(imageFile('photo.PNG', ''))).toEqual({ ok: true })
  })

  it('rejects unsupported formats with a named reason', () => {
    const result = validateImageFile(imageFile('animation.gif', 'image/gif'))
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.error).toContain('not a PNG, JPG or WebP')
  })

  it('rejects oversized and empty files', () => {
    const big = validateImageFile(imageFile('big.png', 'image/png', 21 * 1024 * 1024))
    expect(big.ok).toBe(false)
    if (!big.ok) expect(big.error).toContain('20 MB')
    const empty = validateImageFile(imageFile('empty.png', 'image/png', 0))
    expect(empty.ok).toBe(false)
  })
})

describe('text layers', () => {
  it('creates a visible, unlocked layer inside the image', () => {
    const created = createLayer(800, 600, 2)
    expect(created.name).toBe('Text 2')
    expect(created.visible).toBe(true)
    expect(created.locked).toBe(false)
    expect(created.x).toBeGreaterThanOrEqual(0)
    expect(created.y).toBeGreaterThanOrEqual(0)
    expect(created.x + created.width).toBeLessThanOrEqual(800)
  })

  it('uses a Devanagari-capable default font', () => {
    expect(createLayer(800, 600, 1).fontFamily).toBe('Noto Sans Devanagari')
  })

  it('builds a canvas font string with weight, style and fallbacks', () => {
    const font = fontShorthand(layer({ fontFamily: 'Lora', fontWeight: 700, italic: true, fontSize: 24 }))
    expect(font).toContain('italic 700 24px')
    expect(font).toContain('Lora')
    expect(font).toContain('Georgia')
  })

  it('keeps a Devanagari font stack for Marathi', () => {
    expect(fontShorthand(layer({ fontFamily: 'Noto Sans Devanagari' }))).toContain('Nirmala UI')
  })
})

describe('Unicode text layout', () => {
  it('round-trips Marathi and Hindi text through grapheme segmentation', () => {
    for (const text of ['जयविक टेक्नॉलॉजी', 'हिंदी भाषा', 'Hello 😀 world']) {
      expect(graphemes(text).join('')).toBe(text)
    }
  })

  it('keeps emoji intact as a single perceived character', () => {
    expect(graphemes('😀')).toEqual(['😀'])
  })

  it('wraps long text without dropping words', () => {
    const lines = wrapText(fakeContext(10), 'one two three four five six', 60)
    expect(lines.join(' ').replace(/\s+/g, ' ')).toBe('one two three four five six')
    expect(lines.every((line) => line.length * 10 <= 60)).toBe(true)
  })

  it('preserves explicit newlines and blank lines', () => {
    expect(wrapText(fakeContext(10), 'first\n\nsecond', 100)).toEqual(['first', '', 'second'])
  })

  it('breaks a single word longer than the box instead of dropping it', () => {
    const lines = wrapText(fakeContext(10), 'abcdefghijkl', 30)
    expect(lines.join('')).toBe('abcdefghijkl')
  })

  it('wraps Devanagari text without corrupting it', () => {
    const text = 'जयविक टेक्नॉलॉजी सोफ्टवेअर'
    // A realistic box is far wider than a word; no mid-word break should occur.
    const lines = wrapText(fakeContext(10), text, 200)
    expect(lines.join(' ')).toBe(text)
  })

  it('draws every line, including Devanagari, as a fillText call', () => {
    const ctx = fakeContext()
    drawTextLayer(ctx, layer({ text: 'जयविक' }), ['जयविक'])
    expect(ctx.fillText).toHaveBeenCalledWith('जयविक', expect.any(Number), expect.any(Number))
  })

  it('applies stroke and underline decorations', () => {
    const ctx = fakeContext()
    drawTextLayer(
      ctx,
      layer({ strokeColor: '#000000', strokeWidth: 2, underline: true, strikethrough: true }),
      ['Hello'],
    )
    expect(ctx.strokeText).toHaveBeenCalled()
    expect(ctx.fillRect).toHaveBeenCalled()
  })
})

describe('selection geometry', () => {
  it('finds a point inside an unrotated layer', () => {
    expect(pointInLayer(layer({ x: 100, y: 100, width: 200, height: 80 }), { x: 150, y: 120 })).toBe(true)
    expect(pointInLayer(layer({ x: 100, y: 100, width: 200, height: 80 }), { x: 400, y: 120 })).toBe(false)
  })

  it('rotates a point around a centre and back', () => {
    const center = { x: 100, y: 100 }
    const point = { x: 150, y: 100 }
    const rotated = rotatePoint(point, center, 90)
    expect(rotated.x).toBeCloseTo(100)
    expect(rotated.y).toBeCloseTo(150)
  })

  it('exposes nine handles and detects the rotation handle', () => {
    const item = layer({ x: 100, y: 100, width: 200, height: 80 })
    const points = handlePoints(item, 26)
    expect(Object.keys(points)).toHaveLength(9)
    expect(handleAt(item, points.rotate, 9)).toBe('rotate')
    expect(handleAt(item, points.se, 9)).toBe('se')
    expect(handleAt(item, { x: 150, y: 140 }, 9)).toBeNull()
  })

  it('resizes from a corner without producing a negative box', () => {
    const item = layer({ x: 100, y: 100, width: 200, height: 80 })
    const resized = resizeLayer(item, 'se', { x: 260, y: 220 })
    expect(resized.width).toBe(160)
    expect(resized.height).toBe(120)
    const collapsed = resizeLayer(item, 'nw', { x: 500, y: 500 })
    expect(collapsed.width).toBeGreaterThanOrEqual(24)
    expect(collapsed.height).toBeGreaterThanOrEqual(24)
  })

  it('snaps only within the tolerance', () => {
    expect(snapTo(103, [100], 6)).toBe(100)
    expect(snapTo(112, [100], 6)).toBe(112)
  })
})

describe('cover and erase', () => {
  it('creates a rectangle stroke with the chosen colour and mode', () => {
    const stroke = createRectStroke(10, 20, 30, 40, { color: '#ff0000', mode: 'cover' })
    expect(stroke.kind).toBe('rect')
    expect(stroke.width).toBe(30)
    expect(stroke.color).toBe('#ff0000')
  })

  it('creates a brush stroke that starts with the first point', () => {
    const stroke = createBrushStroke({ x: 5, y: 6 }, { size: 18 })
    expect(stroke.kind).toBe('brush')
    expect(stroke.points).toEqual([{ x: 5, y: 6 }])
    expect(stroke.size).toBe(18)
  })

  it('paints rectangles with a gradient when one is supplied', () => {
    const ctx = fakeContext()
    const gradient = { addColorStop: vi.fn() }
    vi.spyOn(ctx, 'createLinearGradient').mockReturnValue(gradient as never)
    drawStrokes(ctx, [createRectStroke(0, 0, 10, 10, { gradientTo: '#ffffff' })])
    expect(ctx.createLinearGradient).toHaveBeenCalled()
    expect(ctx.fillRect).toHaveBeenCalled()
    vi.restoreAllMocks()
  })

  it('uses destination-out compositing for erase strokes', () => {
    const ctx = fakeContext()
    drawStrokes(ctx, [createBrushStroke({ x: 1, y: 2 }, { mode: 'erase' })])
    expect(ctx.globalCompositeOperation).toBe('destination-out')
    expect(ctx.stroke).toHaveBeenCalled()
  })

  it('samples a pixel as a hex colour', () => {
    expect(sampleColor(fakeContext(), 3, 4)).toBe('#0c2238')
  })

  it('converts hex colours for gradient stops', () => {
    expect(rgbTriplet('#ff0000')).toBe('255,0,0')
    expect(rgbTriplet('#0f8')).toBe('0,255,136')
    expect(rgbTriplet('rgb(1, 2, 3)')).toBe('1,2,3')
  })

  it('interpolates stamps along a brush path without gaps', () => {
    expect(brushStamps([], 4)).toEqual([])
    expect(brushStamps([{ x: 1, y: 2 }], 4)).toEqual([{ x: 1, y: 2 }])
    const stamps = brushStamps([{ x: 0, y: 0 }, { x: 20, y: 0 }], 5)
    expect(stamps.length).toBe(5)
    expect(stamps[stamps.length - 1]).toEqual({ x: 20, y: 0 })
  })

  it('uses soft radial stamps when hardness is below 1', () => {
    const ctx = fakeContext()
    const gradient = { addColorStop: vi.fn() }
    vi.spyOn(ctx, 'createRadialGradient').mockReturnValue(gradient as never)
    drawStrokes(ctx, [
      createBrushStroke({ x: 5, y: 5 }, { hardness: 0.3, size: 20, color: '#ff0000' }),
    ])
    expect(ctx.createRadialGradient).toHaveBeenCalled()
    expect(ctx.fillRect).toHaveBeenCalled()
    expect(ctx.stroke).not.toHaveBeenCalled()
    expect(gradient.addColorStop).toHaveBeenCalledWith(1, 'rgba(255,0,0,0)')
    vi.restoreAllMocks()
  })

  it('keeps a hard brush as one continuous line', () => {
    const ctx = fakeContext()
    drawStrokes(ctx, [createBrushStroke({ x: 5, y: 5 }, { hardness: 1 })])
    expect(ctx.stroke).toHaveBeenCalled()
    expect(ctx.createRadialGradient).not.toHaveBeenCalled()
  })
})

describe('history', () => {
  it('commits, undoes and redoes a state', () => {
    const first = initialHistory({ value: 1 })
    const second = commit(first, { value: 2 })
    const third = commit(second, { value: 3 })
    expect(undo(third).present).toEqual({ value: 2 })
    expect(redo(undo(third)).present).toEqual({ value: 3 })
  })

  it('clears the redo branch after a new commit', () => {
    const state = commit(commit(initialHistory(0), 1), 2)
    const back = undo(state)
    expect(redo(commit(back, 9)).present).toBe(9)
    expect(commit(back, 9).future).toEqual([])
  })

  it('caps memory use at the requested limit', () => {
    let state = initialHistory(0)
    for (let i = 1; i <= 60; i += 1) state = commit(state, i, 10)
    expect(state.past).toHaveLength(10)
  })

  it('ignores a commit to the same state', () => {
    const state = initialHistory(0)
    expect(commit(state, 0)).toBe(state)
  })
})

describe('export', () => {
  it('maps formats to real MIME types and extensions', () => {
    expect(exportConfig('png').mime).toBe('image/png')
    expect(exportConfig('jpeg').extension).toBe('jpg')
    expect(exportConfig('webp').mime).toBe('image/webp')
  })

  it('names output without keeping the old extension or unsafe characters', () => {
    expect(outputName('my photo.png', 'jpeg')).toBe('my-photo-edited.jpg')
    expect(outputName('no-extension', 'webp')).toBe('no-extension-edited.webp')
  })

  it('renders visible layers only and includes cover strokes', () => {
    const ctx = fakeContext()
    const hidden = layer({ id: 'hidden', text: 'hidden', visible: false })
    const visible = layer({ id: 'visible', text: 'visible' })
    drawDocument(
      ctx,
      {} as CanvasImageSource,
      800,
      600,
      [hidden, visible],
      [createRectStroke(0, 0, 10, 10)],
      ctx,
    )
    expect(ctx.drawImage).toHaveBeenCalled()
    expect(ctx.fillRect).toHaveBeenCalled()
    expect(ctx.fillText).toHaveBeenCalledTimes(1)
    expect(ctx.fillText).toHaveBeenCalledWith('visible', expect.any(Number), expect.any(Number))
  })

  it('encodes the actual canvas, not a renamed source file', async () => {
    const blob = new Blob(['encoded'], { type: 'image/png' })
    const canvas = {
      toBlob: (callback: (value: Blob | null) => void) => callback(blob),
    } as unknown as HTMLCanvasElement
    await expect(canvasToBlob(canvas, 'png', 0.9)).resolves.toBe(blob)
  })
})
