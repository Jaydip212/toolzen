import { describe, expect, it } from 'vitest'

import { getTool, liveTools } from '@/data/registry'
import { getToolComponent, hasToolComponent } from '@/tools/ToolRenderer'
import { aspectRatio } from '@/tools/shared/VideoParts'

const IDS = [
  'audio-trimmer', 'audio-merger', 'audio-volume-changer', 'audio-speed-changer',
  'audio-fade-tool', 'audio-metadata-viewer', 'audio-silence-detector', 'audio-channel-converter',
  'video-metadata-viewer', 'video-resolution-checker', 'video-thumbnail-extractor',
  'image-transparency-viewer', 'image-dpi-converter',
]

describe('audio, video and image registry', () => {
  it('registers each tool once as live', () => {
    for (const id of IDS) {
      expect(getTool(id), id).toBeDefined()
      expect(getTool(id)?.status).toBe('live')
      expect(liveTools().filter((tool) => tool.id === id)).toHaveLength(1)
    }
  })

  it('wires every tool to a real implementation', () => {
    for (const id of IDS) {
      expect(hasToolComponent(id), id).toBe(true)
      expect(getToolComponent(id)).toBeDefined()
    }
  })

  it('requires complete guidance', () => {
    for (const id of IDS) {
      const tool = getTool(id)!
      expect(tool.instructions?.length ?? 0).toBeGreaterThanOrEqual(2)
      expect(tool.faqs?.length ?? 0).toBeGreaterThanOrEqual(3)
    }
  })

  it('does not duplicate existing image tools', () => {
    for (const id of ['image-resizer', 'image-metadata-viewer', 'image-format-converter']) {
      expect(liveTools().filter((tool) => tool.id === id)).toHaveLength(1)
    }
  })
})

describe('video aspect ratio', () => {
  it('reduces common resolutions', () => {
    expect(aspectRatio(1920, 1080)).toBe('16:9')
    expect(aspectRatio(1080, 1920)).toBe('9:16')
    expect(aspectRatio(1000, 1000)).toBe('1:1')
    expect(aspectRatio(800, 600)).toBe('4:3')
  })

  it('handles invalid dimensions', () => {
    expect(aspectRatio(0, 0)).toBe('unknown')
  })
})
