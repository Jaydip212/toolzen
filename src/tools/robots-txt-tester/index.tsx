import { useMemo, useState } from 'react'

import { Input, Textarea } from '@/components/ui/Form'
import { Badge } from '@/components/ui/Badge'
import { ToolPanel } from '@/tools/shared'

import { parseRobots, testPath } from './logic'

/** Test a path against pasted robots.txt rules. No URL is fetched. */
export default function RobotsTxtTester() {
  const [text, setText] = useState('User-agent: *\nDisallow: /private\nAllow: /public\nSitemap: https://example.com/sitemap.xml')
  const [path, setPath] = useState('/public/report')
  const [agent, setAgent] = useState('*')
  const parsed = useMemo(() => parseRobots(text), [text])
  const result = useMemo(() => testPath(parsed, path, agent), [parsed, path, agent])

  return (
    <div className="flex flex-col gap-5">
      <ToolPanel title="robots.txt content" description="Paste the file contents. Nothing is fetched from the internet.">
        <Textarea aria-label="robots.txt content" value={text} onChange={(event) => setText(event.target.value)} rows={10} spellCheck={false} className="font-mono text-xs" />
        {parsed.errors.length > 0 && (
          <ul className="mt-3 flex flex-col gap-1 text-xs text-warning">
            {parsed.errors.map((error, index) => <li key={index}>{error}</li>)}
          </ul>
        )}
      </ToolPanel>

      <ToolPanel title="Test a path">
        <div className="grid gap-3 sm:grid-cols-2">
          <Input label="Path" value={path} onChange={(event) => setPath(event.target.value)} placeholder="/public/report" />
          <Input label="User agent" value={agent} onChange={(event) => setAgent(event.target.value)} placeholder="*" />
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-3 rounded-xl border border-line bg-surface-2/40 p-4">
          <Badge variant={result.allowed ? 'success' : 'danger'}>
            {result.allowed ? 'Allowed' : 'Disallowed'}
          </Badge>
          <span className="text-sm text-fg">
            {result.matchedRule ? `Matched ${result.matchedRule}` : 'No matching rule — allowed by default.'}
          </span>
        </div>
        <p className="mt-3 text-xs leading-relaxed text-muted">
          Longest matching rule wins, and Allow wins ties. This is a parser, not a crawler: it explains the rules you
          paste and does not contact the site.
        </p>
        {parsed.sitemaps.length > 0 && (
          <p className="mt-2 text-xs text-muted">
            Declared sitemaps: {parsed.sitemaps.join(', ')}
          </p>
        )}
      </ToolPanel>
    </div>
  )
}
