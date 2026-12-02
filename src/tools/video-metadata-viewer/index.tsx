import { useState } from 'react'

import { ToolPanel, VideoUpload } from '@/tools/shared'
import { StatTile } from '@/components/tools/StatTile'
import { formatBytes } from '@/lib/utils'
import { aspectRatio, type LoadedVideo } from '@/tools/shared'

/** Read duration, resolution and format from a local video. */
export default function VideoMetadataViewer() {
  const [video, setVideo] = useState<LoadedVideo | null>(null)

  return (
    <div className="flex flex-col gap-5">
      <ToolPanel title="Choose a video">
        <VideoUpload video={video} onVideo={setVideo} />
      </ToolPanel>

      {video && (
        <ToolPanel title="Video information">
          <video src={video.url} controls className="max-h-80 w-full rounded-xl border border-line" aria-label="Video preview" />
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <StatTile label="Duration" value={`${video.duration.toFixed(2)} s`} />
            <StatTile label="Resolution" value={`${video.width} × ${video.height}`} />
            <StatTile label="Aspect ratio" value={aspectRatio(video.width, video.height)} />
            <StatTile label="File size" value={formatBytes(video.file.size)} />
          </div>
          <dl className="mt-4 grid gap-2 text-sm sm:grid-cols-2">
            <div className="flex justify-between gap-3 rounded-lg border border-line px-3 py-2"><dt className="text-muted">File name</dt><dd className="truncate text-fg">{video.file.name}</dd></div>
            <div className="flex justify-between gap-3 rounded-lg border border-line px-3 py-2"><dt className="text-muted">MIME type</dt><dd className="text-fg">{video.file.type || 'unknown'}</dd></div>
          </dl>
          <p className="mt-3 text-xs text-muted">
            Frame rate and bitrate are not reliably exposed by the browser metadata API, so they are not guessed here.
            This tool only displays information the browser actually reports.
          </p>
        </ToolPanel>
      )}
    </div>
  )
}
