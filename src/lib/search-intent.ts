/**
 * Intent-based search expansion for the global tool palette.
 *
 * The registry's ranking is deliberately left untouched: this module only
 * suggests extra queries so a phrase like "reduce file size" can also surface
 * compression tools. No query is logged or sent anywhere.
 */

interface Intent {
  test: RegExp
  queries: string[]
  label: string
  suggestion: string
}

const INTENTS: Intent[] = [
  { test: /reduce|smaller|shrink|file size|compress/i, queries: ['compress'], label: 'Compress a file', suggestion: 'compress' },
  { test: /change.*format|convert.*image|image format/i, queries: ['image format converter'], label: 'Change image format', suggestion: 'format' },
  { test: /edit.*pdf|annotate.*pdf|mark.*pdf/i, queries: ['edit pdf'], label: 'Edit a PDF', suggestion: 'pdf' },
  { test: /convert.*word|word.*pdf|docx/i, queries: ['word to pdf', 'pdf to word'], label: 'Convert Word and PDF', suggestion: 'word' },
  { test: /resize|picture|dimensions/i, queries: ['resize'], label: 'Resize an image', suggestion: 'resize' },
  { test: /remove.*background|background colou?r/i, queries: ['background'], label: 'Background tools', suggestion: 'background' },
  { test: /crop/i, queries: ['crop'], label: 'Crop an image or PDF', suggestion: 'crop' },
  { test: /merge|combine|join/i, queries: ['merge'], label: 'Merge files', suggestion: 'merge' },
  { test: /split|separate|extract pages/i, queries: ['split'], label: 'Split files', suggestion: 'split' },
  { test: /password|lock|protect|unlock/i, queries: ['password'], label: 'Password tools', suggestion: 'password' },
  { test: /qr|barcode/i, queries: ['qr', 'barcode'], label: 'QR and barcode tools', suggestion: 'qr' },
  { test: /hash|checksum|verify/i, queries: ['hash'], label: 'Hashing tools', suggestion: 'hash' },
  { test: /calculate|calculator/i, queries: ['calculator'], label: 'Calculators', suggestion: 'calculator' },
]

/** Queries worth trying when the user's own query returns too few results. */
export function intentQueries(query: string): string[] {
  const trimmed = query.trim()
  if (trimmed === '') return []
  const found: string[] = []
  for (const intent of INTENTS) {
    if (!intent.test.test(trimmed)) continue
    for (const term of intent.queries) if (!found.includes(term)) found.push(term)
  }
  return found
}

/** Suggestions shown in the empty state, each backed by a real search term. */
export function emptyStateSuggestions(): Array<{ label: string; query: string }> {
  return INTENTS.slice(0, 6).map((intent) => ({ label: intent.label, query: intent.suggestion }))
}

/** Split text around matched terms so the UI can highlight them. */
export function highlightParts(text: string, query: string): Array<{ text: string; match: boolean }> {
  const terms = query
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter((term) => term.length > 1)
  if (terms.length === 0) return [{ text, match: false }]

  const escaped = terms.map((term) => term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
  const regex = new RegExp(`(${escaped.join('|')})`, 'gi')
  return text
    .split(regex)
    .filter((part) => part !== '')
    .map((part) => ({ text: part, match: terms.includes(part.toLowerCase()) }))
}
