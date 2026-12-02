import { useEffect, useRef, useState } from 'react'

import { Button } from '@/components/ui/Button'
import { Checkbox, Input, Select } from '@/components/ui/Form'
import { Icon } from '@/components/ui/Icon'
import { Spinner } from '@/components/ui/Spinner'
import { FileDrop, ToolPanel } from '@/tools/shared'
import { DownloadButton } from '@/tools/shared'
import { formatBytes } from '@/lib/utils'

import { CELL_PADDING, fitInto, LABEL_HEIGHT, sheetLayout, sheetName, type SheetItem } from './logic'

/** Build a labelled grid of thumbnails from several images. */
export default function ImageContactSheet() {
  const [items, setItems] = useState<SheetItem[]>([])
  const [columns, setColumns] = useState(3)
  const [thumbSize, setThumbSize] = useState(160)
  const [labels, setLabels] = useState(true)
  const [format, setFormat] = useState<'png' | 'jpeg'>('png')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<{ blob: Blob; preview: string } | null>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)

  async function handleFiles(files: File[]) {
    setError(null)
    setResult(null)
    const valid = files.filter((file) => /^image\/(png|jpeg|webp)$/.test(file.type) && file.size <= 20 * 1024 * 1024)
    if (valid.length !== files.length) {
      setError('Some files were skipped. Only PNG, JPG and WebP images under 20 MB are supported.')
    }
    const loaded: SheetItem[] = []
    for (const file of valid) {
      try {
        const bitmap = await createImageBitmap(file)
        loaded.push({ name: file.name, width: bitmap.width, height: bitmap.height, image: bitmap })
      } catch {
        setError(`“${file.name}” could not be decoded.`)
      }
    }
    setItems((current) => [...current, ...loaded])
  }

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas || items.length === 0) return
    const layout = sheetLayout(items.length, columns, thumbSize, labels)
    canvas.width = layout.width
    canvas.height = layout.height
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    items.forEach((item, index) => {
      const cell = layout.cells[index]!
      const size = fitInto(item.width, item.height, thumbSize)
      const x = cell.x + CELL_PADDING + (thumbSize - size.width) / 2
      const y = cell.y + CELL_PADDING + (thumbSize - size.height) / 2
      ctx.drawImage(item.image, x, y, size.width, size.height)
      if (labels) {
        ctx.fillStyle = '#111827'
        ctx.font = '12px sans-serif'
        ctx.textAlign = 'center'
        const text = item.name.length > 24 ? `${item.name.slice(0, 21)}...` : item.name
        ctx.fillText(text, cell.x + cell.width / 2, cell.y + CELL_PADDING + thumbSize + LABEL_HEIGHT - 6)
      }
      ctx.strokeStyle = '#e5e7eb'
      ctx.strokeRect(cell.x + 0.5, cell.y + 0.5, cell.width - 1, cell.height - 1)
    })
    setResult(null)
  }, [items, columns, thumbSize, labels])

  function render() {
    const canvas = canvasRef.current
    if (!canvas || items.length === 0) return
    setBusy(true)
    try {
      canvas.toBlob(
        (blob) => {
          if (blob) setResult({ blob, preview: URL.createObjectURL(blob) })
          else setError('The contact sheet could not be encoded.')
          setBusy(false)
        },
        format === 'png' ? 'image/png' : 'image/jpeg',
        0.9,
      )
    } catch {
      setError('The contact sheet could not be encoded.')
      setBusy(false)
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <ToolPanel title="Add images" description="PNG, JPG or WebP, up to 20 MB each. Processed locally.">
        <FileDrop accept="image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp" multiple label="Drop images here, or choose several" onFiles={(files) => void handleFiles(files)} />
        {items.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-2">
            {items.map((item, index) => (
              <span key={index} className="inline-flex items-center gap-1 rounded-full border border-line bg-surface px-2.5 py-1 text-xs text-muted">
                {item.name}
                <button type="button" aria-label={`Remove ${item.name}`} onClick={() => setItems((current) => current.filter((_, i) => i !== index))} className="text-muted hover:text-danger"><Icon name="x" size={12} /></button>
              </span>
            ))}
            <Button variant="ghost" size="sm" onClick={() => setItems([])}>Clear all</Button>
          </div>
        )}
      </ToolPanel>

      {items.length > 0 && (
        <ToolPanel title="Layout">
          <div className="grid gap-3 sm:grid-cols-3">
            <Input label="Columns" type="number" min={1} max={8} value={columns} onChange={(event) => setColumns(Math.min(8, Math.max(1, Number(event.target.value))))} />
            <Input label="Thumbnail size (px)" type="number" min={60} max={400} value={thumbSize} onChange={(event) => setThumbSize(Math.min(400, Math.max(60, Number(event.target.value))))} />
            <Select label="Output format" value={format} onChange={(event) => setFormat(event.target.value as 'png' | 'jpeg')}>
              <option value="png">PNG</option>
              <option value="jpeg">JPG</option>
            </Select>
          </div>
          <div className="mt-3"><Checkbox label="Show file names" checked={labels} onChange={(event) => setLabels(event.target.checked)} /></div>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <Button onClick={render} disabled={busy} size="lg">{busy ? <Spinner size={16} label="Rendering" /> : <Icon name="grid" size={16} />}{busy ? 'Rendering…' : 'Render sheet'}</Button>
          </div>
        </ToolPanel>
      )}

      {error && <p role="alert" className="rounded-xl border border-danger/30 bg-danger/8 px-4 py-3 text-sm text-danger">{error}</p>}

      {items.length > 0 && (
        <ToolPanel title="Preview">
          <div className="tz-scroll overflow-auto rounded-xl border border-line bg-surface-2/30 p-3">
            <canvas ref={canvasRef} className="max-w-none" aria-label="Contact sheet preview" />
          </div>
        </ToolPanel>
      )}

      {result && (
        <ToolPanel title="Contact sheet ready" className="border-success/30">
          <div className="flex flex-wrap items-center gap-4">
            {result.preview && <img src={result.preview} alt="Contact sheet preview" className="h-24 rounded-lg border border-line object-contain" />}
            <DownloadButton blob={result.blob} filename={sheetName(format)} label="Download image" size="md" />
            <span className="text-sm text-muted">{formatBytes(result.blob.size)}</span>
          </div>
        </ToolPanel>
      )}
    </div>
  )
}
