import { useState } from 'react'

import { Button } from '@/components/ui/Button'
import { Icon } from '@/components/ui/Icon'
import { Input } from '@/components/ui/Form'
import { AudioResult, AudioUpload, ToolPanel, Waveform } from '@/tools/shared'
import { encodeWav, fadeAudio, wavName, type AudioData } from '@/lib/audio'

/** Apply linear fade-in and fade-out ramps. */
export default function AudioFadeTool() {
  const [data, setData] = useState<AudioData | null>(null)
  const [fadeIn, setFadeIn] = useState(1)
  const [fadeOut, setFadeOut] = useState(1)
  const [result, setResult] = useState<Blob | null>(null)

  function loaded(next: AudioData) {
    setData(next)
    setFadeIn(Math.min(1, next.duration / 4))
    setFadeOut(Math.min(1, next.duration / 4))
    setResult(null)
  }

  return (
    <div className="flex flex-col gap-5">
      <ToolPanel title="Choose audio">
        <AudioUpload data={data} onData={loaded} />
      </ToolPanel>

      {data && (
        <ToolPanel title="Fade settings">
          <Waveform data={data} />
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <Input label={`Fade in — ${fadeIn.toFixed(2)} s`} type="range" min={0} max={Math.max(0.1, data.duration / 2)} step={0.05} value={fadeIn} onChange={(event) => setFadeIn(Number(event.target.value))} />
            <Input label={`Fade out — ${fadeOut.toFixed(2)} s`} type="range" min={0} max={Math.max(0.1, data.duration / 2)} step={0.05} value={fadeOut} onChange={(event) => setFadeOut(Number(event.target.value))} />
          </div>
          <div className="mt-4"><Button onClick={() => setResult(encodeWav(fadeAudio(data, fadeIn, fadeOut)))} size="lg"><Icon name="sliders" size={16} />Apply fade</Button></div>
        </ToolPanel>
      )}

      {result && data && (
        <ToolPanel title="Processed audio ready">
          <AudioResult blob={result} filename={wavName(data.name, 'faded')} onReset={() => setResult(null)} />
        </ToolPanel>
      )}
    </div>
  )
}
