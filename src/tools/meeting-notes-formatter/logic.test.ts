import { describe, expect, it } from 'vitest'

import { formatNotes, parseNotes } from './logic'

describe('meeting notes formatter', () => {
  it('sorts lines into sections', () => {
    const parsed = parseNotes('Attendees: Ada, Vik\n- Ship release\nDecision: Friday\n? Who reviews?')
    expect(parsed.attendees).toEqual(['Ada, Vik'])
    expect(parsed.actions).toEqual(['Ship release'])
    expect(parsed.decisions).toEqual(['Friday'])
    expect(parsed.questions).toEqual(['Who reviews?'])
  })

  it('marks empty sections honestly', () => {
    const output = formatNotes(parseNotes('Just a note'), 'Sync')
    expect(output).toContain('_None recorded._')
    expect(output).toContain('# Sync')
  })

  it('escapes nothing and generates no content', () => {
    const output = formatNotes(parseNotes('My own words'), 'Title')
    expect(output).toContain('My own words')
    expect(output).not.toContain('TODO')
  })
})
