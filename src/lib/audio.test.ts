import { describe, expect, it } from 'vitest'

import {
  detectSilence,
  fadeAudio,
  formatTime,
  gainAudio,
  mergeAudio,
  monoToStereo,
  speedAudio,
  stereoToMono,
  trimAudio,
  wavName,
  waveformPeaks,
  encodeWav,
  type AudioData,
} from './audio'

function data(samples: number[], sampleRate = 100): AudioData {
  return {
    name: 'test.wav',
    sampleRate,
    channels: [new Float32Array(samples)],
    duration: samples.length / sampleRate,
  }
}

describe('audio engine', () => {
  it('writes a real RIFF/WAVE header and interleaved PCM', async () => {
    const blob = encodeWav(data([0, 1, -1], 100))
    const bytes = new Uint8Array(await blob.arrayBuffer())
    const view = new DataView(bytes.buffer)
    expect(String.fromCharCode(...bytes.slice(0, 4))).toBe('RIFF')
    expect(String.fromCharCode(...bytes.slice(8, 12))).toBe('WAVE')
    expect(view.getUint16(22, true)).toBe(1)
    expect(view.getUint32(24, true)).toBe(100)
    expect(view.getUint16(34, true)).toBe(16)
    expect(view.getUint32(40, true)).toBe(6)
    expect(blob.type).toBe('audio/wav')
  })

  it('trims by time', () => {
    const trimmed = trimAudio(data([0, 0.1, 0.2, 0.3, 0.4], 10), 0.2, 0.4)
    expect(trimmed.channels[0]!.length).toBe(2)
    expect(trimmed.duration).toBeCloseTo(0.2)
  })

  it('applies gain and clamps', () => {
    const result = gainAudio(data([0.5, -0.5]), 4)
    expect(result.channels[0]![0]).toBe(1)
    expect(result.channels[0]![1]).toBe(-1)
  })

  it('resamples for speed', () => {
    const result = speedAudio(data(Array.from({ length: 100 }, (_, i) => i / 100)), 2)
    expect(result.channels[0]!.length).toBe(50)
    expect(result.duration).toBeCloseTo(0.5)
  })

  it('fades in and out', () => {
    const result = fadeAudio(data([1, 1, 1, 1, 1]), 0.02, 0.02) // 2 frames each at 100 Hz
    expect(result.channels[0]![0]).toBe(0)
    expect(result.channels[0]![2]).toBe(1)
    expect(result.channels[0]![4]).toBe(0.5)
  })

  it('mixes tracks with offsets', () => {
    const merged = mergeAudio([
      { data: data([1, 1]), start: 0 },
      { data: data([0.5, 0.5]), start: 0.01 },
    ])
    expect(merged.channels[0]!.length).toBe(3)
    expect(merged.channels[0]![1]).toBe(1) // summed 1.5, clamped to the valid range
    expect(merged.channels[0]![2]).toBeCloseTo(0.5)
  })

  it('converts channels', () => {
    const stereo = data([1, 1])
    stereo.channels = [new Float32Array([1, 0]), new Float32Array([0, 1])]
    const mono = stereoToMono(stereo)
    expect([...mono.channels[0]!]).toEqual([0.5, 0.5])
    const back = monoToStereo(mono)
    expect(back.channels).toHaveLength(2)
  })

  it('detects quiet runs', () => {
    const ranges = detectSilence(data([0, 0, 0.5, 0, 0, 0], 10), 0.1, 0.1)
    expect(ranges).toHaveLength(2)
  })

  it('builds waveform peaks', () => {
    expect(waveformPeaks(data([0, 1, 0, 0.5]), 2)).toEqual([1, 0.5])
  })

  it('formats names and times', () => {
    expect(wavName('song.mp3', 'trimmed')).toBe('song-trimmed.wav')
    expect(formatTime(65)).toBe('1:05')
  })
})
