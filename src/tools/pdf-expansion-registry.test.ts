import { describe, expect, it } from 'vitest'

import { getTool, liveTools } from '@/data/registry'
import { getToolComponent, hasToolComponent } from '@/tools/ToolRenderer'

const NEW_IDS = [
  'pdf-to-excel',
  'pdf-to-scanned',
  'pdf-to-ppt',
  'sign-pdf',
  'repair-pdf',
  'html-to-pdf',
  'edit-pdf',
  'word-editor',
]

describe('PDF and document expansion registry', () => {
  it('registers each tool once as live', () => {
    for (const id of NEW_IDS) {
      const tool = getTool(id)
      expect(tool, `${id} should be registered`).toBeDefined()
      expect(tool?.status).toBe('live')
      expect(liveTools().filter((entry) => entry.id === id)).toHaveLength(1)
    }
  })

  it('wires every tool to a real implementation', () => {
    for (const id of NEW_IDS) {
      expect(hasToolComponent(id), `${id} should have a component`).toBe(true)
      expect(getToolComponent(id)).toBeDefined()
    }
  })

  it('gives every tool guidance, FAQs and a unique route', () => {
    const routes = NEW_IDS.map((id) => getTool(id)?.route)
    expect(new Set(routes).size).toBe(NEW_IDS.length)
    for (const id of NEW_IDS) {
      const tool = getTool(id)!
      expect(tool.instructions?.length ?? 0).toBeGreaterThanOrEqual(3)
      expect(tool.faqs?.length ?? 0).toBeGreaterThanOrEqual(3)
      expect(tool.route).toBe(`/tools/${id}`)
    }
  })

  it('keeps duplicate tools out of the registry', () => {
    // These already existed and must not be registered again.
    for (const id of ['pdf-to-word', 'word-to-pdf', 'pdf-to-text', 'merge-pdf', 'split-pdf', 'compress-pdf']) {
      expect(liveTools().filter((tool) => tool.id === id)).toHaveLength(1)
    }
  })

  it('leaves unlock-pdf honestly planned — pdf-lib cannot decrypt with a password', () => {
    expect(getTool('unlock-pdf')?.status).toBe('planned')
    expect(hasToolComponent('unlock-pdf')).toBe(false)
  })
})
