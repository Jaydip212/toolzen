import { useEffect, useState } from 'react'

import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Form'
import { Icon } from '@/components/ui/Icon'
import { ToolPanel } from '@/tools/shared'
import { DownloadButton } from '@/tools/shared'

const KEY = 'toolzen-habits-v1'

interface Habit { id: string; name: string; days: string[] }

function load(): Habit[] {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed.filter((h) => h && typeof h.name === 'string' && Array.isArray(h.days)) : []
  } catch {
    return []
  }
}

function today(): string {
  return new Date().toISOString().slice(0, 10)
}

/** Local-first daily habit tracker with a weekly overview. */
export default function HabitTracker() {
  const [habits, setHabits] = useState<Habit[]>(load)
  const [draft, setDraft] = useState('')

  useEffect(() => {
    try { localStorage.setItem(KEY, JSON.stringify(habits)) } catch { /* storage may be unavailable */ }
  }, [habits])

  function add() {
    if (draft.trim() === '') return
    setHabits((current) => [...current, { id: `h-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, name: draft.trim(), days: [] }])
    setDraft('')
  }

  function toggle(habit: Habit, day: string) {
    setHabits((current) => current.map((entry) =>
      entry.id === habit.id
        ? { ...entry, days: entry.days.includes(day) ? entry.days.filter((value) => value !== day) : [...entry.days, day] }
        : entry))
  }

  const week = Array.from({ length: 7 }, (_, index) => {
    const date = new Date()
    date.setDate(date.getDate() - (6 - index))
    return date.toISOString().slice(0, 10)
  })

  return (
    <div className="flex flex-col gap-5">
      <ToolPanel title="Daily habits" description="Stored only in this browser. No account and no server.">
        <div className="flex flex-wrap gap-2">
          <Input aria-label="New habit" value={draft} onChange={(event) => setDraft(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter') add() }} placeholder="Add a habit" className="min-w-[16rem] flex-1" />
          <Button onClick={add} disabled={draft.trim() === ''}><Icon name="plus" size={16} />Add</Button>
        </div>
      </ToolPanel>

      <ToolPanel title="This week">
        {habits.length === 0 ? (
          <p className="rounded-xl border border-dashed border-line px-4 py-8 text-center text-sm text-muted">No habits yet. Add one to start tracking.</p>
        ) : (
          <div className="tz-scroll overflow-auto rounded-xl border border-line">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-line text-muted">
                  <th className="px-3 py-2 text-left">Habit</th>
                  {week.map((day) => <th key={day} className="px-2 py-2">{day.slice(5)}</th>)}
                </tr>
              </thead>
              <tbody>
                {habits.map((habit) => (
                  <tr key={habit.id} className="border-b border-line last:border-0">
                    <td className="px-3 py-2 font-medium text-fg">{habit.name}</td>
                    {week.map((day) => (
                      <td key={day} className="px-2 py-2 text-center">
                        <input
                          type="checkbox"
                          aria-label={`${habit.name} on ${day}`}
                          checked={habit.days.includes(day)}
                          onChange={() => toggle(habit, day)}
                          className="h-4 w-4 accent-brand"
                        />
                      </td>
                    ))}
                    <td className="px-2 text-right">
                      <button type="button" aria-label={`Remove ${habit.name}`} onClick={() => setHabits((current) => current.filter((entry) => entry.id !== habit.id))} className="rounded-lg p-1 text-muted hover:text-danger"><Icon name="trash" size={13} /></button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </ToolPanel>

      <ToolPanel title="Export data">
        <DownloadButton text={JSON.stringify(habits, null, 2)} filename="habits.json" mimeType="application/json" label="Download JSON" size="md" />
        <p className="mt-2 text-xs text-muted">Today is {today()}. Export contains only habit names and checked dates.</p>
      </ToolPanel>
    </div>
  )
}
