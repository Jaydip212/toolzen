import { describe, expect, it } from 'vitest'

import { dpiName, readDpi, writeJpegDpi, writePngDpi } from './image-dpi'

/** A minimal but structurally valid PNG with IHDR and IEND. */
function fakePng(): Uint8Array {
  const bytes = new Uint8Array(8 + 25 + 12)
  bytes.set([137, 80, 78, 71, 13, 10, 26, 10])
  const view = new DataView(bytes.buffer)
  view.setUint32(8, 13)
  bytes.set([73, 72, 68, 82], 12)
  view.setUint32(33, 0)
  bytes.set([73, 69, 78, 68], 37)
  return bytes
}

/** A minimal JPEG with SOI, APP0/JFIF and EOI. */
function fakeJpeg(): Uint8Array {
  const bytes = new Uint8Array(2 + 2 + 16 + 2)
  bytes.set([0xff, 0xd8], 0)
  bytes.set([0xff, 0xe0], 2)
  const view = new DataView(bytes.buffer)
  view.setUint16(4, 16)
  bytes.set([0x4a, 0x46, 0x49, 0x46, 0x00], 6) // JFIF\0
  bytes.set([0xff, 0xd9], 20)
  return bytes
}

describe('image DPI metadata', () => {
  it('writes and reads PNG pHYs', () => {
    const result = writePngDpi(fakePng(), 300)
    expect(readDpi(result)).toBe(300)
  })

  it('replaces an existing PNG pHYs chunk', () => {
    const once = writePngDpi(fakePng(), 150)
    expect(readDpi(writePngDpi(once, 600))).toBe(600)
  })

  it('writes and reads JPEG density', () => {
    const result = writeJpegDpi(fakeJpeg(), 200)
    expect(readDpi(result)).toBe(200)
  })

  it('inserts a JFIF segment when absent', () => {
    const plain = new Uint8Array([0xff, 0xd8, 0xff, 0xd9])
    expect(readDpi(writeJpegDpi(plain, 72))).toBe(72)
  })

  it('rejects unsupported files', () => {
    expect(() => writePngDpi(new Uint8Array([1, 2, 3]), 300)).toThrow('not a PNG')
    expect(() => writeJpegDpi(new Uint8Array([1, 2, 3]), 300)).toThrow('not a JPEG')
  })

  it('names the output', () => {
    expect(dpiName('photo.png', 300)).toBe('photo-300dpi.png')
  })
})
