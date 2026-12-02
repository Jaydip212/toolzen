import { useState } from 'react'

import { ToolPanel, VideoUpload } from '@/tools/shared'
import { StatTile } from '@/components/tools/StatTile'
import { aspectRatio, type LoadedVideo } from '@/tools/shared'

/** Focused resolution and orientation checker. */
export default function VideoResolutionChecker() {
  const [video, setVideo] = useState<LoadedVideo | null>(null)

  const orientation = video ? (video.width > video.height ? 'Landscape' : video.width < video.height ? 'Portrait' : 'Square') : '—'

  return (
    <div className="flex flex-col gap-5">
      <ToolPanel title="Choose a video">
        <VideoUpload video={video} onVideo={setVideo} />
      </ToolPanel>

      {video && (
        <ToolPanel title="Resolution">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <StatTile label="Width" value={`${video.width} px`} />
            <StatTile label="Height" value={`${video.height} px`} />
            <StatTile label="Aspect ratio" value={aspectRatio(video.width, video.height)} />
            <StatTile label="Orientation" value={orientation} />
          </div>
          <div className="mt-4 flex flex-wrap gap-6">
            <span className="text-xs text-muted">Megapixels: <span className="text-fg">{((video.width * video.height) / 1_000_000).toFixed(2)} MP</span></span>
            <span className="text-xs text-muted">Standard: <span className="text-fg">{video.height >= 2160 ? '4K or higher' : video.height >= 1080 ? '1080p or higher' : video.height >= 720 ? '720p or higher' : 'Below 720p'}</span></span>
          </div>
        </ToolPanel>
      )}
    </div>
  )
}
