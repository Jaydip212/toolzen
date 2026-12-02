import { useState } from 'react'

import { CopyButton } from '@/components/ui/CopyButton'
import { Input } from '@/components/ui/Form'
import { ToolPanel } from '@/tools/shared'

import { DEFAULT_TRANSFORM, transformCss, type TransformValues } from '@/lib/css-generators'

/** Build a CSS transform and preview it live. */
export default function CssTransformGenerator() {
  const [values, setValues] = useState<TransformValues>(DEFAULT_TRANSFORM)
  const css = transformCss(values)

  const set = (key: keyof TransformValues, value: number) => setValues((current) => ({ ...current, [key]: value }))

  return (
    <div className="flex flex-col gap-5">
      <ToolPanel title="Transform values" description="All values are in pixels or degrees. The preview updates as you type.">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <Input label="Rotate (deg)" type="number" value={values.rotate} onChange={(event) => set('rotate', Number(event.target.value))} />
          <Input label="Scale X" type="number" step={0.05} value={values.scaleX} onChange={(event) => set('scaleX', Number(event.target.value))} />
          <Input label="Scale Y" type="number" step={0.05} value={values.scaleY} onChange={(event) => set('scaleY', Number(event.target.value))} />
          <Input label="Translate X (px)" type="number" value={values.translateX} onChange={(event) => set('translateX', Number(event.target.value))} />
          <Input label="Translate Y (px)" type="number" value={values.translateY} onChange={(event) => set('translateY', Number(event.target.value))} />
          <Input label="Skew X (deg)" type="number" value={values.skewX} onChange={(event) => set('skewX', Number(event.target.value))} />
          <Input label="Skew Y (deg)" type="number" value={values.skewY} onChange={(event) => set('skewY', Number(event.target.value))} />
        </div>
        <button type="button" onClick={() => setValues(DEFAULT_TRANSFORM)} className="mt-3 text-xs font-medium text-brand hover:underline">
          Reset values
        </button>
      </ToolPanel>

      <ToolPanel title="Live preview">
        <div className="flex min-h-64 items-center justify-center overflow-hidden rounded-xl border border-line bg-surface-2/30">
          <div
            className="flex h-24 w-40 items-center justify-center rounded-xl bg-brand text-sm font-semibold text-brand-fg shadow-card"
            style={{ transform: css.replace(/^transform:\s*/, '').replace(/;\s*$/, '') }}
          >
            Transform
          </div>
        </div>
      </ToolPanel>

      <ToolPanel title="Generated CSS" actions={<CopyButton value={css} />}>
        <pre className="tz-scroll overflow-auto rounded-xl border border-line bg-surface-2/40 p-4 text-xs text-fg">{css}</pre>
      </ToolPanel>
    </div>
  )
}
