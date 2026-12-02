import { useState } from 'react'

import { DownloadButton, FileDrop, ToolPanel } from '@/tools/shared'
import { Button } from '@/components/ui/Button'
import { Icon } from '@/components/ui/Icon'
import { Input } from '@/components/ui/Form'
import { StatTile } from '@/components/tools/StatTile'
import { formatBytes } from '@/lib/utils'

import { dpiName, readDpi, writeJpegDpi, writePngDpi } from '@/lib/image-dpi'

/** Write real DPI metadata into PNG or JPEG bytes. */
export default function ImageDpiConverter() {
  const [file, setFile] = useState<File | null>(null)
  const [dpi, setDpi] = useState(300)
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<{ blob: Blob; verified: number | null; name: string } | null>(null)

  async function handle(files: File[]) {
    const chosen = files[0] ?? null
    setFile(chosen)
    setError(null)
    setResult(null)
    if (!chosen) return
    if (!/\.(png|jpe?g)$/i.test(chosen.name)) {
      setError('Only PNG and JPEG files are supported. WebP has no equivalent standard DPI field here.')
    }
  }

  async function convert() {
    if (!file) return
    setError(null)
    setResult(null)
    try {
      const bytes = new Uint8Array(await file.arrayBuffer())
      const written = /\.png$/i.test(file.name) ? writePngDpi(bytes, dpi) : writeJpegDpi(bytes, dpi)
      const verified = readDpi(written)
      setResult({
        blob: new Blob([written.buffer as ArrayBuffer], { type: file.type || 'application/octet-stream' }),
        verified,
        name: dpiName(file.name, dpi),
      })
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'The DPI metadata could not be written.')
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <ToolPanel title="Choose a PNG or JPEG" description="Only the density metadata changes — image pixels are not resampled.">
        <FileDrop accept=".png,.jpg,.jpeg,image/png,image/jpeg" label="Drop a PNG or JPEG here, or choose one" maxFileSizeBytes={20 * 1024 * 1024} onFiles={(files) => void handle(files)} />
        {file && (
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <StatTile label="File" value={file.name} />
            <StatTile label="Size" value={formatBytes(file.size)} />
          </div>
        )}
      </ToolPanel>

      {file && !error && (
        <ToolPanel title="DPI metadata">
          <Input label="Dots per inch" type="number" min={1} max={65535} value={dpi} onChange={(event) => setDpi(Math.min(65535, Math.max(1, Number(event.target.value))))} className="max-w-56" />
          <div className="mt-4"><Button onClick={() => void convert()} size="lg"><Icon name="settings" size={16} />Write DPI</Button></div>
          <p className="mt-3 text-xs leading-relaxed text-muted">
            DPI metadata is a print-size hint. It does not change the number of pixels in the image. The tool reads the
            written value back from the output bytes before offering the download.
          </p>
        </ToolPanel>
      )}

      {error && <p role="alert" className="rounded-xl border border-danger/30 bg-danger/8 px-4 py-3 text-sm text-danger">{error}</p>}

      {result && (
        <ToolPanel title="DPI written" className="border-success/30">
          <div className="flex flex-wrap items-center gap-3">
            <DownloadButton blob={result.blob} filename={result.name} label="Download image" size="md" />
            <span className="text-sm text-muted">Verified in output: {result.verified === null ? 'unreadable' : `${result.verified} DPI`}</span>
          </div>
        </ToolPanel>
      )}
    </div>
  )
}
