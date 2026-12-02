import { useEffect, useRef, useState } from 'react'

import { FileDrop } from './FileDrop'
import { formatBytes } from '@/lib/utils'

export interface LoadedVideo {
  file: File
  element: HTMLVideoElement
  url: string
  width: number
  height: number
  duration: number
}

/** Load a local video and report real metadata from the browser decoder. */
export function VideoUpload({
  video,
  onVideo,
}: {
  video: LoadedVideo | null
  onVideo: (video: LoadedVideo) => void
}) {
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const videoRef = useRef<HTMLVideoElement>(null)
  const pendingRef = useRef<File | null>(null)
  const urlRef = useRef<string | null>(null)

  async function handle(files: File[]) {
    const file = files[0]
    if (!file) return
    if (file.size > 200 * 1024 * 1024) {
      setError('This video is over 200 MB. Choose a smaller file.')
      return
    }
    setError(null)
    setBusy(true)
    pendingRef.current = file
    const url = URL.createObjectURL(file)
    urlRef.current = url
    if (videoRef.current) {
      videoRef.current.src = url
      videoRef.current.load()
    }
  }

  useEffect(() => () => {
    if (urlRef.current) URL.revokeObjectURL(urlRef.current)
  }, [])

  return (
    <div className="flex flex-col gap-2">
      <FileDrop accept="video/*" disabled={busy} label={busy ? 'Reading video…' : video ? `Replace ${video.file.name}` : 'Drop a video here, or choose one'} hint="Metadata is read in this tab. The file is never uploaded." onFiles={(files) => void handle(files)} />
      <video
        ref={videoRef}
        className="hidden"
        preload="metadata"
        onLoadedMetadata={(event) => {
          const element = event.currentTarget
          const file = pendingRef.current
          setBusy(false)
          if (!file || !Number.isFinite(element.videoWidth) || element.videoWidth === 0) {
            setError('This browser could not read that video. Try an MP4, WebM or OGG file.')
            return
          }
          onVideo({
            file,
            element,
            url: urlRef.current!,
            width: element.videoWidth,
            height: element.videoHeight,
            duration: Number.isFinite(element.duration) ? element.duration : 0,
          })
        }}
        onError={() => {
          setBusy(false)
          setError('This browser could not decode that video format.')
        }}
      />
      {error && <p role="alert" className="text-xs text-danger">{error}</p>}
      {video && (
        <p className="text-xs text-muted">
          {video.file.name} · {formatBytes(video.file.size)} · {video.width} × {video.height}
        </p>
      )}
    </div>
  )
}

/** Aspect ratio as a reduced whole-number string where possible. */
export function aspectRatio(width: number, height: number): string {
  if (width <= 0 || height <= 0) return 'unknown'
  const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b))
  const divisor = gcd(width, height)
  const w = width / divisor
  const h = height / divisor
  return w <= 40 && h <= 40 ? `${w}:${h}` : `${(width / height).toFixed(2)}:1`
}
