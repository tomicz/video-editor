import { timecode } from '@/lib/format'
import { clipAt, totalDuration } from '@/lib/sequence'
import { usePlaybackEngine } from '@/hooks/usePlaybackEngine'
import { useProjectStore } from '@/state/projectStore'
import { usePlaybackStore } from '@/state/playbackStore'

export function Player() {
  const clips = useProjectStore((s) => s.clips)
  const media = useProjectStore((s) => s.media)
  const playhead = usePlaybackStore((s) => s.playhead)
  const playing = usePlaybackStore((s) => s.playing)
  const togglePlay = usePlaybackStore((s) => s.togglePlay)
  const seek = usePlaybackStore((s) => s.seek)

  const { refs, activeSlot, flushPendingSeek } = usePlaybackEngine()

  const duration = totalDuration(clips)
  const current = clipAt(clips, playhead)
  // Frame stepping follows the clip under the playhead, so stepping through a
  // 25fps clip advances by 1/25s even in a 30fps sequence.
  const fps = current ? (media[current.placed.clip.sourcePath]?.fps ?? 30) : 30
  const frame = 1 / fps

  return (
    <section className="pane stage">
      <div className="pane-header">
        <span>Preview</span>
        {current && (
          <span className="stage-source">
            {media[current.placed.clip.sourcePath]?.name ?? ''}
          </span>
        )}
      </div>

      <div className="viewport">
        {refs.map((ref, i) => (
          <video
            key={i}
            ref={ref}
            className={`screen${i === activeSlot ? ' active' : ''}`}
            preload="auto"
            playsInline
            onLoadedMetadata={() => flushPendingSeek(i as 0 | 1)}
          />
        ))}
        {clips.length === 0 && (
          <div className="viewport-empty">Add a clip to the timeline</div>
        )}
      </div>

      <div className="transport">
        <button
          className="mini"
          onClick={() => seek(0)}
          disabled={!clips.length}
          title="Go to start"
        >
          ⏮
        </button>
        <button
          className="mini"
          onClick={() => seek(Math.max(0, playhead - frame))}
          disabled={!clips.length}
          title="Previous frame"
        >
          ◀
        </button>
        <button
          className="play"
          onClick={togglePlay}
          disabled={!clips.length}
          data-testid="play"
          title={playing ? 'Pause' : 'Play'}
        >
          {playing ? '❚❚' : '▶'}
        </button>
        <button
          className="mini"
          onClick={() => seek(Math.min(duration, playhead + frame))}
          disabled={!clips.length}
          title="Next frame"
        >
          ▶
        </button>
        <button
          className="mini"
          onClick={() => seek(duration)}
          disabled={!clips.length}
          title="Go to end"
        >
          ⏭
        </button>

        <span className="transport-time" data-testid="player-time">
          {timecode(playhead)}
        </span>
        <span className="transport-total">/ {timecode(duration)}</span>
      </div>
    </section>
  )
}
