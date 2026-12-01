import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

import { getTool } from '@/data/registry'
import { getToolComponent, hasToolComponent } from '@/tools/ToolRenderer'

describe('Image Text Editor registry integration', () => {
  const tool = getTool('image-text-editor')

  it('is registered as a live image tool', () => {
    expect(tool).toBeDefined()
    expect(tool?.status).toBe('live')
    expect(tool?.categories).toContain('image')
    expect(tool?.route).toBe('/tools/image-text-editor')
  })

  it('has searchable keywords and a real implementation', () => {
    expect(tool?.keywords.length).toBeGreaterThan(3)
    expect(hasToolComponent('image-text-editor')).toBe(true)
    expect(getToolComponent('image-text-editor')).toBeDefined()
  })

  it('ships complete guidance and FAQs', () => {
    expect(tool?.instructions?.length).toBeGreaterThanOrEqual(3)
    expect(tool?.faqs?.length).toBeGreaterThanOrEqual(3)
    expect(tool?.faqs?.some((faq) => faq.question.includes('Marathi'))).toBe(true)
  })

  it('does not fabricate OCR or AI capability in its public copy', () => {
    const copy = `${tool?.description} ${tool?.faqs?.map((faq) => faq.answer).join(' ')}`.toLowerCase()
    expect(copy).toContain('does not use ocr')
    expect(copy).not.toContain('automatic text recognition')
  })

  it('never uploads or persists image content', () => {
    const source = readFileSync(
      resolve(process.cwd(), 'src/tools/image-text-editor/index.tsx'),
      'utf8',
    )
    expect(source).not.toContain('localStorage')
    expect(source).not.toContain('sessionStorage')
    expect(source).not.toContain('fetch(')
    expect(source).toContain('never uploaded')
  })
})
