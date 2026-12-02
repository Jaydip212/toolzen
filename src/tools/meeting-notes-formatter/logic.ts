/** Turn plain notes into a predictable meeting template. No AI, no generation. */

export interface MeetingSections {
  attendees: string[]
  agenda: string[]
  discussion: string[]
  decisions: string[]
  actions: string[]
  questions: string[]
}

const HEADERS: Record<string, keyof MeetingSections> = {
  attendees: 'attendees',
  present: 'attendees',
  agenda: 'agenda',
  discussion: 'discussion',
  notes: 'discussion',
  decisions: 'decisions',
  actions: 'actions',
  'action items': 'actions',
  questions: 'questions',
}

export function parseNotes(text: string): MeetingSections {
  const result: MeetingSections = {
    attendees: [], agenda: [], discussion: [], decisions: [], actions: [], questions: [],
  }
  let section: keyof MeetingSections = 'discussion'

  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim()
    if (line === '') continue
    const colon = line.indexOf(':')
    const prefix = colon > 0 ? line.slice(0, colon).trim().toLowerCase() : ''
    if (HEADERS[prefix]) {
      section = HEADERS[prefix]!
      const rest = line.slice(colon + 1).trim()
      if (rest) result[section].push(rest)
      continue
    }
    const value = line.replace(/^[-*?]\s*/, '').trim()
    if (line.startsWith('?')) result.questions.push(value)
    else if (/^(decision|decided):/i.test(line)) result.decisions.push(line.slice(colon + 1).trim())
    else if (line.startsWith('-') || line.startsWith('*')) result.actions.push(value)
    else result[section].push(line)
  }
  return result
}

const LABELS: Array<[keyof MeetingSections, string]> = [
  ['attendees', 'Attendees'],
  ['agenda', 'Agenda'],
  ['discussion', 'Discussion'],
  ['decisions', 'Decisions'],
  ['actions', 'Action items'],
  ['questions', 'Open questions'],
]

export function formatNotes(sections: MeetingSections, title: string): string {
  const lines = [`# ${title.trim() || 'Meeting notes'}`, '']
  for (const [key, label] of LABELS) {
    lines.push(`## ${label}`)
    const entries = sections[key]
    if (entries.length === 0) lines.push('_None recorded._')
    else entries.forEach((entry) => lines.push(`- ${entry}`))
    lines.push('')
  }
  return lines.join('\n').trimEnd() + '\n'
}
