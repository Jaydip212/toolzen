import { useState } from 'react'

import { CopyButton } from '@/components/ui/CopyButton'
import { Input, Select } from '@/components/ui/Form'
import { SegmentedControl, ToolPanel } from '@/tools/shared'

import { animationCss, type AnimationOptions } from '@/lib/css-generators'

const PRESETS = [
  { value: 'fade', label: 'Fade' },
  { value: 'slide', label: 'Slide' },
  { value: 'pulse', label: 'Pulse' },
  { value: 'spin', label: 'Spin' },
] as const

/** Configure a CSS animation, preview it and copy the generated CSS. */
export default function CssAnimationGenerator() {
  const [options, setOptions] = useState<AnimationOptions>({
    preset: 'fade',
    duration: 1.5,
    delay: 0,
    timing: 'ease',
    iteration: '1',
    direction: 'normal',
  })
  const css = animationCss(options)
  const set = <K extends keyof AnimationOptions>(key: K, value: AnimationOptions[K]) =>
    setOptions((current) => ({ ...current, [key]: value }))

  return (
    <div className="flex flex-col gap-5">
      <ToolPanel title="Animation settings">
        <SegmentedControl
          label="Preset"
          options={PRESETS}
          value={options.preset}
          onChange={(value) => set('preset', value as AnimationOptions['preset'])}
        />
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <Input label="Duration (s)" type="number" min={0.1} step={0.1} value={options.duration} onChange={(event) => set('duration', Number(event.target.value))} />
          <Input label="Delay (s)" type="number" min={0} step={0.1} value={options.delay} onChange={(event) => set('delay', Number(event.target.value))} />
          <Select label="Timing function" value={options.timing} onChange={(event) => set('timing', event.target.value)}>
            {['ease', 'linear', 'ease-in', 'ease-out', 'ease-in-out'].map((value) => (
              <option key={value} value={value}>{value}</option>
            ))}
          </Select>
          <Select label="Iterations" value={options.iteration} onChange={(event) => set('iteration', event.target.value)}>
            {['1', '2', '3', 'infinite'].map((value) => (
              <option key={value} value={value}>{value}</option>
            ))}
          </Select>
          <Select label="Direction" value={options.direction} onChange={(event) => set('direction', event.target.value)}>
            {['normal', 'reverse', 'alternate', 'alternate-reverse'].map((value) => (
              <option key={value} value={value}>{value}</option>
            ))}
          </Select>
        </div>
      </ToolPanel>

      <ToolPanel title="Live preview" description="The preview restarts when the settings change.">
        <div className="flex min-h-64 items-center justify-center rounded-xl border border-line bg-surface-2/30">
          <div
            key={`${options.preset}-${options.duration}-${options.delay}-${options.timing}`}
            className="h-20 w-20 rounded-2xl bg-brand shadow-card"
            style={{
              animation: `tz-${options.preset} ${options.duration}s ${options.timing} ${options.delay}s ${options.iteration} ${options.direction}`,
            }}
          />
        </div>
        <style>{animationCss(options)}</style>
      </ToolPanel>

      <ToolPanel title="Generated CSS" actions={<CopyButton value={css} />}>
        <pre className="tz-scroll overflow-auto rounded-xl border border-line bg-surface-2/40 p-4 text-xs text-fg">{css}</pre>
      </ToolPanel>
    </div>
  )
}
