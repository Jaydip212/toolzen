import { useMemo, useState } from 'react'

import { CopyButton } from '@/components/ui/CopyButton'
import { DownloadButton } from '@/tools/shared'
import { Input, Textarea } from '@/components/ui/Form'
import { ToolPanel } from '@/tools/shared'

import { formatNotes, parseNotes } from './logic'

/** Format rough notes into a consistent meeting template. */
export default function MeetingNotesFormatter() {
  const [title, setTitle] = useState('Team sync')
  const [notes, setNotes] = useState('Attendees: Ada, Vikram\nAgenda: Release plan\n- Ship the update\nDecision: Friday\n? Who reviews the docs?')
  const result = useMemo(() => formatNotes(parseNotes(notes), title), [notes, title])

  return (
    <div className="flex flex-col gap-5">
      <ToolPanel title="Your notes" description="Lines beginning with - become action items, ? becomes an open question.">
        <Input label="Meeting title" value={title} onChange={(event) => setTitle(event.target.value)} />
        <Textarea aria-label="Raw meeting notes" value={notes} onChange={(event) => setNotes(event.target.value)} rows={10} className="mt-3" />
      </ToolPanel>

      <ToolPanel title="Formatted notes" actions={<CopyButton value={result} />}>
        <pre className="tz-scroll max-h-80 overflow-auto rounded-xl border border-line bg-surface-2/40 p-4 text-xs leading-relaxed text-fg">{result}</pre>
        <div className="mt-3">
          <DownloadButton text={result} filename="meeting-notes.md" mimeType="text/markdown" label="Download Markdown" size="md" />
        </div>
        <p className="mt-2 text-xs text-muted">Only your own structure is applied — no content is generated or inferred.</p>
      </ToolPanel>
    </div>
  )
}
