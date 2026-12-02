/** Pure pixel-difference helpers for the image comparison tool. */

/** Mean absolute channel difference per pixel, scaled to 0–255. */
export function differenceData(a: Uint8ClampedArray, b: Uint8ClampedArray): Uint8ClampedArray {
  const length = Math.min(a.length, b.length)
  const out = new Uint8ClampedArray(length)
  for (let index = 0; index < length; index += 4) {
    const diff =
      (Math.abs(a[index]! - b[index]!) +
        Math.abs(a[index + 1]! - b[index + 1]!) +
        Math.abs(a[index + 2]! - b[index + 2]!)) /
      3
    out[index] = diff
    out[index + 1] = diff
    out[index + 2] = diff
    out[index + 3] = a[index + 3] ?? 255
  }
  return out
}

/** Fraction of pixels that differ above a threshold, 0–1. */
export function differenceRatio(data: Uint8ClampedArray, threshold = 8): number {
  let differing = 0
  let count = 0
  for (let index = 0; index < data.length; index += 4) {
    count += 1
    if (data[index]! > threshold) differing += 1
  }
  return count === 0 ? 0 : differing / count
}

export function ratioLabel(ratio: number): string {
  return `${(ratio * 100).toFixed(1)}% of pixels differ`
}
