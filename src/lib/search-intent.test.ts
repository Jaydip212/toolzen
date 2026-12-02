import { describe, expect, it } from 'vitest'

import { emptyStateSuggestions, highlightParts, intentQueries } from './search-intent'

describe('search intent', () => {
  it('expands common user phrasings into registry queries', () => {
    expect(intentQueries('reduce file size')).toContain('compress')
    expect(intentQueries('change image format')).toContain('image format converter')
    expect(intentQueries('resize picture')).toContain('resize')
    expect(intentQueries('edit PDF')).toContain('edit pdf')
  })

  it('returns nothing for an empty query', () => {
    expect(intentQueries('   ')).toEqual([])
  })

  it('does not repeat the same expansion', () => {
    expect(new Set(intentQueries('reduce file size compress')).size).toBe(intentQueries('reduce file size compress').length)
  })

  it('splits text into matched and unmatched parts', () => {
    const parts = highlightParts('Compress PDF files', 'compress')
    expect(parts.some((part) => part.match && part.text.toLowerCase() === 'compress')).toBe(true)
    expect(parts.filter((part) => part.match)).toHaveLength(1)
  })

  it('returns a single part when there is no query', () => {
    expect(highlightParts('Hello', '')).toEqual([{ text: 'Hello', match: false }])
  })

  it('offers real suggestions in the empty state', () => {
    expect(emptyStateSuggestions().length).toBeGreaterThan(0)
    for (const suggestion of emptyStateSuggestions()) expect(suggestion.query.length).toBeGreaterThan(0)
  })
})
