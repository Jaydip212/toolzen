import { useEffect, useRef, useState } from 'react'

import { Button } from '@/components/ui/Button'
import { Icon } from '@/components/ui/Icon'
import { Input } from '@/components/ui/Form'
import { SegmentedControl } from '@/tools/shared'
import { DownloadButton, ToolPanel, VideoUpload } from '@/tools/shared'
import type { LoadedVideo } from '@/tools/shared'

const FORMATS = [
  { value: 'png', label: 'PNG' },
  { value: 'jpeg', label: 'JPG' },
] as const

/** Capture a video frame at a chosen timestamp and export it as an image. */
export default function VideoThumbnailExtractor() {
  const [video, setVideo] = useState<LoadedVideo | null>(null)
  const [time, setTime] = useState(0)
  const [format, setFormat] = useState<'png' | 'jpeg'>('png')
  const [result, setResult] = useState<{ blob: Blob; url: string } | null>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    if (!video) return
    setTime(0)
    setResult(null)
  }, [video])

  function capture() {
    if (!video) return
    const canvas = canvasRef.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return
    canvas.width = video.width
    canvas.height = video.height
    const element = video.element
    const target = Math.min(Math.max(0, time), Math.max(0, video.duration - 0.01))
    const draw = () => {
      ctx.drawImage(element, 0, 0, canvas.width, canvas.height)
      canvas.toBlob(
        (blob) => {
          if (!blob) return
          if (result) URL.revokeObjectURL(result.url)
          setResult({ blob, url: URL.createObjectURL(blob) })
        },
        format === 'png' ? 'image/png' : 'image/jpeg',
        0.9,
      )
    }
    element.addEventListener('seeked', draw, { once: true })
    if (Math.abs(element.currentTime - target) < 0.001) draw()
    else element.currentTime = target
  }

  return (
    <div className="flex flex-col gap-5">
      <ToolPanel title="Choose a video">
        <VideoUpload video={video} onVideo={setVideo} />
      </ToolPanel>

      {video && (
        <ToolPanel title="Capture a frame">
          <div className="flex flex-wrap gap-6">
            <Input aria-label="Timestamp in seconds" label={`Timestamp — ${time.toFixed(2)} s`} type="range" min={0} max={Math.max(0.1, video.duration)} step={0.05} value={time} onChange={(event) => setTime(Number(event.target.value))} className="min-w-56 flex-1" />
            <SegmentedControl label="Image format" options={FORMATS} value={format} onChange={(value) => setFormat(value as typeof format)} />
          </div>
          <div className="mt-4"><Button onClick={capture} size="lg"><Icon name="image" size={16} />Capture frame</Button></div>
          <p className="mt-2 text-xs text-muted">The frame is drawn from the video element into a canvas at the video’s native resolution. No video data is uploaded.</p>
        </ToolPanel>
      )}

      <canvas ref={canvasRef} className="hidden" aria-hidden="true" />

      {result && (
        <ToolPanel title="Frame ready" className="border-success/30">
          <div className="flex flex-wrap items-center gap-4">
            <img src={result.url} alt="Captured video frame" className="h-32 rounded-xl border border-line object-contain" />
            <DownloadButton blob={result.blob} filename={`thumbnail.${format === 'png' ? 'png' : 'jpg'}`} label="Download image" size="md" />
          </div>
        </ToolPanel>
      )}
    </div>
  )
}
