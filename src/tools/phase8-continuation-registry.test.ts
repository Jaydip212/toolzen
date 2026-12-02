import { describe, expect, it } from 'vitest'

import { getTool, liveTools } from '@/data/registry'
import { getToolComponent, hasToolComponent } from '@/tools/ToolRenderer'

const IDS = [
  'css-transform-generator', 'css-animation-generator', 'flexbox-playground', 'css-grid-playground',
  'svg-data-uri', 'html-table-generator', 'robots-txt-tester', 'text-case-style-previewer',
  'meeting-notes-formatter', 'checklist-maker', 'habit-tracker', 'task-planner',
  'image-contact-sheet', 'image-comparison', 'pdf-page-size-converter', 'pdf-page-cropper',
]

describe('Phase 8 continuation registry', () => {
  it('registers every tool once as live', () => {
    for (const id of IDS) {
      expect(getTool(id), id).toBeDefined()
      expect(getTool(id)?.status).toBe('live')
      expect(liveTools().filter((tool) => tool.id === id)).toHaveLength(1)
    }
  })

  it('wires each tool to a real implementation', () => {
    for (const id of IDS) {
      expect(hasToolComponent(id), id).toBe(true)
      expect(getToolComponent(id)).toBeDefined()
    }
  })

  it('requires complete guidance and FAQs', () => {
    for (const id of IDS) {
      const tool = getTool(id)!
      expect(tool.instructions?.length ?? 0).toBeGreaterThanOrEqual(3)
      expect(tool.faqs?.length ?? 0).toBeGreaterThanOrEqual(3)
      expect(tool.route).toBe(`/tools/${id}`)
    }
  })

  it('does not duplicate existing tools', () => {
    for (const id of ['robots-txt-generator', 'qr-code-generator', 'barcode-generator', 'image-resizer', 'case-converter']) {
      expect(liveTools().filter((tool) => tool.id === id)).toHaveLength(1)
    }
  })
})
