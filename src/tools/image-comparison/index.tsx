import { useEffect, useRef, useState } from 'react'

import { Input } from '@/components/ui/Form'
import { SegmentedControl, ToolPanel } from '@/tools/shared'
import { FileDrop } from '@/tools/shared'

import { differenceData, differenceRatio, ratioLabel } from './logic'

const MODES = [
  { value: 'side', label: 'Side by side' },
  { value: 'overlay', label: 'Overlay' },
  { value: 'difference', label: 'Difference' },
] as const

interface Loaded { name: string; image: ImageBitmap; url: string }

/** Compare two images with an overlay slider or a real difference view. */
export default function ImageComparison() {
  const [first, setFirst] = useState<Loaded | null>(null)
  const [second, setSecond] = useState<Loaded | null>(null)
  const [mode, setMode] = useState<'side' | 'overlay' | 'difference'>('side')
  const [opacity, setOpacity] = useState(0.5)
  const [ratio, setRatio] = useState<number | null>(null)
  const [error, setError] = useState<string | null>(null)
  const differenceRef = useRef<HTMLCanvasElement>(null)

  async function load(files: File[], slot: 1 | 2) {
    const file = files[0]
    if (!file) return
    if (!/^image\/(png|jpeg|webp)$/.test(file.type)) {
      setError('Choose a PNG, JPG or WebP image.')
      return
    }
    setError(null)
    try {
      const image = await createImageBitmap(file)
      const loaded = { name: file.name, image, url: URL.createObjectURL(file) }
      if (slot === 1) setFirst(loaded)
      else setSecond(loaded)
      setRatio(null)
    } catch {
      setError(`“${file.name}” could not be decoded.`)
    }
  }

  useEffect(() => {
    if (!first || !second || mode !== 'difference') return
    const canvas = differenceRef.current
    if (!canvas) return
    const width = Math.min(first.image.width, second.image.width)
    const height = Math.min(first.image.height, second.image.height)
    canvas.width = width
    canvas.height = height
    const ctx = canvas.getContext('2d', { willReadFrequently: true })
    if (!ctx) return
    ctx.clearRect(0, 0, width, height)
    ctx.drawImage(first.image, 0, 0, width, height)
    const a = ctx.getImageData(0, 0, width, height).data
    ctx.clearRect(0, 0, width, height)
    ctx.drawImage(second.image, 0, 0, width, height)
    const b = ctx.getImageData(0, 0, width, height).data
    const diff = differenceData(a, b)
    setRatio(differenceRatio(diff))
    const imageData = ctx.createImageData(width, height)
    imageData.data.set(diff)
    ctx.putImageData(imageData, 0, 0)
  }, [first, second, mode])

  return (
    <div className="flex flex-col gap-5">
      <ToolPanel title="Choose two images" description="Both images stay in this tab. No upload.">
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <p className="mb-2 text-xs font-medium text-muted">Image A</p>
            <FileDrop accept="image/png,image/jpeg,image/webp" label={first?.name ?? 'Choose image A'} onFiles={(files) => void load(files, 1)} />
          </div>
          <div>
            <p className="mb-2 text-xs font-medium text-muted">Image B</p>
            <FileDrop accept="image/png,image/jpeg,image/webp" label={second?.name ?? 'Choose image B'} onFiles={(files) => void load(files, 2)} />
          </div>
        </div>
      </ToolPanel>

      {error && <p role="alert" className="rounded-xl border border-danger/30 bg-danger/8 px-4 py-3 text-sm text-danger">{error}</p>}

      {first && second && (
        <ToolPanel title="Comparison">
          <SegmentedControl label="Comparison mode" options={MODES} value={mode} onChange={(value) => setMode(value as typeof mode)} />
          {mode === 'side' && (
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <img src={first.url} alt="Image A" className="w-full rounded-xl border border-line" />
              <img src={second.url} alt="Image B" className="w-full rounded-xl border border-line" />
            </div>
          )}
          {mode === 'overlay' && (
            <div className="mt-4">
              <Input aria-label="Overlay opacity" label={`Image B opacity — ${Math.round(opacity * 100)}%`} type="range" min={0} max={1} step={0.01} value={opacity} onChange={(event) => setOpacity(Number(event.target.value))} />
              <div className="relative mt-3 w-fit max-w-full overflow-hidden rounded-xl border border-line">
                <img src={first.url} alt="Image A" className="max-w-full" />
                <img src={second.url} alt="Image B overlay" className="absolute inset-0 h-full w-full object-cover" style={{ opacity }} />
              </div>
            </div>
          )}
          {mode === 'difference' && (
            <div className="mt-4 flex flex-col gap-3">
              <canvas ref={differenceRef} className="max-w-full rounded-xl border border-line" aria-label="Pixel difference view" />
              {ratio !== null && <p className="text-sm text-fg">{ratioLabel(ratio)}</p>}
              <p className="text-xs text-muted">Both images are compared at their shared width and height. The difference is computed from actual pixels.</p>
            </div>
          )}
        </ToolPanel>
      )}
    </div>
  )
}
