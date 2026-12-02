import { useEffect, useState } from 'react'

import { Button } from '@/components/ui/Button'
import { Checkbox, Input, Select } from '@/components/ui/Form'
import { Icon } from '@/components/ui/Icon'
import { ToolPanel } from '@/tools/shared'
import { DownloadButton } from '@/tools/shared'

const KEY = 'toolzen-tasks-v1'

interface Task { id: string; title: string; due: string; priority: 'low' | 'medium' | 'high'; done: boolean }

function load(): Task[] {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed.filter((task) => task && typeof task.title === 'string') : []
  } catch {
    return []
  }
}

/** A small local task planner with due dates and priorities. */
export default function TaskPlanner() {
  const [tasks, setTasks] = useState<Task[]>(load)
  const [title, setTitle] = useState('')
  const [due, setDue] = useState('')
  const [priority, setPriority] = useState<'low' | 'medium' | 'high'>('medium')

  useEffect(() => {
    try { localStorage.setItem(KEY, JSON.stringify(tasks)) } catch { /* storage may be unavailable */ }
  }, [tasks])

  function add() {
    if (title.trim() === '') return
    setTasks((current) => [...current, { id: `t-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, title: title.trim(), due, priority, done: false }])
    setTitle('')
    setDue('')
  }

  return (
    <div className="flex flex-col gap-5">
      <ToolPanel title="Add a task" description="Tasks stay in this browser. Nothing is uploaded.">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Input aria-label="Task title" value={title} onChange={(event) => setTitle(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter') add() }} placeholder="What needs doing?" />
          <Input aria-label="Due date" type="date" value={due} onChange={(event) => setDue(event.target.value)} />
          <Select aria-label="Priority" value={priority} onChange={(event) => setPriority(event.target.value as Task['priority'])}>
            <option value="low">Low</option>
            <option value="medium">Medium</option>
            <option value="high">High</option>
          </Select>
          <Button onClick={add} disabled={title.trim() === ''}><Icon name="plus" size={16} />Add task</Button>
        </div>
      </ToolPanel>

      <ToolPanel title={`Tasks (${tasks.length})`}>
        {tasks.length === 0 ? (
          <p className="rounded-xl border border-dashed border-line px-4 py-8 text-center text-sm text-muted">No tasks yet. Add one above.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {[...tasks].sort((a, b) => Number(a.done) - Number(b.done) || a.due.localeCompare(b.due)).map((task) => (
              <li key={task.id} className="flex flex-wrap items-center gap-3 rounded-xl border border-line bg-surface px-3 py-2">
                <Checkbox label="Done" aria-label={`Complete ${task.title}`} checked={task.done} onChange={(event) => setTasks((current) => current.map((entry) => entry.id === task.id ? { ...entry, done: event.target.checked } : entry))} />
                <span className={`min-w-0 flex-1 text-sm ${task.done ? 'text-muted line-through' : 'text-fg'}`}>{task.title}</span>
                <span className="text-xs text-muted">{task.due || 'No due date'}</span>
                <span className="rounded-full bg-surface-2 px-2 py-0.5 text-[11px] font-medium text-muted">{task.priority}</span>
                <button type="button" aria-label={`Remove ${task.title}`} onClick={() => setTasks((current) => current.filter((entry) => entry.id !== task.id))} className="rounded-lg p-1 text-muted hover:text-danger"><Icon name="trash" size={14} /></button>
              </li>
            ))}
          </ul>
        )}
      </ToolPanel>

      <ToolPanel title="Export">
        <DownloadButton text={JSON.stringify(tasks, null, 2)} filename="tasks.json" mimeType="application/json" label="Download JSON" size="md" />
      </ToolPanel>
    </div>
  )
}
