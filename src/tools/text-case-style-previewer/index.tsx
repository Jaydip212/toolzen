import { useState } from 'react'

import { CopyButton } from '@/components/ui/CopyButton'
import { Textarea } from '@/components/ui/Form'
import { ToolPanel } from '@/tools/shared'

import { CASE_STYLES } from './logic'

/** Preview the same text in many deterministic casing styles. */
export default function TextCaseStylePreviewer() {
  const [text, setText] = useState('the quick brown fox jumps over the lazy dog')

  return (
    <div className="flex flex-col gap-5">
      <ToolPanel title="Your text">
        <Textarea aria-label="Text to preview" value={text} onChange={(event) => setText(event.target.value)} rows={4} />
        <p className="mt-2 text-xs text-muted">Nothing is uploaded. Every style is generated locally.</p>
      </ToolPanel>

      <ToolPanel title="Style preview">
        <div className="flex flex-col divide-y divide-line overflow-hidden rounded-xl border border-line">
          {CASE_STYLES.map((style) => (
            <div key={style.id} className="flex flex-wrap items-center gap-3 bg-surface px-4 py-3">
              <span className="w-32 shrink-0 text-xs font-medium text-muted">{style.label}</span>
              <span className="min-w-0 flex-1 break-words text-sm text-fg">{style.apply(text) || '—'}</span>
              <CopyButton value={style.apply(text)} disabled={text.trim() === ''} />
            </div>
          ))}
        </div>
      </ToolPanel>
    </div>
  )
}
