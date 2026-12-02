import { useState } from 'react'

import { DownloadButton, FileDrop, ToolPanel } from '@/tools/shared'
import { Button } from '@/components/ui/Button'
import { Icon } from '@/components/ui/Icon'
import { Spinner } from '@/components/ui/Spinner'
import { StatTile } from '@/components/tools/StatTile'
import { readPdfHeader } from '@/lib/pdf'
import { openForRendering, renderPage } from '@/lib/pdf-render'
import { formatBytes } from '@/lib/utils'

/** Validate a PDF, attempt safe recovery, and re-serialise the result. */
export default function RepairPdf() {
  const [file, setFile] = useState<File | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [result, setResult] = useState<{ blob: Blob; name: string; pages: number; preview: string } | null>(null)

  async function handleFile(files: File[]) {
    const chosen = files[0] ?? null
    setFile(chosen)
    setError(null)
    setNotice(null)
    setResult(null)
    if (!chosen) return
    const bytes = new Uint8Array(await chosen.arrayBuffer())
    const header = readPdfHeader(bytes)
    if (header.ok && header.version) {
      setNotice(`Header looks valid (PDF ${header.version}). Repairs still depend on the document's object structure.`)
    } else {
      setNotice('The header is unusual. Recovery will try a standard PDF signature near the start of the file.')
    }
  }

  async function handleRepair() {
    if (!file) return
    setBusy(true)
    setError(null)
    setResult(null)
    try {
      const original = new Uint8Array(await file.arrayBuffer())
      const { PDFDocument } = await import('pdf-lib')
      const header = readPdfHeader(original)

      let repaired: Uint8Array | null = null
      let strategy = ''

      // First attempt: parse and re-save what is there.
      try {
        const document = await PDFDocument.load(original, { ignoreEncryption: true, throwOnInvalidObject: false })
        repaired = await document.save()
        strategy = `Re-serialised ${document.getPageCount()} page${document.getPageCount() === 1 ? '' : 's'} from the original structure.`
      } catch {
        // Second attempt: drop junk before the %PDF- marker, a common repair.
        if (!header.ok) throw new Error('No PDF marker was found, so there is nothing to rebuild.')
        const marker = new TextDecoder('latin1').decode(original.slice(0, 2048)).indexOf('%PDF-')
        if (marker <= 0) throw new Error('No PDF marker was found, so there is nothing to rebuild.')
        const trimmed = original.slice(marker)
        try {
          const document = await PDFDocument.load(trimmed, { ignoreEncryption: true, throwOnInvalidObject: false })
          repaired = await document.save()
          strategy = `Found a PDF marker ${marker} bytes into the file and rebuilt ${document.getPageCount()} page${document.getPageCount() === 1 ? '' : 's'}.`
        } catch {
          throw new Error('The document could not be parsed even after removing leading bytes. Severely damaged files cannot be recovered in the browser.')
        }
      }

      // Only report success when the recovered bytes actually render.
      const opened = await openForRendering(repaired)
      const pages = opened.numPages
      const preview = (await renderPage(opened, 1, 500, 'image/png')).dataUrl
      await opened.destroy?.()
      setNotice(strategy)
      setResult({
        blob: new Blob([repaired.buffer as ArrayBuffer], { type: 'application/pdf' }),
        name: `${file.name.replace(/\.pdf$/i, '')}-repaired.pdf`,
        pages,
        preview,
      })
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'The PDF could not be repaired.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <ToolPanel title="Choose the PDF" description="Validation, recovery and re-serialisation happen in this tab.">
        <FileDrop
          accept="application/pdf,.pdf"
          label="Drop a PDF here, or choose one"
          hint="Recovery is attempted, never guaranteed."
          maxFileSizeBytes={50 * 1024 * 1024}
          onFiles={(files) => void handleFile(files)}
        />
        {file && (
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <StatTile label="File" value={file.name} />
            <StatTile label="Size" value={formatBytes(file.size)} />
          </div>
        )}
      </ToolPanel>

      {notice && (
        <p role="status" className="rounded-xl border border-line bg-surface-2/60 px-4 py-3 text-sm text-fg">
          {notice}
        </p>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <Button onClick={() => void handleRepair()} disabled={busy || !file} size="lg">
          {busy ? <Spinner size={16} label="Repairing" /> : <Icon name="refresh" size={16} />}
          {busy ? 'Attempting repair…' : 'Attempt repair'}
        </Button>
      </div>

      {error && (
        <p role="alert" className="rounded-xl border border-danger/30 bg-danger/8 px-4 py-3 text-sm text-danger">
          {error}
        </p>
      )}

      {result && (
        <ToolPanel title="Recovered PDF" className="border-success/30">
          <div className="grid gap-4 sm:grid-cols-[240px_minmax(0,1fr)]">
            <img src={result.preview} alt="First page of the recovered PDF" className="w-full rounded-xl border border-line" />
            <div className="flex flex-col gap-3">
              <StatTile label="Pages" value={String(result.pages)} />
              <div className="flex flex-wrap items-center gap-3">
                <DownloadButton blob={result.blob} filename={result.name} label="Download the PDF" size="md" />
                <span className="text-sm text-muted">{formatBytes(result.blob.size)}</span>
              </div>
              <p className="text-xs leading-relaxed text-muted">
                This tool rebuilds the document structure. It cannot restore content that was lost before the file was
                damaged, and it does not recover passwords.
              </p>
            </div>
          </div>
        </ToolPanel>
      )}
    </div>
  )
}
