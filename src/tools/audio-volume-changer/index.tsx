import { useState } from 'react'

import { Button } from '@/components/ui/Button'
import { Icon } from '@/components/ui/Icon'
import { Input } from '@/components/ui/Form'
import { AudioResult, AudioUpload, ToolPanel, Waveform } from '@/tools/shared'
import { encodeWav, gainAudio, wavName, type AudioData } from '@/lib/audio'

/** Change the amplitude of an audio file. */
export default function AudioVolumeChanger() {
  const [data, setData] = useState<AudioData | null>(null)
  const [gain, setGain] = useState(1)
  const [result, setResult] = useState<Blob | null>(null)

  function loaded(next: AudioData) {
    setData(next)
    setGain(1)
    setResult(null)
  }

  return (
    <div className="flex flex-col gap-5">
      <ToolPanel title="Choose audio">
        <AudioUpload data={data} onData={loaded} />
      </ToolPanel>

      {data && (
        <ToolPanel title="Volume">
          <Waveform data={data} />
          <div className="mt-4"><Input label={`Gain — ${gain.toFixed(2)}×`} type="range" min={0} max={4} step={0.05} value={gain} onChange={(event) => setGain(Number(event.target.value))} /></div>
          <p className="mt-1 text-xs text-muted">Values above 1 may clip; samples are clamped to the valid range.</p>
          <div className="mt-4"><Button onClick={() => setResult(encodeWav(gainAudio(data, gain)))} size="lg"><Icon name="sliders" size={16} />Apply volume</Button></div>
        </ToolPanel>
      )}

      {result && data && (
        <ToolPanel title="Processed audio ready">
          <AudioResult blob={result} filename={wavName(data.name, 'volume')} onReset={() => setResult(null)} />
        </ToolPanel>
      )}
    </div>
  )
}
