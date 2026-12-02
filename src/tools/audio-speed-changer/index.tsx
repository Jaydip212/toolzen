import { useState } from 'react'

import { Button } from '@/components/ui/Button'
import { Icon } from '@/components/ui/Icon'
import { Input } from '@/components/ui/Form'
import { AudioResult, AudioUpload, ToolPanel, Waveform } from '@/tools/shared'
import { encodeWav, formatTime, speedAudio, wavName, type AudioData } from '@/lib/audio'

/** Change audio speed by resampling. Pitch changes with speed. */
export default function AudioSpeedChanger() {
  const [data, setData] = useState<AudioData | null>(null)
  const [speed, setSpeed] = useState(1)
  const [result, setResult] = useState<Blob | null>(null)

  function loaded(next: AudioData) {
    setData(next)
    setSpeed(1)
    setResult(null)
  }

  return (
    <div className="flex flex-col gap-5">
      <ToolPanel title="Choose audio">
        <AudioUpload data={data} onData={loaded} />
      </ToolPanel>

      {data && (
        <ToolPanel title="Playback speed">
          <Waveform data={data} />
          <div className="mt-4"><Input label={`Speed — ${speed.toFixed(2)}×`} type="range" min={0.25} max={4} step={0.05} value={speed} onChange={(event) => setSpeed(Number(event.target.value))} /></div>
          <p className="mt-1 text-xs text-muted">
            New duration: {formatTime(data.duration / speed)}. This is sample-rate resampling, so pitch changes too — it is not time-stretching.
          </p>
          <div className="mt-4"><Button onClick={() => setResult(encodeWav(speedAudio(data, speed)))} size="lg"><Icon name="refresh" size={16} />Change speed</Button></div>
        </ToolPanel>
      )}

      {result && data && (
        <ToolPanel title="Processed audio ready">
          <AudioResult blob={result} filename={wavName(data.name, 'speed')} onReset={() => setResult(null)} />
        </ToolPanel>
      )}
    </div>
  )
}
