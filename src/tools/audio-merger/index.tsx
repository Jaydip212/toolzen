import { useState } from 'react'

import { Button } from '@/components/ui/Button'
import { Icon } from '@/components/ui/Icon'
import { Input } from '@/components/ui/Form'
import { AudioResult, FileDrop, ToolPanel } from '@/tools/shared'
import { decodeAudioFile, encodeWav, formatTime, mergeAudio, wavName, type AudioData } from '@/lib/audio'

interface Track { id: string; name: string; data: AudioData; start: number }

let counter = 0
const nextId = () => `track-${++counter}`

/** Mix multiple audio files at chosen start offsets. */
export default function AudioMerger() {
  const [tracks, setTracks] = useState<Track[]>([])
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<Blob | null>(null)

  async function handle(files: File[]) {
    setError(null)
    setBusy(true)
    const loaded: Track[] = []
    for (const file of files) {
      try {
        loaded.push({ id: nextId(), name: file.name, data: await decodeAudioFile(file), start: 0 })
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : `${file.name} could not be decoded.`)
      }
    }
    setTracks((current) => [...current, ...loaded])
    setResult(null)
    setBusy(false)
  }

  function move(index: number, direction: -1 | 1) {
    setTracks((current) => {
      const next = [...current]
      const target = index + direction
      if (target < 0 || target >= next.length) return current
      ;[next[index], next[target]] = [next[target]!, next[index]!]
      return next
    })
  }

  return (
    <div className="flex flex-col gap-5">
      <ToolPanel title="Add audio tracks" description="Every file is decoded locally. Output is a single 16-bit PCM WAV.">
        <FileDrop accept="audio/*,.wav,.mp3,.ogg,.m4a,.aac,.flac" multiple disabled={busy} label={busy ? 'Decoding…' : 'Drop audio files here, or choose several'} onFiles={(files) => void handle(files)} />
        {error && <p role="alert" className="mt-2 text-xs text-danger">{error}</p>}
      </ToolPanel>

      {tracks.length > 0 && (
        <ToolPanel title="Tracks" description="Reorder tracks and set where each one begins. Overlapping tracks are mixed together.">
          <ul className="flex flex-col gap-2">
            {tracks.map((track, index) => (
              <li key={track.id} className="flex flex-wrap items-center gap-3 rounded-xl border border-line bg-surface px-3 py-2">
                <span className="min-w-0 flex-1 truncate text-sm text-fg">{track.name}</span>
                <span className="text-xs text-muted">{formatTime(track.data.duration)}</span>
                <Input aria-label={`Start position for ${track.name}`} label="Start (s)" type="number" min={0} step={0.1} value={track.start} onChange={(event) => setTracks((current) => current.map((entry) => entry.id === track.id ? { ...entry, start: Math.max(0, Number(event.target.value)) } : entry))} className="w-28" />
                <button type="button" aria-label={`Move ${track.name} up`} onClick={() => move(index, -1)} className="rounded-lg p-1 text-muted hover:text-fg"><Icon name="chevron-down" size={14} className="rotate-180" /></button>
                <button type="button" aria-label={`Move ${track.name} down`} onClick={() => move(index, 1)} className="rounded-lg p-1 text-muted hover:text-fg"><Icon name="chevron-down" size={14} /></button>
                <button type="button" aria-label={`Remove ${track.name}`} onClick={() => setTracks((current) => current.filter((entry) => entry.id !== track.id))} className="rounded-lg p-1 text-muted hover:text-danger"><Icon name="trash" size={14} /></button>
              </li>
            ))}
          </ul>
          <div className="mt-4 flex flex-wrap gap-2">
            <Button disabled={tracks.length < 2} onClick={() => setResult(encodeWav(mergeAudio(tracks.map((track) => ({ data: track.data, start: track.start })))))} size="lg"><Icon name="plus" size={16} />Merge tracks</Button>
            <Button variant="ghost" onClick={() => { setTracks([]); setResult(null) }}>Clear all</Button>
          </div>
          {tracks.length < 2 && <p className="mt-2 text-xs text-muted">Add at least two tracks to merge.</p>}
        </ToolPanel>
      )}

      {result && (
        <ToolPanel title="Merged audio ready">
          <AudioResult blob={result} filename={wavName('merged', 'audio')} onReset={() => setResult(null)} />
        </ToolPanel>
      )}
    </div>
  )
}
