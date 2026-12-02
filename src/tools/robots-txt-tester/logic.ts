/** A small robots.txt parser and path matcher. No network requests are made. */

export interface RobotsRule {
  agent: string
  allow: string[]
  disallow: string[]
}

export interface RobotsParse {
  groups: RobotsRule[]
  sitemaps: string[]
  errors: string[]
}

export function parseRobots(text: string): RobotsParse {
  const groups: RobotsRule[] = []
  const sitemaps: string[] = []
  const errors: string[] = []
  let currentAgents: string[] = []
  let current: RobotsRule | null = null

  for (const raw of text.split(/\r?\n/)) {
    const line = raw.replace(/#.*$/, '').trim()
    if (line === '') continue
    const colon = line.indexOf(':')
    if (colon < 0) {
      errors.push(`Ignored malformed line: “${line}”`)
      continue
    }
    const field = line.slice(0, colon).trim().toLowerCase()
    const value = line.slice(colon + 1).trim()
    if (field === 'user-agent') {
      if (current) groups.push(current)
      if (!currentAgents.includes(value.toLowerCase())) currentAgents.push(value.toLowerCase())
      current = { agent: currentAgents.join(', '), allow: [], disallow: [] }
    } else if (field === 'allow' || field === 'disallow') {
      if (!current) {
        errors.push(`“${field}” appeared before any User-agent line.`)
        continue
      }
      current[field].push(value)
    } else if (field === 'sitemap') {
      sitemaps.push(value)
    }
  }
  if (current) groups.push(current)
  return { groups, sitemaps, errors }
}

/** Convert a robots.txt path pattern into a regular expression. */
function patternRegex(pattern: string): RegExp {
  const escaped = pattern
    .replace(/[.+?^${}()|[\]\\]/g, '\\$&')
    .replace(/\*/g, '.*')
    .replace(/\$$/, '')
  return new RegExp(`^${escaped}`)
}

export interface MatchResult {
  allowed: boolean
  matchedRule: string | null
  group: string | null
}

/** Test a path against the rules for one user agent. */
export function testPath(parse: RobotsParse, path: string, agent = '*'): MatchResult {
  const wanted = agent.trim().toLowerCase() || '*'
  const group =
    parse.groups.find((entry) => entry.agent.split(', ').includes(wanted)) ??
    parse.groups.find((entry) => entry.agent.split(', ').includes('*'))
  if (!group) return { allowed: true, matchedRule: null, group: null }

  let bestLength = -1
  let bestRule: string | null = null
  let allowed = true
  const consider = (pattern: string, result: boolean) => {
    if (!pattern) return
    const regex = patternRegex(pattern)
    if (!regex.test(path)) return
    if (pattern.length > bestLength || (pattern.length === bestLength && result)) {
      bestLength = pattern.length
      bestRule = result ? `Allow: ${pattern}` : `Disallow: ${pattern}`
      allowed = result
    }
  }
  group.disallow.forEach((rule) => consider(rule, false))
  group.allow.forEach((rule) => consider(rule, true))
  return { allowed, matchedRule: bestRule, group: group.agent }
}
