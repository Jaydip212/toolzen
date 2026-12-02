import { useState } from 'react'

import { AudioUpload, ToolPanel, Waveform } from '@/tools/shared'
import { StatTile } from '@/components/tools/StatTile'
import { formatTime, type AudioData } from '@/lib/audio'

/** Show real information read from the decoded audio buffer. */
export default function AudioMetadataViewer() {
  const [data, setData] = useState<AudioData | null>(null)

  return (
    <div className="flex flex-col gap-5">
      <ToolPanel title="Choose audio" description="Metadata is read from the decoded buffer in this tab.">
        <AudioUpload data={data} onData={setData} />
      </ToolPanel>

      {data && (
        <ToolPanel title="File information">
          <Waveform data={data} />
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <StatTile label="Duration" value={formatTime(data.duration)} />
            <StatTile label="Sample rate" value={`${data.sampleRate} Hz`} />
            <StatTile label="Channels" value={data.channels.length === 1 ? 'Mono' : data.channels.length === 2 ? 'Stereo' : `${data.channels.length} channels`} />
            <StatTile label="Frames" value={String(data.channels[0]?.length ?? 0)} />
          </div>
          <p className="mt-3 text-xs text-muted">
            Bitrate and encoder metadata are not reliably exposed by the browser decoder, so they are not guessed here.
            Duration and sample rate are read from the decoded audio buffer.
          </p>
        </ToolPanel>
      )}
    </div>
  )
}
