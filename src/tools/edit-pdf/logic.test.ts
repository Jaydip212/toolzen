import { describe, expect, it } from 'vitest'

import {
  commitEdit,
  createOperation,
  editedName,
  editSummary,
  initialEditHistory,
  redoEdit,
  undoEdit,
} from './logic'

describe('Edit PDF history', () => {
  it('creates a fully configured operation', () => {
    const operation = createOperation('text', 2, 0.25, 0.5, { text: 'Hello', fontSize: 18 })
    expect(operation.page).toBe(2)
    expect(operation.text).toBe('Hello')
    expect(operation.fontSize).toBe(18)
    expect(operation.points).toEqual([])
  })

  it('commits, undoes and redoes operations', () => {
    const first = createOperation('text', 1, 0.1, 0.1)
    const second = createOperation('rect', 1, 0.2, 0.2)
    const state = commitEdit(commitEdit(initialEditHistory(), [first]), [first, second])
    expect(undoEdit(state).present).toEqual([first])
    expect(redoEdit(undoEdit(state)).present).toEqual([first, second])
  })

  it('does not invent history beyond the beginning', () => {
    const state = initialEditHistory()
    expect(undoEdit(state)).toBe(state)
    expect(redoEdit(state)).toBe(state)
  })

  it('caps history to avoid unbounded memory', () => {
    let state = initialEditHistory()
    for (let i = 0; i < 60; i += 1) state = commitEdit(state, [createOperation('text', 1, 0, 0)])
    expect(state.past.length).toBe(40)
  })

  it('summarises edits honestly', () => {
    const operations = [
      createOperation('text', 1, 0, 0),
      createOperation('text', 1, 0, 0),
      createOperation('highlight', 1, 0, 0),
    ]
    expect(editSummary(operations)).toBe('2 texts, 1 highlight')
    expect(editSummary([])).toBe('No edits yet.')
  })

  it('names the output', () => {
    expect(editedName('a.pdf')).toBe('a-edited.pdf')
  })
})
