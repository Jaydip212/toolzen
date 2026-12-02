import { useState } from 'react'

import { CopyButton } from '@/components/ui/CopyButton'
import { Input, Select } from '@/components/ui/Form'
import { ToolPanel } from '@/tools/shared'

import { flexboxCss, type FlexOptions } from '@/lib/css-generators'

const DIRECTIONS = ['row', 'row-reverse', 'column', 'column-reverse'].map((value) => ({ value, label: value }))
const ALIGN = ['start', 'center', 'end', 'stretch'].map((value) => ({ value, label: value }))

/** Interactive flexbox playground with generated CSS. */
export default function FlexboxPlayground() {
  const [options, setOptions] = useState<FlexOptions>({
    direction: 'row',
    justify: 'center',
    align: 'center',
    wrap: 'wrap',
    gap: 12,
  })
  const [items, setItems] = useState(5)
  const css = flexboxCss(options)
  const set = <K extends keyof FlexOptions>(key: K, value: FlexOptions[K]) =>
    setOptions((current) => ({ ...current, [key]: value }))

  return (
    <div className="flex flex-col gap-5">
      <ToolPanel title="Container properties">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <Select label="Direction" value={options.direction} onChange={(event) => set('direction', event.target.value)}>
            {DIRECTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
          </Select>
          <Select label="Justify content" value={options.justify} onChange={(event) => set('justify', event.target.value)}>
            {['start', 'center', 'end', 'space-between', 'space-around', 'space-evenly'].map((value) => <option key={value}>{value}</option>)}
          </Select>
          <Select label="Align items" value={options.align} onChange={(event) => set('align', event.target.value)}>
            {ALIGN.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
          </Select>
          <Select label="Wrap" value={options.wrap} onChange={(event) => set('wrap', event.target.value)}>
            {['nowrap', 'wrap', 'wrap-reverse'].map((value) => <option key={value}>{value}</option>)}
          </Select>
          <Input label="Gap (px)" type="number" min={0} max={60} value={options.gap} onChange={(event) => set('gap', Number(event.target.value))} />
          <Input label="Number of items" type="number" min={1} max={20} value={items} onChange={(event) => setItems(Math.min(20, Math.max(1, Number(event.target.value))))} />
        </div>
      </ToolPanel>

      <ToolPanel title="Live preview">
        <div className="min-h-64 rounded-xl border border-line bg-surface-2/30 p-4" style={{
          display: 'flex',
          flexDirection: options.direction as React.CSSProperties['flexDirection'],
          justifyContent: options.justify,
          alignItems: options.align as React.CSSProperties['alignItems'],
          flexWrap: options.wrap as React.CSSProperties['flexWrap'],
          gap: options.gap,
        }}>
          {Array.from({ length: items }, (_, index) => (
            <div key={index} className="flex h-14 min-w-14 items-center justify-center rounded-xl bg-brand-soft px-3 text-xs font-semibold text-brand">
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
