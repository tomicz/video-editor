import { useCallback, useEffect, useRef, useState } from 'react'
import { timecode } from '@/lib/format'
import { indexAtTime, layout, splitAt, startOf, trimClip } from '@/lib/sequence'
import { useProjectStore } from '@/state/projectStore'
import { usePlaybackStore } from '@/state/playbackStore'
import { ClipBlock } from './ClipBlock'
import { Ruler } from './Ruler'
import type { Clip } from '@shared/types'

/** Empty space kept past the last clip so there is somewhere to drop things. */
const TAIL_PX = 240

type Drag =
  | { kind: 'scrub' }
  | { kind: 'move'; clipId: string; from: number; target: number }
  | {
      kind: 'trim'
      clipId: string
      edge: 'in' | 'out'
      value: number
      /**
       * Distance between the pointer and the edge it grabbed. Without it the
       * edge snaps to the cursor on the first move, jumping by however far
       * inside the handle the user happened to click.
       */
      anchor: number
    }

export function Timeline() {
  const clips = useProjectStore((s) => s.clips)
  const media = useProjectStore((s) => s.media)
  const selectedId = useProjectStore((s) => s.selectedId)
  const select = useProjectStore((s) => s.select)
  const move = useProjectStore((s) => s.move)
  const trim = useProjectStore((s) => s.trim)
  const split = useProjectStore((s) => s.split)
  const remove = useProjectStore((s) => s.remove)
  const undo = useProjectStore((s) => s.undo)
  const redo = useProjectStore((s) => s.redo)
  const canUndo = useProjectStore((s) => s.past.length > 0)
  const canRedo = useProjectStore((s) => s.future.length > 0)

  const playhead = usePlaybackStore((s) => s.playhead)
  const seek = usePlaybackStore((s) => s.seek)
  const setPlaying = usePlaybackStore((s) => s.setPlaying)
  const pxPerSecond = usePlaybackStore((s) => s.pxPerSecond)
  const zoomBy = usePlaybackStore((s) => s.zoomBy)
  const setZoom = usePlaybackStore((s) => s.setZoom)

  const scrollRef = useRef<HTMLDivElement>(null)

  /**
   * The drag lives in a ref *and* in state: the ref is what the pointer
   * handlers read, state is only there to drive re-renders. Reading `drag`
   * from the closure inside `pointerup` would use whatever value the last
   * render captured, and a quick drag can release before React has
   * re-rendered — dropping the final pointer position.
   */
  const dragRef = useRef<Drag | null>(null)
  const [drag, setDragState] = useState<Drag | null>(null)
  const setDrag = useCallback((next: Drag | null) => {
    dragRef.current = next
    setDragState(next)
  }, [])

  /**
   * While trimming we render a locally-adjusted copy rather than writing to
   * the store on every pointer move — one drag should be one undo step.
   */
  const displayClips: Clip[] =
    drag?.kind === 'trim'
      ? trimClip(
          clips,
          drag.clipId,
          drag.edge,
          drag.value,
          media[clips.find((c) => c.id === drag.clipId)?.sourcePath ?? '']
            ?.duration,
        )
      : clips

  const placed = layout(displayClips)
  const duration = placed.at(-1)?.end ?? 0
  const contentWidth = duration * pxPerSecond + TAIL_PX

  // Enabled exactly when the operation would change something: splitAt returns
  // the same array when the playhead is past the end or too near a cut.
  const canSplit = splitAt(clips, playhead) !== clips

  const timeAtClientX = useCallback(
    (clientX: number) => {
      const el = scrollRef.current
      if (!el) return 0
      const rect = el.getBoundingClientRect()
      return Math.max(0, (clientX - rect.left + el.scrollLeft) / pxPerSecond)
    },
    [pxPerSecond],
  )

  // ── Drag handling ────────────────────────────────────────────────────────
  // Listeners go on the window so a fast drag that leaves the track still
  // tracks the pointer, and still commits when the button is released.
  const dragging = drag !== null
  useEffect(() => {
    if (!dragging) return

    const onMove = (e: PointerEvent) => {
      const current = dragRef.current
      if (!current) return
      const time = timeAtClientX(e.clientX)

      if (current.kind === 'scrub') {
        seek(time)
        return
      }

      if (current.kind === 'move') {
        setDrag({ ...current, target: indexAtTime(clips, time) })
        return
      }

      const clip = clips.find((c) => c.id === current.clipId)
      if (!clip) return
      // Where the grabbed edge should now sit on the timeline, then convert
      // that back into a source-time in/out point.
      const wanted = time - current.anchor
      const clipStart = startOf(clips, clips.indexOf(clip))
      const value =
        current.edge === 'in'
          ? clip.in + (wanted - clipStart)
          : clip.out + (wanted - (clipStart + (clip.out - clip.in)))
      setDrag({ ...current, value })
    }

    const onUp = () => {
      const current = dragRef.current
      if (current?.kind === 'move' && current.target !== current.from) {
        // Pulling the clip out first shifts every later slot down by one.
        const to =
          current.target > current.from ? current.target - 1 : current.target
        move(current.from, to)
      }
      if (current?.kind === 'trim') {
        trim(current.clipId, current.edge, current.value)
      }
      setDrag(null)
    }

    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onUp)
    return () => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onUp)
    }
  }, [dragging, clips, move, trim, seek, timeAtClientX, setDrag])

  const startScrub = (e: React.PointerEvent) => {
    setPlaying(false)
    seek(timeAtClientX(e.clientX))
    setDrag({ kind: 'scrub' })
  }

  const onWheel = (e: React.WheelEvent) => {
    if (!e.ctrlKey && !e.metaKey) return
    const el = scrollRef.current
    if (!el) return
    // Zoom about the cursor: keep whatever is under the pointer under it.
    const anchorTime = timeAtClientX(e.clientX)
    const offsetX = e.clientX - el.getBoundingClientRect().left
    const next = pxPerSecond * (e.deltaY < 0 ? 1.12 : 1 / 1.12)
    setZoom(next)
    requestAnimationFrame(() => {
      const applied = usePlaybackStore.getState().pxPerSecond
      el.scrollLeft = anchorTime * applied - offsetX
    })
  }

  return (
    <section className="pane timeline-pane">
      <div className="pane-header">
        <span>Timeline</span>
        <span className="tl-time">{timecode(playhead)}</span>
        <span className="tl-total">/ {timecode(duration)}</span>

        <span className="sep" />

        <button
          className="mini"
          onClick={() => split(playhead)}
          disabled={!canSplit}
          title="Split at playhead (S)"
          data-testid="split"
        >
          Split
        </button>
        <button
          className="mini"
          onClick={() => selectedId && remove(selectedId)}
          disabled={!selectedId}
          title="Delete selected clip (⌫)"
          data-testid="delete"
        >
          Delete
        </button>
        <button
          className="mini"
          onClick={undo}
          disabled={!canUndo}
          title="Undo (⌘Z)"
          data-testid="undo"
        >
          Undo
        </button>
        <button
          className="mini"
          onClick={redo}
          disabled={!canRedo}
          title="Redo (⇧⌘Z)"
          data-testid="redo"
        >
          Redo
        </button>

        <span className="spacer" />
        <button className="mini" onClick={() => zoomBy(1 / 1.4)} title="Zoom out">
          −
        </button>
        <button className="mini" onClick={() => zoomBy(1.4)} title="Zoom in">
          +
        </button>
      </div>

      {clips.length === 0 ? (
        <div className="placeholder">
          Double-click a video in the file list to add it
        </div>
      ) : (
        <div
          className="timeline-scroll"
          ref={scrollRef}
          onPointerDown={startScrub}
          onWheel={onWheel}
          data-testid="timeline-scroll"
        >
          <div className="timeline-content" style={{ width: contentWidth }}>
            <Ruler
              duration={duration}
              pxPerSecond={pxPerSecond}
              width={contentWidth}
            />

            <div className="track">
              {placed.map((p) => (
                <ClipBlock
                  key={p.clip.id}
                  placed={p}
                  pxPerSecond={pxPerSecond}
                  selected={p.clip.id === selectedId}
                  dragging={drag?.kind === 'move' && drag.clipId === p.clip.id}
                  onSelect={() => select(p.clip.id)}
                  onDragHandle={(mode, e) => {
                    // Stop the track's scrub handler from also firing.
                    e.stopPropagation()
                    setPlaying(false)
                    if (mode === 'move') {
                      setDrag({
                        kind: 'move',
                        clipId: p.clip.id,
                        from: p.index,
                        target: p.index,
                      })
                    } else {
                      const grabbedIn = mode === 'trim-in'
                      const edgeAt = grabbedIn ? p.start : p.end
                      setDrag({
                        kind: 'trim',
                        clipId: p.clip.id,
                        edge: grabbedIn ? 'in' : 'out',
                        value: grabbedIn ? p.clip.in : p.clip.out,
                        anchor: timeAtClientX(e.clientX) - edgeAt,
                      })
                    }
                  }}
                />
              ))}

              {drag?.kind === 'move' && (
                <div
                  className="drop-marker"
                  style={{ left: startOf(clips, drag.target) * pxPerSecond }}
                />
              )}
            </div>

            <div
              className="playhead"
              style={{ left: playhead * pxPerSecond }}
              data-testid="playhead"
            >
              <div className="playhead-grip" />
            </div>
          </div>
        </div>
      )}
    </section>
  )
}
