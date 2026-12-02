import { useState } from 'react'

import { CopyButton } from '@/components/ui/CopyButton'
import { Textarea } from '@/components/ui/Form'
import { ToolPanel } from '@/tools/shared'

import { svgDataUri, unsafeSvg } from './logic'

/** Convert SVG markup into a data URI and preview it as an image. */
export default function SvgDataUri() {
  const [svg, setSvg] = useState('<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120"><circle cx="60" cy="60" r="50" fill="#4f46e5"/></svg>')
  const unsafe = unsafeSvg(svg)
  const result = unsafe ? '' : svgDataUri(svg)

  return (
    <div className="flex flex-col gap-5">
      <ToolPanel title="SVG markup" description="Script tags and event handlers are rejected before preview.">
        <Textarea aria-label="SVG markup" value={svg} onChange={(event) => setSvg(event.target.value)} rows={8} spellCheck={false} className="font-mono text-xs" />
        {unsafe && <p role="alert" className="mt-2 text-xs text-danger">This SVG contains scripts or event handlers and will not be previewed.</p>}
      </ToolPanel>

      {result && (
        <ToolPanel title="Preview">
          <div className="flex min-h-40 items-center justify-center rounded-xl border border-line bg-surface-2/30 p-4">
            <img src={result} alt="SVG preview" className="max-h-48 max-w-full" />
          </div>
        </ToolPanel>
      )}

      <ToolPanel title="Data URI" actions={<CopyButton value={result} disabled={!result} />}>
        <pre className="tz-scroll max-h-56 overflow-auto break-all rounded-xl border border-line bg-surface-2/40 p-4 text-xs text-fg">
          {result || '(nothing to encode)'}
        </pre>
      </ToolPanel>
    </div>
  )
}
