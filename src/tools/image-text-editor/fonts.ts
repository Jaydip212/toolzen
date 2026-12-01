/**
 * Font catalogue for the Image Text Editor.
 *
 * Bundled faces are open-licensed (SIL Open Font License) and imported from
 * @fontsource so the editor never needs a network request at edit or export
 * time. They are only pulled into the lazy-loaded editor chunk, not the main
 * bundle. System faces are offered as familiar extras; their availability is
 * browser/OS dependent and the fallback stack keeps text visible either way.
 *
 * Custom fonts are loaded with the browser FontFace API from a local file and
 * never leave the device.
 */

import '@fontsource/lora/latin-400.css'
import '@fontsource/lora/latin-400-italic.css'
import '@fontsource/lora/latin-700.css'
import '@fontsource/playfair-display/latin-400.css'
import '@fontsource/playfair-display/latin-700.css'
import '@fontsource/space-mono/latin-400.css'
import '@fontsource/space-mono/latin-700.css'
import '@fontsource/pacifico/latin-400.css'
import '@fontsource/bangers/latin-400.css'
import '@fontsource/noto-sans-devanagari/devanagari-400.css'
import '@fontsource/noto-sans-devanagari/devanagari-600.css'

import { makeId, type Validation } from './logic'

export type FontCategory =
  | 'Sans-serif'
  | 'Serif'
  | 'Display'
  | 'Monospace'
  | 'Handwriting'
  | 'Decorative'
  | 'Devanagari'

export interface FontDefinition {
  /** The exact family name used in CSS and canvas font strings. */
  family: string
  label: string
  category: FontCategory
  weights: number[]
  italic: boolean
  /** True when the face ships with the app and is guaranteed at export time. */
  bundled: boolean
  /** Text used in the picker preview. */
  preview: string
}

/** The curated library. It is deliberately labelled as curated, not exhaustive. */
export const FONT_LIBRARY: FontDefinition[] = [
  // Sans-serif
  { family: 'Inter', label: 'Inter', category: 'Sans-serif', weights: [400, 500, 600, 700], italic: true, bundled: true, preview: 'Clean and modern' },
  { family: 'Arial', label: 'Arial', category: 'Sans-serif', weights: [400, 700], italic: true, bundled: false, preview: 'Everyday sans' },
  { family: 'Helvetica', label: 'Helvetica', category: 'Sans-serif', weights: [400, 700], italic: true, bundled: false, preview: 'Neutral classic' },
  { family: 'Verdana', label: 'Verdana', category: 'Sans-serif', weights: [400, 700], italic: true, bundled: false, preview: 'Wide and readable' },
  { family: 'Tahoma', label: 'Tahoma', category: 'Sans-serif', weights: [400, 700], italic: true, bundled: false, preview: 'Compact sans' },
  { family: 'Trebuchet MS', label: 'Trebuchet MS', category: 'Sans-serif', weights: [400, 700], italic: true, bundled: false, preview: 'Friendly sans' },

  // Serif
  { family: 'Lora', label: 'Lora', category: 'Serif', weights: [400, 500, 600, 700], italic: true, bundled: true, preview: 'Editorial serif' },
  { family: 'Georgia', label: 'Georgia', category: 'Serif', weights: [400, 700], italic: true, bundled: false, preview: 'Screen serif' },
  { family: 'Times New Roman', label: 'Times New Roman', category: 'Serif', weights: [400, 700], italic: true, bundled: false, preview: 'Traditional serif' },
  { family: 'Cambria', label: 'Cambria', category: 'Serif', weights: [400, 700], italic: true, bundled: false, preview: 'Book serif' },

  // Display
  { family: 'Playfair Display', label: 'Playfair Display', category: 'Display', weights: [400, 500, 600, 700], italic: true, bundled: true, preview: 'Elegant headline' },
  { family: 'Impact', label: 'Impact', category: 'Display', weights: [400], italic: false, bundled: false, preview: 'Bold poster' },
  { family: 'Arial Black', label: 'Arial Black', category: 'Display', weights: [400], italic: false, bundled: false, preview: 'Heavy sans' },

  // Monospace
  { family: 'Space Mono', label: 'Space Mono', category: 'Monospace', weights: [400, 700], italic: true, bundled: true, preview: 'Code and data' },
  { family: 'Courier New', label: 'Courier New', category: 'Monospace', weights: [400, 700], italic: true, bundled: false, preview: 'Typewriter' },
  { family: 'Consolas', label: 'Consolas', category: 'Monospace', weights: [400, 700], italic: true, bundled: false, preview: 'Developer mono' },

  // Handwriting
  { family: 'Pacifico', label: 'Pacifico', category: 'Handwriting', weights: [400], italic: false, bundled: true, preview: 'Casual script' },
  { family: 'Comic Sans MS', label: 'Comic Sans MS', category: 'Handwriting', weights: [400, 700], italic: true, bundled: false, preview: 'Playful hand' },

  // Decorative
  { family: 'Bangers', label: 'Bangers', category: 'Decorative', weights: [400], italic: false, bundled: true, preview: 'Comic display' },
  { family: 'Copperplate', label: 'Copperplate', category: 'Decorative', weights: [400, 700], italic: false, bundled: false, preview: 'Engraved caps' },

  // Devanagari — required for Marathi and Hindi.
  {
    family: 'Noto Sans Devanagari',
    label: 'Noto Sans Devanagari',
    category: 'Devanagari',
    weights: [400, 500, 600, 700],
    italic: false,
    bundled: true,
    preview: 'जयविक टेक्नॉलॉजी',
  },
  { family: 'Mangal', label: 'Mangal', category: 'Devanagari', weights: [400, 700], italic: false, bundled: false, preview: 'मराठी मजकूर' },
  { family: 'Nirmala UI', label: 'Nirmala UI', category: 'Devanagari', weights: [400, 700], italic: false, bundled: false, preview: 'हिंदी पाठ' },
  { family: 'Kohinoor Devanagari', label: 'Kohinoor Devanagari', category: 'Devanagari', weights: [400, 600], italic: false, bundled: false, preview: 'देवनागरी' },
]

export const FONT_CATEGORIES: FontCategory[] = [
  'Sans-serif',
  'Serif',
  'Display',
  'Monospace',
  'Handwriting',
  'Decorative',
  'Devanagari',
]

/** Search by family name or category, case-insensitively. */
export function searchFonts(fonts: FontDefinition[], query: string): FontDefinition[] {
  const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean)
  if (terms.length === 0) return fonts
  return fonts.filter((font) => {
    const haystack = `${font.family} ${font.category}`.toLowerCase()
    return terms.every((term) => haystack.includes(term))
  })
}

const loadCache = new Map<string, Promise<boolean>>()

/**
 * Ask the browser to load a face before it is measured or drawn.
 *
 * A failure is reported as `false` rather than thrown: a missing system face
 * simply falls back, and the editor stays usable. Bundled faces are registered
 * by the CSS imports above, so this is a readiness check, not a download.
 */
export function ensureFontLoaded(family: string, weight = 400, italic = false, sample = 'ABC'): Promise<boolean> {
  const key = `${family}|${weight}|${italic}|${sample}`
  const cached = loadCache.get(key)
  if (cached) return cached

  const promise = (async () => {
    if (typeof document === 'undefined' || !document.fonts?.load) return false
    const style = italic ? 'italic ' : ''
    const spec = `${style}${weight} 16px "${family}"`
    try {
      const loaded = await document.fonts.load(spec, sample)
      return loaded.length > 0
    } catch {
      return false
    }
  })()
  loadCache.set(key, promise)
  return promise
}

/* -------------------------------------------------------------------------- */
/* User-supplied fonts                                                        */
/* -------------------------------------------------------------------------- */

const CUSTOM_FONT_EXTENSIONS = ['ttf', 'otf', 'woff', 'woff2']
const MAX_FONT_BYTES = 15 * 1024 * 1024

export interface CustomFont {
  family: string
  file: File
  face: FontFace
}

export function validateFontFile(file: File): Validation {
  if (file.size === 0) return { ok: false, error: `${file.name} is empty.` }
  if (file.size > MAX_FONT_BYTES) {
    return { ok: false, error: `${file.name} is over the 15 MB font limit.` }
  }
  const dot = file.name.lastIndexOf('.')
  const extension = dot > 0 ? file.name.slice(dot + 1).toLowerCase() : ''
  if (!CUSTOM_FONT_EXTENSIONS.includes(extension)) {
    return { ok: false, error: `${file.name} is not a TTF, OTF, WOFF or WOFF2 font file.` }
  }
  return { ok: true }
}

/**
 * Load a local font file into the document and return a selectable definition.
 *
 * The bytes are handed straight to FontFace; no object URL is created and no
 * upload occurs. An invalid or unsupported file rejects with a readable error.
 */
export async function loadCustomFont(file: File): Promise<CustomFont> {
  const valid = validateFontFile(file)
  if (!valid.ok) throw new Error(valid.error)

  if (typeof FontFace === 'undefined' || !document.fonts?.add) {
    throw new Error('This browser does not support loading custom fonts.')
  }

  const dot = file.name.lastIndexOf('.')
  const stem = dot > 0 ? file.name.slice(0, dot) : file.name
  const safe = stem.replace(/[^\p{L}\p{N}-]+/gu, '-').slice(0, 40) || 'Custom'
  const family = `TOOLZEN Custom ${safe} ${makeId().slice(0, 6)}`
  const bytes = await file.arrayBuffer()
  const face = new FontFace(family, bytes)
  try {
    await face.load()
  } catch {
    throw new Error(`“${file.name}” could not be read as a font. Try a different file.`)
  }
  document.fonts.add(face)
  return { family, file, face }
}

/** Remove a custom face when the editor is reset or the font is discarded. */
export function disposeCustomFont(font: CustomFont): void {
  try {
    document.fonts?.delete(font.face)
  } catch {
    // Nothing to do — the browser may already have released the face.
  }
}

/** Turn a loaded custom font into a picker entry. */
export function customFontDefinition(font: CustomFont): FontDefinition {
  const dot = font.file.name.lastIndexOf('.')
  const label = dot > 0 ? font.file.name.slice(0, dot) : font.file.name
  return {
    family: font.family,
    label,
    category: 'Decorative',
    weights: [400, 700],
    italic: false,
    bundled: true,
    preview: 'Your custom font',
  }
}
