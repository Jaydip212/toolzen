/**
 * Browser-side audio processing built on AudioContext and a small PCM WAV
 * writer. No upload, no external encoder, no dependency.
 *
 * AudioBuffer is normalised into plain Float32Array channels so every
 * operation can be tested without a browser. WAV export is real 16-bit PCM
 * and every tool downloads an actual encoded file.
 */

export interface AudioData {
  name: string
  sampleRate: number
  /** One Float32Array per channel, each sample in -1..1. */
  channels: Float32Array[]
  duration: number
}

/** Decode a user-selected audio file with the browser's own decoder. */
export async function decodeAudioFile(file: File): Promise<AudioData> {
  const Context = window.AudioContext ?? (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!Context) throw new Error('This browser does not support Web Audio decoding.')
  const context = new Context()
  try {
    const buffer = await context.decodeAudioData(await file.arrayBuffer())
    const channels = Array.from({ length: buffer.numberOfChannels }, (_, index) =>
      new Float32Array(buffer.getChannelData(index)),
    )
    return {
      name: file.name,
      sampleRate: buffer.sampleRate,
      channels,
      duration: buffer.duration,
    }
  } catch {
    throw new Error(`“${file.name}” could not be decoded. Try a WAV, MP3, OGG, M4A or WebP audio file.`)
  } finally {
    void context.close()
  }
}

function clampSample(value: number): number {
  return Math.max(-1, Math.min(1, value))
}

/** Interleave channels and write a valid RIFF/WAVE PCM file. */
export function encodeWav(data: AudioData): Blob {
  const channels = data.channels.length
  const frames = channels > 0 ? data.channels[0]!.length : 0
  const bytesPerSample = 2
  const blockAlign = channels * bytesPerSample
  const dataSize = frames * blockAlign
  const buffer = new ArrayBuffer(44 + dataSize)
  const view = new DataView(buffer)
  const ascii = (offset: number, text: string) => {
    for (let index = 0; index < text.length; index += 1) view.setUint8(offset + index, text.charCodeAt(index))
  }

  ascii(0, 'RIFF')
  view.setUint32(4, 36 + dataSize, true)
  ascii(8, 'WAVE')
  ascii(12, 'fmt ')
  view.setUint32(16, 16, true)
  view.setUint16(20, 1, true) // PCM
  view.setUint16(22, channels, true)
  view.setUint32(24, data.sampleRate, true)
  view.setUint32(28, data.sampleRate * blockAlign, true)
  view.setUint16(32, blockAlign, true)
  view.setUint16(34, 16, true)
  ascii(36, 'data')
  view.setUint32(40, dataSize, true)

  let offset = 44
  for (let frame = 0; frame < frames; frame += 1) {
    for (let channel = 0; channel < channels; channel += 1) {
      const sample = clampSample(data.channels[channel]![frame] ?? 0)
      view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true)
      offset += bytesPerSample
    }
  }
  return new Blob([buffer], { type: 'audio/wav' })
}

/** Keep only the requested time window, in seconds. */
export function trimAudio(data: AudioData, start: number, end: number): AudioData {
  const from = Math.max(0, Math.min(data.duration, start))
  const to = Math.max(from, Math.min(data.duration, end))
  const first = Math.round(from * data.sampleRate)
  const last = Math.round(to * data.sampleRate)
  return {
    ...data,
    channels: data.channels.map((channel) => channel.slice(first, last)),
    duration: (last - first) / data.sampleRate,
  }
}

/** Multiply every sample by a gain, clamping to the valid range. */
export function gainAudio(data: AudioData, gain: number): AudioData {
  return {
    ...data,
    channels: data.channels.map((channel) => channel.map((sample) => clampSample(sample * gain))),
  }
}

/** Resample by dropping or duplicating samples. Pitch changes with speed. */
export function speedAudio(data: AudioData, factor: number): AudioData {
  const rate = Math.max(0.25, Math.min(4, factor))
  return {
    ...data,
    channels: data.channels.map((channel) => {
      const length = Math.max(1, Math.floor(channel.length / rate))
      const output = new Float32Array(length)
      for (let index = 0; index < length; index += 1) {
        output[index] = channel[Math.min(channel.length - 1, Math.floor(index * rate))] ?? 0
      }
      return output
    }),
    duration: data.duration / rate,
  }
}

/** Apply linear fade-in and fade-out ramps in seconds. */
export function fadeAudio(data: AudioData, fadeIn: number, fadeOut: number): AudioData {
  const frames = data.channels[0]?.length ?? 0
  const inFrames = Math.max(0, Math.min(frames, Math.round(fadeIn * data.sampleRate)))
  const outFrames = Math.max(0, Math.min(frames - inFrames, Math.round(fadeOut * data.sampleRate)))
  return {
    ...data,
    channels: data.channels.map((channel) =>
      channel.map((sample, index) => {
        let multiplier = 1
        if (inFrames > 0 && index < inFrames) multiplier = index / inFrames
        if (outFrames > 0 && index >= frames - outFrames) multiplier = Math.min(multiplier, (frames - index) / outFrames)
        return sample * multiplier
      }),
    ),
  }
}

export interface TrackInput { data: AudioData; start: number }

/** Mix several tracks at chosen start offsets into one WAV-ready buffer. */
export function mergeAudio(tracks: TrackInput[]): AudioData {
  if (tracks.length === 0) throw new Error('Add at least two tracks to merge.')
  const sampleRate = tracks[0]!.data.sampleRate
  const channels = Math.max(...tracks.map((track) => track.data.channels.length))
  const totalFrames = Math.max(
    1,
    ...tracks.map((track) => Math.round(track.start * sampleRate) + (track.data.channels[0]?.length ?? 0)),
  )
  const output = Array.from({ length: channels }, () => new Float32Array(totalFrames))
  for (const track of tracks) {
    const offset = Math.max(0, Math.round(track.start * sampleRate))
    track.data.channels.forEach((channel, index) => {
      for (let frame = 0; frame < channel.length && frame + offset < totalFrames; frame += 1) {
        output[index]![frame + offset] = clampSample((output[index]![frame + offset] ?? 0) + (channel[frame] ?? 0))
      }
    })
  }
  return { name: 'merged.wav', sampleRate, channels: output, duration: totalFrames / sampleRate }
}

/** Average stereo down to one channel. */
export function stereoToMono(data: AudioData): AudioData {
  const frames = data.channels[0]?.length ?? 0
  const mono = new Float32Array(frames)
  for (let frame = 0; frame < frames; frame += 1) {
    let sum = 0
    for (const channel of data.channels) sum += channel[frame] ?? 0
    mono[frame] = sum / data.channels.length
  }
  return { ...data, channels: [mono] }
}

/** Duplicate a mono channel into two identical channels. */
export function monoToStereo(data: AudioData): AudioData {
  const mono = data.channels[0] ?? new Float32Array(0)
  return { ...data, channels: [new Float32Array(mono), new Float32Array(mono)] }
}

export interface SilenceRange { start: number; end: number }

/** Find runs where every channel is quieter than the threshold. */
export function detectSilence(data: AudioData, threshold: number, minimumSeconds: number): SilenceRange[] {
  const frames = data.channels[0]?.length ?? 0
  const ranges: SilenceRange[] = []
  let runStart = -1
  for (let frame = 0; frame <= frames; frame += 1) {
    const silent = frame < frames && data.channels.every((channel) => Math.abs(channel[frame] ?? 0) < threshold)
    if (silent && runStart < 0) runStart = frame
    if (!silent && runStart >= 0) {
      const start = runStart / data.sampleRate
      const end = frame / data.sampleRate
      if (end - start >= minimumSeconds) ranges.push({ start, end })
      runStart = -1
    }
  }
  return ranges
}

/** Downsample to bucket maxima for a waveform preview. */
export function waveformPeaks(data: AudioData, buckets: number): number[] {
  const channel = data.channels[0] ?? new Float32Array(0)
  const count = Math.max(1, buckets)
  const peaks = new Array<number>(count).fill(0)
  for (let index = 0; index < channel.length; index += 1) {
    const bucket = Math.min(count - 1, Math.floor((index / channel.length) * count))
    peaks[bucket] = Math.max(peaks[bucket]!, Math.abs(channel[index] ?? 0))
  }
  return peaks
}

export function wavName(source: string, suffix: string): string {
  const dot = source.lastIndexOf('.')
  const stem = dot > 0 ? source.slice(0, dot) : source
  return `${stem}-${suffix}.wav`
}

export function formatTime(seconds: number): string {
  const whole = Math.max(0, Math.floor(seconds))
  const minutes = Math.floor(whole / 60)
  return `${minutes}:${String(whole % 60).padStart(2, '0')}`
}
