import { useEffect, useRef, useState } from 'react'

import { Checkbox } from '@/components/ui/Form'
import { FileDrop, ToolPanel } from '@/tools/shared'
import { StatTile } from '@/components/tools/StatTile'
import { formatBytes } from '@/lib/utils'

interface Loaded { file: File; image: ImageBitmap; url: string }

/** Show transparent and semi-transparent pixels over a checkerboard. */
export default function ImageTransparencyViewer() {
  const [loaded, setLoaded] = useState<Loaded | null>(null)
  const [checkerboard, setCheckerboard] = useState(true)
  const [stats, setStats] = useState<{ transparent: number; partial: number; opaque: number } | null>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)

  async function handle(files: File[]) {
    const file = files[0]
    if (!file) return
    if (!/^image\/(png|webp|jpeg)$/.test(file.type)) {
      setLoaded(null)
      return
    }
    try {
      const image = await createImageBitmap(file)
      if (loaded) URL.revokeObjectURL(loaded.url)
      setLoaded({ file, image, url: URL.createObjectURL(file) })
      setStats(null)
    } catch {
      setStats(null)
    }
  }

  useEffect(() => {
    if (!loaded) return
    const canvas = canvasRef.current
    const ctx = canvas?.getContext('2d', { willReadFrequently: true })
    if (!canvas || !ctx) return
    canvas.width = loaded.image.width
    canvas.height = loaded.image.height
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    ctx.drawImage(loaded.image, 0, 0)
    const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data
    let transparent = 0
    let partial = 0
    let opaque = 0
    for (let index = 3; index < data.length; index += 4) {
      const alpha = data[index] ?? 0
      if (alpha === 0) transparent += 1
      else if (alpha === 255) opaque += 1
      else partial += 1
    }
    const total = data.length / 4
    setStats({
      transparent: (transparent / total) * 100,
      partial: (partial / total) * 100,
      opaque: (opaque / total) * 100,
    })
  }, [loaded])
  return (
    <div className="flex flex-col gap-5">
      <ToolPanel title="Choose an image" description="PNG and WebP can carry alpha. JPG has no alpha channel.">
        <FileDrop accept="image/png,image/webp,image/jpeg" label="Drop an image here, or choose one" maxFileSizeBytes={20 * 1024 * 1024} onFiles={(files) => void handle(files)} />
      </ToolPanel>

      {loaded && (
        <>
          <ToolPanel title="Alpha channel statistics">
            <div className="grid gap-3 sm:grid-cols-3">
              <StatTile label="Fully transparent" value={`${stats?.transparent.toFixed(1) ?? '—'}%`} />
              <StatTile label="Partially transparent" value={`${stats?.partial.toFixed(1) ?? '—'}%`} />
              <StatTile label="Fully opaque" value={`${stats?.opaque.toFixed(1) ?? '—'}%`} />
            </div>
            <div className="mt-3"><Checkbox label="Show checkerboard behind transparency" checked={checkerboard} onChange={(event) => setCheckerboard(event.target.checked)} /></div>
          </ToolPanel>

          <ToolPanel title="Preview">
            <div
              className="tz-scroll overflow-auto rounded-xl border border-line p-4"
              style={
                checkerboard
                  ? {
                      backgroundImage:
                        'linear-gradient(45deg,#d1d5db 25%,transparent 25%),linear-gradient(-45deg,#d1d5db 25%,transparent 25%),linear-gradient(45deg,transparent 75%,#d1d5db 75%),linear-gradient(-45deg,transparent 75%,#d1d5db 75%)',
                      backgroundSize: '20px 20px',
                      backgroundPosition: '0 0,0 10px,10px -10px,-10px 0',
                    }
                  : { background: '#ffffff' }
              }
            >
              <img src={loaded.url} alt="Image with transparency" className="max-w-none" />
            </div>
            <p className="mt-2 text-xs text-muted">{loaded.file.name} · {loaded.image.width} × {loaded.image.height} · {formatBytes(loaded.file.size)}</p>
          </ToolPanel>
        </>
      )}

      <canvas ref={canvasRef} className="hidden" aria-hidden="true" />

      {loaded && stats?.transparent === 0 && stats.partial === 0 && (
        <p className="text-xs text-muted">This image has a fully opaque alpha channel, so it contains no transparent areas.</p>
      )}
    </div>
  )
}
