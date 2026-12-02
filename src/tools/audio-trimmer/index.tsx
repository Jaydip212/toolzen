import { useState } from 'react'

import { Button } from '@/components/ui/Button'
import { Icon } from '@/components/ui/Icon'
import { Input } from '@/components/ui/Form'
import { AudioResult, AudioUpload, ToolPanel, Waveform } from '@/tools/shared'
import { encodeWav, formatTime, trimAudio, wavName, type AudioData } from '@/lib/audio'

/** Trim a decoded audio file by start and end time. */
export default function AudioTrimmer() {
  const [data, setData] = useState<AudioData | null>(null)
  const [start, setStart] = useState(0)
  const [end, setEnd] = useState(0)
  const [result, setResult] = useState<Blob | null>(null)

  function loaded(next: AudioData) {
    setData(next)
    setStart(0)
    setEnd(Number(next.duration.toFixed(2)))
    setResult(null)
  }

  function process() {
    if (!data) return
    setResult(encodeWav(trimAudio(data, start, end)))
  }

  return (
    <div className="flex flex-col gap-5">
      <ToolPanel title="Choose audio" description="Decoded locally with the Web Audio API.">
        <AudioUpload data={data} onData={loaded} />
      </ToolPanel>

      {data && (
        <ToolPanel title="Select a range">
          <Waveform data={data} ranges={[{ start, end, color: 'rgba(99,102,241,0.18)' }]} />
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <Input label={`Start — ${formatTime(start)}`} type="number" min={0} max={data.duration} step={0.01} value={start} onChange={(event) => setStart(Math.min(data.duration, Math.max(0, Number(event.target.value))))} />
            <Input label={`End — ${formatTime(end)}`} type="number" min={0} max={data.duration} step={0.01} value={end} onChange={(event) => setEnd(Math.min(data.duration, Math.max(0, Number(event.target.value))))} />
          </div>
          {end <= start && <p role="alert" className="mt-2 text-xs text-danger">End must be after start.</p>}
          <div className="mt-4"><Button onClick={process} disabled={end <= start} size="lg"><Icon name="scissors" size={16} />Trim audio</Button></div>
        </ToolPanel>
      )}

      {result && data && (
        <ToolPanel title="Trimmed audio ready">
          <AudioResult blob={result} filename={wavName(data.name, 'trimmed')} onReset={() => setResult(null)} />
        </ToolPanel>
      )}
    </div>
  )
}
