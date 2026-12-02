import { useState } from 'react'

import { Button } from '@/components/ui/Button'
import { Icon } from '@/components/ui/Icon'
import { SegmentedControl, ToolPanel } from '@/tools/shared'
import { AudioResult, AudioUpload, Waveform } from '@/tools/shared'
import { encodeWav, monoToStereo, stereoToMono, wavName, type AudioData } from '@/lib/audio'

const MODES = [
  { value: 'mono', label: 'Stereo to mono' },
  { value: 'stereo', label: 'Mono to stereo' },
] as const

/** Convert between mono and stereo channels. */
export default function AudioChannelConverter() {
  const [data, setData] = useState<AudioData | null>(null)
  const [mode, setMode] = useState<'mono' | 'stereo'>('mono')
  const [result, setResult] = useState<Blob | null>(null)

  function loaded(next: AudioData) {
    setData(next)
    setMode(next.channels.length > 1 ? 'mono' : 'stereo')
    setResult(null)
  }

  const invalid = data ? (mode === 'mono' ? data.channels.length < 2 : data.channels.length !== 1) : false

  return (
    <div className="flex flex-col gap-5">
      <ToolPanel title="Choose audio">
        <AudioUpload data={data} onData={loaded} />
      </ToolPanel>

      {data && (
        <ToolPanel title="Channel conversion">
          <Waveform data={data} />
          <div className="mt-4"><SegmentedControl label="Conversion" options={MODES} value={mode} onChange={(value) => setMode(value as typeof mode)} /></div>
          {invalid && <p role="alert" className="mt-2 text-xs text-danger">This file does not have the source channels required for that conversion.</p>}
          <div className="mt-4">
            <Button
              disabled={invalid}
              onClick={() => setResult(encodeWav(mode === 'mono' ? stereoToMono(data) : monoToStereo(data)))}
              size="lg"
            >
              <Icon name="shuffle" size={16} />
              Convert channels
            </Button>
          </div>
        </ToolPanel>
      )}

      {result && data && (
        <ToolPanel title="Processed audio ready">
          <AudioResult blob={result} filename={wavName(data.name, mode)} onReset={() => setResult(null)} />
        </ToolPanel>
      )}
    </div>
  )
}
