/** Operation model for the Edit PDF overlay workspace. */

export type EditKind = 'text' | 'rect' | 'highlight' | 'draw'

export interface Point {
  x: number
  y: number
}

export interface EditOperation {
  id: string
  kind: EditKind
  page: number
  /** Fractional position from the top-left of the page. */
  x: number
  y: number
  width: number
  height: number
  text: string
  color: string
  opacity: number
  fontSize: number
  points: Point[]
}

let counter = 0
function id(): string {
  counter += 1
  return `edit-${counter}`
}

export function createOperation(
  kind: EditKind,
  page: number,
  x: number,
  y: number,
  overrides: Partial<EditOperation> = {},
): EditOperation {
  return {
    id: id(),
    kind,
    page,
    x,
    y,
    width: 0.3,
    height: 0.08,
    text: kind === 'text' ? 'Your text' : '',
    color: kind === 'highlight' ? '#fde047' : '#111827',
    opacity: kind === 'highlight' ? 0.35 : 1,
    fontSize: 14,
    points: [],
    ...overrides,
  }
}

export interface EditHistory {
  past: EditOperation[][]
  present: EditOperation[]
  future: EditOperation[][]
}

export function initialEditHistory(): EditHistory {
  return { past: [], present: [], future: [] }
}

export function commitEdit(history: EditHistory, next: EditOperation[], limit = 40): EditHistory {
  return {
    past: [...history.past, history.present].slice(-limit),
    present: next,
    future: [],
  }
}

export function undoEdit(history: EditHistory): EditHistory {
  if (history.past.length === 0) return history
  return {
    past: history.past.slice(0, -1),
    present: history.past[history.past.length - 1]!,
    future: [history.present, ...history.future],
  }
}

export function redoEdit(history: EditHistory): EditHistory {
  if (history.future.length === 0) return history
  const [next, ...rest] = history.future
  return { past: [...history.past, history.present], present: next!, future: rest }
}

export function editSummary(operations: EditOperation[]): string {
  if (operations.length === 0) return 'No edits yet.'
  const counts = new Map<EditKind, number>()
  for (const operation of operations) counts.set(operation.kind, (counts.get(operation.kind) ?? 0) + 1)
  return [...counts.entries()]
    .map(([kind, count]) => `${count} ${kind}${count === 1 ? '' : 's'}`)
    .join(', ')
}

export function editedName(source: string): string {
  const dot = source.lastIndexOf('.')
  const stem = dot > 0 ? source.slice(0, dot) : source
  return `${stem}-edited.pdf`
}
