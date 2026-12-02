import { useEffect, useRef, useState } from 'react'

import { FileDrop } from './FileDrop'
import { DownloadButton } from './DownloadButton'
import { formatBytes } from '@/lib/utils'
import {
  decodeAudioFile,
  formatTime,
  waveformPeaks,
  type AudioData,
} from '@/lib/audio'

/** Decode an audio file locally and report the normalised buffer. */
export function AudioUpload({
  data,
  onData,
  multiple = false,
}: {
  data: AudioData | null
  onData: (data: AudioData) => void
  multiple?: boolean
}) {
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function handle(files: File[]) {
    const file = files[0]
    if (!file) return
    setBusy(true)
    setError(null)
    try {
      onData(await decodeAudioFile(file))
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'That audio file could not be decoded.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <FileDrop
        accept="audio/*,.wav,.mp3,.ogg,.m4a,.aac,.flac"
        multiple={multiple}
        disabled={busy}
        label={busy ? 'Decoding audio…' : data ? `Replace ${data.name}` : 'Drop an audio file here, or choose one'}
        hint="Decoded in this tab. Output is 16-bit PCM WAV."
        onFiles={(files) => void handle(files)}
      />
      {error && <p role="alert" className="text-xs text-danger">{error}</p>}
      {data && (
        <p className="text-xs text-muted">
          {data.name} · {formatTime(data.duration)} · {data.sampleRate} Hz · {data.channels.length} channel
          {data.channels.length === 1 ? '' : 's'}
        </p>
      )}
    </div>
  )
}

/** Draw an amplitude waveform from the real decoded samples. */
export function Waveform({
  data,
  ranges = [],
  className = '',
}: {
  data: AudioData
  ranges?: Array<{ start: number; end: number; color?: string }>
  className?: string
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const width = 800
    const height = 120
    canvas.width = width
    canvas.height = height
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    ctx.clearRect(0, 0, width, height)
    ctx.fillStyle = '#f1f5f9'
    ctx.fillRect(0, 0, width, height)
    const peaks = waveformPeaks(data, width)
    ctx.fillStyle = '#6366f1'
    peaks.forEach((peak, index) => {
      const bar = Math.max(1, peak * height * 0.9)
      ctx.fillRect(index, (height - bar) / 2, 1, bar)
    })
    for (const range of ranges) {
      const x = (range.start / data.duration) * width
      const w = ((range.end - range.start) / data.duration) * width
      ctx.fillStyle = range.color ?? 'rgba(239, 68, 68, 0.3)'
      ctx.fillRect(x, 0, w, height)
    }
  }, [data, ranges])

  return (
    <canvas
      ref={canvasRef}
      className={`w-full rounded-xl border border-line ${className}`}
      aria-label="Audio waveform"
      style={{ height: 120 }}
    />
  )
}

/** Preview, download and size information for a processed WAV. */
export function AudioResult({
  blob,
  filename,
  onReset,
}: {
  blob: Blob
  filename: string
  onReset?: () => void
}) {
  const [url, setUrl] = useState<string | null>(null)

  useEffect(() => {
    const created = URL.createObjectURL(blob)
    setUrl(created)
    return () => URL.revokeObjectURL(created)
  }, [blob])

  return (
    <div className="flex flex-col gap-3 rounded-xl border border-success/30 bg-success/8 p-4">
      {url && <audio controls src={url} className="w-full" aria-label="Processed audio preview" />}
      <div className="flex flex-wrap items-center gap-3">
        <DownloadButton blob={blob} filename={filename} label="Download WAV" size="md" />
        <span className="text-sm text-muted">{formatBytes(blob.size)} · 16-bit PCM WAV</span>
        {onReset && (
          <button type="button" onClick={onReset} className="text-xs font-medium text-brand hover:underline">
            Process another file
          </button>
        )}
      </div>
    </div>
  )
}
