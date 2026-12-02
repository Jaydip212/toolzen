/**
 * Real DPI metadata writing for PNG and JPEG.
 *
 * PNG uses the pHYs chunk (pixels per metre, unit 1). JPEG uses the JFIF APP0
 * density fields. Both are written directly into the file bytes, so the
 * downloaded file genuinely carries the chosen DPI. WebP has no equally
 * standard field here and is deliberately rejected.
 */

const CRC_TABLE = (() => {
  const table = new Uint32Array(256)
  for (let n = 0; n < 256; n += 1) {
    let c = n
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    table[n] = c >>> 0
  }
  return table
})()

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff
  for (const byte of bytes) crc = CRC_TABLE[(crc ^ byte) & 0xff]! ^ (crc >>> 8)
  return (crc ^ 0xffffffff) >>> 0
}

const PNG_SIGNATURE = [137, 80, 78, 71, 13, 10, 26, 10]
const textEncoder = new TextEncoder()

function isPng(bytes: Uint8Array): boolean {
  return PNG_SIGNATURE.every((value, index) => bytes[index] === value)
}

function isJpeg(bytes: Uint8Array): boolean {
  return bytes[0] === 0xff && bytes[1] === 0xd8
}

/** Insert or replace the PNG pHYs chunk. */
export function writePngDpi(bytes: Uint8Array, dpi: number): Uint8Array {
  if (!isPng(bytes)) throw new Error('That file is not a PNG image.')
  const ppm = Math.max(1, Math.round(dpi / 0.0254))
  const data = new Uint8Array(9)
  const view = new DataView(data.buffer)
  view.setUint32(0, ppm)
  view.setUint32(4, ppm)
  data[8] = 1

  const pieces: Uint8Array[] = [bytes.slice(0, 8)]
  let offset = 8
  let inserted = false
  while (offset + 12 <= bytes.length) {
    const length = new DataView(bytes.buffer, bytes.byteOffset + offset, 4).getUint32(0)
    const type = String.fromCharCode(...bytes.slice(offset + 4, offset + 8))
    const end = offset + 12 + length
    if (end > bytes.length) throw new Error('The PNG structure is damaged.')
    if (type === 'pHYs') {
      // Replace with the new chunk, then continue after the old one.
      pieces.push(chunk('pHYs', data))
      inserted = true
    } else {
      pieces.push(bytes.slice(offset, end))
      if (type === 'IHDR' && !inserted) {
        pieces.push(chunk('pHYs', data))
        inserted = true
      }
    }
    offset = end
    if (type === 'IEND') break
  }
  if (!inserted) throw new Error('The PNG has no IHDR chunk.')
  return concat(pieces)
}

function chunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + data.length)
  const view = new DataView(out.buffer)
  view.setUint32(0, data.length)
  out.set(textEncoder.encode(type), 4)
  out.set(data, 8)
  view.setUint32(8 + data.length, crc32(out.slice(4, 8 + data.length)))
  return out
}

/** Patch or insert the JFIF APP0 density fields. */
export function writeJpegDpi(bytes: Uint8Array, dpi: number): Uint8Array {
  if (!isJpeg(bytes)) throw new Error('That file is not a JPEG image.')
  const density = Math.max(1, Math.min(65535, Math.round(dpi)))
  let offset = 2
  while (offset + 4 <= bytes.length) {
    if (bytes[offset] !== 0xff) break
    const marker = bytes[offset + 1]!
    if (marker === 0xda || marker === 0xd9) break
    const length = new DataView(bytes.buffer, bytes.byteOffset + offset + 2, 2).getUint16(0)
    if (marker === 0xe0 && length >= 16) {
      const id = String.fromCharCode(...bytes.slice(offset + 4, offset + 9))
      if (id === 'JFIF\0') {
        const out = new Uint8Array(bytes)
        const view = new DataView(out.buffer)
        view.setUint8(offset + 11, 1) // dots per inch
        view.setUint16(offset + 12, density)
        view.setUint16(offset + 14, density)
        return out
      }
    }
    offset += 2 + length
  }
  // No JFIF APP0 segment — insert a minimal one after SOI.
  const app0 = new Uint8Array(18)
  const view = new DataView(app0.buffer)
  app0[0] = 0xff
  app0[1] = 0xe0
  view.setUint16(2, 16)
  app0.set(textEncoder.encode('JFIF\0'), 4)
  app0[9] = 1
  app0[10] = 1
  app0[11] = 1 // dots per inch
  view.setUint16(12, density)
  view.setUint16(14, density)
  return concat([bytes.slice(0, 2), app0, bytes.slice(2)])
}

function concat(pieces: Uint8Array[]): Uint8Array {
  const length = pieces.reduce((sum, piece) => sum + piece.length, 0)
  const out = new Uint8Array(length)
  let offset = 0
  for (const piece of pieces) {
    out.set(piece, offset)
    offset += piece.length
  }
  return out
}

/** Read back the DPI we wrote, so the UI can verify the result. */
export function readDpi(bytes: Uint8Array): number | null {
  if (isPng(bytes)) {
    let offset = 8
    while (offset + 12 <= bytes.length) {
      const length = new DataView(bytes.buffer, bytes.byteOffset + offset, 4).getUint32(0)
      const type = String.fromCharCode(...bytes.slice(offset + 4, offset + 8))
      if (type === 'pHYs') {
        const view = new DataView(bytes.buffer, bytes.byteOffset + offset + 8, 4)
        return Math.round(view.getUint32(0) * 0.0254)
      }
      offset += 12 + length
      if (type === 'IEND') break
    }
    return null
  }
  if (isJpeg(bytes)) {
    let offset = 2
    while (offset + 4 <= bytes.length) {
      if (bytes[offset] !== 0xff) break
      const marker = bytes[offset + 1]!
      if (marker === 0xda || marker === 0xd9) break
      const length = new DataView(bytes.buffer, bytes.byteOffset + offset + 2, 2).getUint16(0)
      if (marker === 0xe0 && length >= 16 && String.fromCharCode(...bytes.slice(offset + 4, offset + 9)) === 'JFIF\0') {
        const view = new DataView(bytes.buffer, bytes.byteOffset + offset + 12, 2)
        const unit = bytes[offset + 11]
        const density = view.getUint16(0)
        return unit === 1 ? density : unit === 2 ? Math.round(density * 2.54) : null
      }
      offset += 2 + length
    }
  }
  return null
}

export function dpiName(source: string, dpi: number): string {
  const dot = source.lastIndexOf('.')
  const stem = dot > 0 ? source.slice(0, dot) : source
  const extension = dot > 0 ? source.slice(dot) : '.png'
  return `${stem}-${dpi}dpi${extension}`
}
