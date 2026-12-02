import { useState } from 'react'

import { Button } from '@/components/ui/Button'
import { Checkbox, Input } from '@/components/ui/Form'
import { Icon } from '@/components/ui/Icon'
import { DownloadButton } from '@/tools/shared'
import { ToolPanel } from '@/tools/shared'

interface Item { id: string; text: string; done: boolean }

let counter = 0
const nextId = () => `item-${++counter}`

/** Build, reorder and print a simple checklist. */
export default function ChecklistMaker() {
  const [title, setTitle] = useState('My checklist')
  const [items, setItems] = useState<Item[]>([
    { id: nextId(), text: 'First task', done: false },
    { id: nextId(), text: 'Second task', done: false },
  ])
  const [draft, setDraft] = useState('')

  function add() {
    if (draft.trim() === '') return
    setItems((current) => [...current, { id: nextId(), text: draft.trim(), done: false }])
    setDraft('')
  }

  function move(index: number, direction: -1 | 1) {
    setItems((current) => {
      const next = [...current]
      const target = index + direction
      if (target < 0 || target >= next.length) return current
      ;[next[index], next[target]] = [next[target]!, next[index]!]
      return next
    })
  }

  const markdown = `# ${title}\n\n${items.map((item) => `- [${item.done ? 'x' : ' '}] ${item.text}`).join('\n')}\n`

  return (
    <div className="flex flex-col gap-5 print:hidden">
      <ToolPanel title="Checklist">
        <Input label="Title" value={title} onChange={(event) => setTitle(event.target.value)} />
        <div className="mt-3 flex flex-wrap gap-2">
          <Input aria-label="New item" value={draft} onChange={(event) => setDraft(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter') add() }} placeholder="Add an item and press Enter" className="min-w-[16rem] flex-1" />
          <Button onClick={add} disabled={draft.trim() === ''}><Icon name="plus" size={16} />Add</Button>
        </div>
      </ToolPanel>

      <ToolPanel title="Items">
        {items.length === 0 ? (
          <p className="rounded-xl border border-dashed border-line px-4 py-8 text-center text-sm text-muted">No items yet. Add one above.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {items.map((item, index) => (
              <li key={item.id} className="flex items-center gap-2 rounded-xl border border-line bg-surface px-3 py-2">
                <Checkbox label="Done" aria-label={`Complete ${item.text}`} checked={item.done} onChange={(event) => setItems((current) => current.map((entry) => entry.id === item.id ? { ...entry, done: event.target.checked } : entry))} />
                <input
                  aria-label={`Item ${index + 1}`}
                  value={item.text}
                  onChange={(event) => setItems((current) => current.map((entry) => entry.id === item.id ? { ...entry, text: event.target.value } : entry))}
                  className={`min-w-0 flex-1 bg-transparent text-sm outline-none ${item.done ? 'text-muted line-through' : 'text-fg'}`}
                />
                <button type="button" aria-label={`Move ${item.text} up`} onClick={() => move(index, -1)} className="rounded-lg p-1 text-muted hover:text-fg"><Icon name="chevron-down" size={14} className="rotate-180" /></button>
                <button type="button" aria-label={`Move ${item.text} down`} onClick={() => move(index, 1)} className="rounded-lg p-1 text-muted hover:text-fg"><Icon name="chevron-down" size={14} /></button>
                <button type="button" aria-label={`Remove ${item.text}`} onClick={() => setItems((current) => current.filter((entry) => entry.id !== item.id))} className="rounded-lg p-1 text-muted hover:text-danger"><Icon name="trash" size={14} /></button>
              </li>
            ))}
          </ul>
        )}
      </ToolPanel>

      <ToolPanel title="Export">
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => window.print()}><Icon name="file" size={16} />Print</Button>
          <DownloadButton text={markdown} filename="checklist.md" mimeType="text/markdown" label="Download Markdown" size="md" />
        </div>
      </ToolPanel>
    </div>
  )
}
