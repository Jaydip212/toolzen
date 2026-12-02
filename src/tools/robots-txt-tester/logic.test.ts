import { describe, expect, it } from 'vitest'

import { parseRobots, testPath } from './logic'

const robots = `User-agent: *\nDisallow: /private\nAllow: /public\n\nUser-agent: BadBot\nDisallow: /`

describe('robots.txt tester', () => {
  it('parses groups and sitemaps', () => {
    const parsed = parseRobots(`${robots}\nSitemap: https://example.com/sitemap.xml`)
    expect(parsed.groups).toHaveLength(2)
    expect(parsed.sitemaps).toHaveLength(1)
    expect(parsed.errors).toEqual([])
  })

  it('reports malformed lines without throwing', () => {
    const parsed = parseRobots('broken line\nUser-agent: *\nDisallow: /x')
    expect(parsed.errors.length).toBe(1)
  })

  it('respects disallow rules', () => {
    const parsed = parseRobots(robots)
    expect(testPath(parsed, '/private/page').allowed).toBe(false)
  })

  it('lets a longer allow rule win', () => {
    const parsed = parseRobots(robots)
    expect(testPath(parsed, '/public/report').allowed).toBe(true)
  })

  it('allows paths with no matching rule', () => {
    expect(testPath(parseRobots(robots), '/about').allowed).toBe(true)
  })

  it('selects the matching user agent with star fallback', () => {
    const parsed = parseRobots(robots)
    expect(testPath(parsed, '/public', 'BadBot').allowed).toBe(false)
    expect(testPath(parsed, '/public', 'OtherBot').allowed).toBe(true)
  })
})
