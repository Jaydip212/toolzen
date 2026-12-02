import { useState } from 'react'

import { Button } from '@/components/ui/Button'
import { Icon } from '@/components/ui/Icon'
import { Input } from '@/components/ui/Form'
import { AudioUpload, ToolPanel, Waveform } from '@/tools/shared'
import { detectSilence, formatTime, type AudioData, type SilenceRange } from '@/lib/audio'

/** Find quiet runs from actual decoded samples. */
export default function AudioSilenceDetector() {
  const [data, setData] = useState<AudioData | null>(null)
  const [threshold, setThreshold] = useState(0.02)
  const [minimum, setMinimum] = useState(0.5)
  const [ranges, setRanges] = useState<SilenceRange[]>([])

  function loaded(next: AudioData) {
    setData(next)
    setRanges([])
  }

  return (
    <div className="flex flex-col gap-5">
      <ToolPanel title="Choose audio">
        <AudioUpload data={data} onData={loaded} />
      </ToolPanel>

      {data && (
        <ToolPanel title="Detection settings">
          <div className="grid gap-3 sm:grid-cols-2">
            <Input label={`Amplitude threshold — ${threshold.toFixed(3)}`} type="range" min={0.001} max={0.2} step={0.001} value={threshold} onChange={(event) => setThreshold(Number(event.target.value))} />
            <Input label={`Minimum silence — ${minimum.toFixed(2)} s`} type="range" min={0.1} max={5} step={0.1} value={minimum} onChange={(event) => setMinimum(Number(event.target.value))} />
          </div>
          <div className="mt-4"><Button onClick={() => setRanges(detectSilence(data, threshold, minimum))} size="lg"><Icon name="search" size={16} />Detect silence</Button></div>
        </ToolPanel>
      )}

      {data && ranges.length > 0 && (
        <ToolPanel title={`Detected ranges (${ranges.length})`}>
          <Waveform data={data} ranges={ranges} />
          <ul className="mt-4 flex flex-col gap-1.5">
            {ranges.map((range, index) => (
              <li key={index} className="flex items-center gap-3 rounded-lg border border-line bg-surface px-3 py-2 text-xs text-fg">
                <span className="font-medium">{formatTime(range.start)} — {formatTime(range.end)}</span>
                <span className="text-muted">{(range.end - range.start).toFixed(2)} s</span>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-xs text-muted">Ranges are measured from PCM samples. If this is speech, listen to confirm before editing — quiet speech can look like silence.</p>
        </ToolPanel>
      )}

      {data && ranges.length === 0 && (
        <p className="text-xs text-muted">Press “Detect silence” to scan the decoded samples.</p>
      )}
    </div>
  )
}
