import { useRef, useState } from 'react'

import { DownloadButton, ToolPanel } from '@/tools/shared'
import { Button } from '@/components/ui/Button'
import { Icon } from '@/components/ui/Icon'
import { Select } from '@/components/ui/Form'
import { StatTile } from '@/components/tools/StatTile'
import { buildDocx, paragraphsFromText } from '@/lib/docx'
import { layoutFor, PAGE_SIZES, type PageSizeId } from '@/tools/text-to-pdf/logic'
import { formatBytes } from '@/lib/utils'

const FONTS = ['Inter', 'Georgia', 'Arial', 'Times New Roman', 'Courier New']

/** A free rich-text writer with real DOCX and PDF exports. */
export default function WordEditor() {
  const editorRef = useRef<HTMLDivElement>(null)
  const [font, setFont] = useState('Inter')
  const [size, setSize] = useState('a4')
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [docx, setDocx] = useState<Blob | null>(null)
  const [pdf, setPdf] = useState<{ blob: Blob; pages: number } | null>(null)
  const [wordCount, setWordCount] = useState(0)

  function command(name: string, value?: string) {
    editorRef.current?.focus()
    document.execCommand(name, false, value)
    updateCount()
  }

  function updateCount() {
    const text = editorRef.current?.innerText ?? ''
    setWordCount(text.trim() === '' ? 0 : text.trim().split(/\s+/).length)
    setDocx(null)
    setPdf(null)
  }

  function currentText(): string {
    return editorRef.current?.innerText ?? ''
  }

  async function buildDocxFile() {
    const text = currentText()
    if (text.trim() === '') {
      setError('Write something before exporting.')
      return
    }
    setError(null)
    try {
      const blob = await buildDocx(paragraphsFromText(text))
      setDocx(blob)
      setNotice(`DOCX built — ${formatBytes(blob.size)}.`)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'The DOCX could not be built.')
    }
  }

  async function buildPdfFile() {
    const text = currentText()
    if (text.trim() === '') {
      setError('Write something before exporting.')
      return
    }
    setError(null)
    try {
      const { PDFDocument, StandardFonts } = await import('pdf-lib')
      const page = PAGE_SIZES.find((entry) => entry.value === size) ?? PAGE_SIZES[0]
      const layout = layoutFor(text, size as PageSizeId)
      const document = await PDFDocument.create()
      const fontObject = await document.embedFont(StandardFonts.Helvetica)
      const fontSize = 11
      const lineHeight = fontSize * 1.35
      const margin = 56
      for (const lines of layout.pages) {
        const target = document.addPage([page.width, page.height])
        lines.forEach((line, index) => {
          if (line === '') return
          target.drawText(line, {
            x: margin,
            y: page.height - margin - fontSize - index * lineHeight,
            size: fontSize,
            font: fontObject,
          })
        })
      }
      document.setTitle('TOOLZEN document')
      document.setProducer('TOOLZEN')
      const saved = await document.save()
      setPdf({
        blob: new Blob([saved.buffer as ArrayBuffer], { type: 'application/pdf' }),
        pages: layout.pages.length,
      })
      setNotice(`PDF built — ${layout.pages.length} page${layout.pages.length === 1 ? '' : 's'}.`)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'The PDF could not be built.')
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <ToolPanel title="Write your document" description="Everything stays in this browser tab.">
        <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-line bg-surface-2/50 p-2">
          <Button variant="ghost" size="sm" onClick={() => command('bold')} title="Bold"><b>B</b></Button>
          <Button variant="ghost" size="sm" onClick={() => command('italic')} title="Italic"><i>I</i></Button>
          <Button variant="ghost" size="sm" onClick={() => command('underline')} title="Underline"><u>U</u></Button>
          <Button variant="ghost" size="sm" onClick={() => command('insertUnorderedList')} title="Bulleted list">• List</Button>
          <Button variant="ghost" size="sm" onClick={() => command('insertOrderedList')} title="Numbered list">1. List</Button>
          <Button variant="ghost" size="sm" onClick={() => command('justifyLeft')} title="Align left">Left</Button>
          <Button variant="ghost" size="sm" onClick={() => command('justifyCenter')} title="Centre">Centre</Button>
          <Button variant="ghost" size="sm" onClick={() => command('justifyRight')} title="Align right">Right</Button>
          <Select
            aria-label="Font family"
            value={font}
            onChange={(event) => {
              setFont(event.target.value)
              command('fontName', event.target.value)
            }}
            className="h-9 w-40 text-xs"
          >
            {FONTS.map((family) => (
              <option key={family} value={family}>{family}</option>
            ))}
          </Select>
        </div>

        <div
          ref={editorRef}
          contentEditable
          role="textbox"
          aria-multiline="true"
          aria-label="Document editor"
          onInput={updateCount}
          suppressContentEditableWarning
          className="tz-scroll mt-3 min-h-[420px] max-h-[60vh] overflow-auto rounded-xl border border-line bg-surface p-6 text-sm leading-relaxed text-fg outline-none focus-visible:border-brand"
        >
          <h1>Your document</h1>
          <p>Start writing here. Use the toolbar for basic formatting.</p>
        </div>

        <div className="mt-3 grid gap-3 sm:grid-cols-3">
          <StatTile label="Words" value={String(wordCount)} />
          <StatTile label="Export" value="DOCX + PDF" />
          <StatTile label="Processing" value="In your browser" />
        </div>
      </ToolPanel>

      <ToolPanel title="Export">
        <div className="flex flex-wrap items-end gap-3">
          <Select
            label="PDF page size"
            value={size}
            onChange={(event) => setSize(event.target.value)}
            className="w-56"
          >
            {PAGE_SIZES.map((entry) => (
              <option key={entry.value} value={entry.value}>{entry.label}</option>
            ))}
          </Select>
          <Button onClick={() => void buildDocxFile()} size="md">
            <Icon name="file-text" size={16} />
            Build DOCX
          </Button>
          <Button onClick={() => void buildPdfFile()} variant="outline" size="md">
            <Icon name="file" size={16} />
            Build PDF
          </Button>
        </div>
        <p className="mt-3 text-xs leading-relaxed text-muted">
          DOCX export contains the document text as editable paragraphs. PDF export uses one plain font and no CSS
          layout. Headings, lists and alignment appear while editing and in the browser print view, but are not
          preserved as rich styling in the downloaded DOCX.
        </p>
      </ToolPanel>

      {notice && <p role="status" className="text-sm text-fg">{notice}</p>}
      {error && (
        <p role="alert" className="rounded-xl border border-danger/30 bg-danger/8 px-4 py-3 text-sm text-danger">
          {error}
        </p>
      )}

      {(docx || pdf) && (
        <ToolPanel title="Downloads ready" className="border-success/30">
          <div className="flex flex-wrap items-center gap-3">
            {docx && <DownloadButton blob={docx} filename="document.docx" label="Download the DOCX" size="md" />}
            {pdf && <DownloadButton blob={pdf.blob} filename="document.pdf" label="Download the PDF" size="md" />}
          </div>
        </ToolPanel>
      )}
    </div>
  )
}
