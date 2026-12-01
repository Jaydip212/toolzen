import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import {
  customFontDefinition,
  disposeCustomFont,
  ensureFontLoaded,
  FONT_CATEGORIES,
  FONT_LIBRARY,
  loadCustomFont,
  searchFonts,
  validateFontFile,
  type CustomFont,
} from './fonts'

function fontFile(name: string, size = 1024): File {
  const file = new File(['x'], name)
  Object.defineProperty(file, 'size', { value: size })
  return file
}

describe('curated font library', () => {
  it('covers every requested category', () => {
    for (const category of FONT_CATEGORIES) {
      expect(FONT_LIBRARY.some((font) => font.category === category)).toBe(true)
    }
  })

  it('includes a bundled Devanagari face with the Marathi sample', () => {
    const devanagari = FONT_LIBRARY.find((font) => font.family === 'Noto Sans Devanagari')
    expect(devanagari).toBeDefined()
    expect(devanagari?.bundled).toBe(true)
    expect(devanagari?.preview).toBe('जयविक टेक्नॉलॉजी')
  })

  it('searches by family name and by category', () => {
    expect(searchFonts(FONT_LIBRARY, 'lora').map((font) => font.family)).toContain('Lora')
    expect(searchFonts(FONT_LIBRARY, 'mono').map((font) => font.family)).toContain('Space Mono')
    expect(searchFonts(FONT_LIBRARY, 'devanagari').length).toBeGreaterThan(0)
  })

  it('requires every search term to match', () => {
    expect(searchFonts(FONT_LIBRARY, 'lora monospace')).toEqual([])
  })

  it('returns the full list for an empty query', () => {
    expect(searchFonts(FONT_LIBRARY, '  ')).toEqual(FONT_LIBRARY)
  })

  it('marks faces that ship with the app separately from system faces', () => {
    const bundled = FONT_LIBRARY.filter((font) => font.bundled)
    expect(bundled.length).toBeGreaterThan(0)
    expect(FONT_LIBRARY.some((font) => !font.bundled)).toBe(true)
  })
})

describe('font loading readiness', () => {
  it('reports a failure as false instead of throwing', async () => {
    const original = document.fonts
    Object.defineProperty(document, 'fonts', {
      configurable: true,
      value: { load: () => Promise.reject(new Error('offline')) },
    })
    await expect(ensureFontLoaded('Missing Face', 400, false, 'ABC')).resolves.toBe(false)
    Object.defineProperty(document, 'fonts', { configurable: true, value: original })
  })
})

describe('custom font upload', () => {
  const add = vi.fn()
  const remove = vi.fn()

  beforeEach(() => {
    add.mockClear()
    remove.mockClear()
    Object.defineProperty(document, 'fonts', {
      configurable: true,
      value: { add, delete: remove, load: () => Promise.resolve([]) },
    })
    class FakeFontFace {
      family: string
      constructor(family: string, _source: ArrayBuffer) {
        this.family = family
      }
      load() {
        return Promise.resolve(this)
      }
    }
    vi.stubGlobal('FontFace', FakeFontFace)
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('accepts TTF, OTF, WOFF and WOFF2 by extension', () => {
    for (const extension of ['ttf', 'otf', 'woff', 'woff2']) {
      expect(validateFontFile(fontFile(`family.${extension}`))).toEqual({ ok: true })
    }
  })

  it('rejects other files and oversized fonts with a named reason', () => {
    const wrong = validateFontFile(fontFile('notes.txt'))
    expect(wrong.ok).toBe(false)
    if (!wrong.ok) expect(wrong.error).toContain('not a TTF')
    const big = validateFontFile(fontFile('huge.ttf', 16 * 1024 * 1024))
    expect(big.ok).toBe(false)
  })

  it('loads a local font into the document and makes it selectable', async () => {
    const file = fontFile('My Font.ttf')
    const loaded = await loadCustomFont(file)
    expect(loaded.family).toContain('My-Font')
    expect(add).toHaveBeenCalledTimes(1)
    const definition = customFontDefinition(loaded)
    expect(definition.label).toBe('My Font')
    expect(definition.bundled).toBe(true)
  })

  it('rejects an invalid file before touching FontFace', async () => {
    await expect(loadCustomFont(fontFile('bad.exe'))).rejects.toThrow('not a TTF')
    expect(add).not.toHaveBeenCalled()
  })

  it('reports an unreadable font without adding it', async () => {
    class BrokenFontFace {
      load() {
        return Promise.reject(new Error('bad font'))
      }
    }
    vi.stubGlobal('FontFace', BrokenFontFace)
    await expect(loadCustomFont(fontFile('broken.otf'))).rejects.toThrow('could not be read as a font')
    expect(add).not.toHaveBeenCalled()
  })

  it('releases a custom face when it is discarded', () => {
    const loaded = { family: 'x', file: fontFile('x.ttf'), face: {} as FontFace } satisfies CustomFont
    disposeCustomFont(loaded)
    expect(remove).toHaveBeenCalledTimes(1)
  })
})
