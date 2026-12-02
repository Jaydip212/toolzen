import { useState } from 'react'

import { CopyButton } from '@/components/ui/CopyButton'
import { Input, Select } from '@/components/ui/Form'
import { ToolPanel } from '@/tools/shared'

import { gridCss, type GridOptions } from '@/lib/css-generators'

/** Interactive CSS grid playground with generated CSS. */
export default function CssGridPlayground() {
  const [options, setOptions] = useState<GridOptions>({ columns: 3, rows: 2, gap: 12, align: 'stretch' })
  const css = gridCss(options)
  const set = <K extends keyof GridOptions>(key: K, value: GridOptions[K]) =>
    setOptions((current) => ({ ...current, [key]: value }))

  return (
    <div className="flex flex-col gap-5">
      <ToolPanel title="Grid properties">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Input label="Columns" type="number" min={1} max={8} value={options.columns} onChange={(event) => set('columns', Number(event.target.value))} />
          <Input label="Rows" type="number" min={1} max={8} value={options.rows} onChange={(event) => set('rows', Number(event.target.value))} />
          <Input label="Gap (px)" type="number" min={0} max={60} value={options.gap} onChange={(event) => set('gap', Number(event.target.value))} />
          <Select label="Align items" value={options.align} onChange={(event) => set('align', event.target.value)}>
            {['stretch', 'start', 'center', 'end'].map((value) => <option key={value}>{value}</option>)}
          </Select>
        </div>
      </ToolPanel>

      <ToolPanel title="Live preview">
        <div className="min-h-64 rounded-xl border border-line bg-surface-2/30 p-4" style={{
          display: 'grid',
          gridTemplateColumns: `repeat(${options.columns}, minmax(0, 1fr))`,
          gridTemplateRows: `repeat(${options.rows}, minmax(60px, auto))`,
          gap: options.gap,
          alignItems: options.align,
        }}>
          {Array.from({ length: options.columns * options.rows }, (_, index) => (
            <div key={index} className="flex items-center justify-center rounded-xl bg-brand-soft text-xs font-semibold text-brand">
              {index + 1}
            </div>
          ))}
        </div>
      </ToolPanel>

      <ToolPanel title="Generated CSS" actions={<CopyButton value={css} />}>
        <pre className="tz-scroll overflow-auto rounded-xl border border-line bg-surface-2/40 p-4 text-xs text-fg">{css}</pre>
      </ToolPanel>
    </div>
  )
}
