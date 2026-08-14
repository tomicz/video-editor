import { useEffect } from 'react'
import { basename } from '@/lib/path'
import { timecode } from '@/lib/format'
import { useThumbStore } from '@/state/thumbStore'
import type { Placed } from '@/lib/sequence'

export function ClipBlock({
  placed,
  pxPerSecond,
  selected,
  dragging,
  onSelect,
  onDragHandle,
}: {
  placed: Placed
  pxPerSecond: number
  selected: boolean
  dragging: boolean
  onSelect: () => void
  /** Pointer went down on the body or one of the trim edges. */
  onDragHandle: (
    mode: 'move' | 'trim-in' | 'trim-out',
    e: React.PointerEvent,
  ) => void
}) {
  const { clip, start, duration } = placed
  const thumb = useThumbStore((s) => s.thumbs[clip.sourcePath])
  const ensure = useThumbStore((s) => s.ensure)

  useEffect(() => {
    void ensure(clip.sourcePath)
  }, [ensure, clip.sourcePath])

  const width = duration * pxPerSecond
  // Below this the label is unreadable and the trim edges overlap.
  const compact = width < 56

  return (
    <div
      className={`clip${selected ? ' selected' : ''}${dragging ? ' dragging' : ''}`}
      style={{ left: start * pxPerSecond, width }}
      onPointerDown={(e) => {
        onSelect()
        onDragHandle('move', e)
      }}
      title={`${basename(clip.sourcePath)}\n${timecode(clip.in)} → ${timecode(clip.out)}`}
    >
      {thumb && (
        <div className="clip-thumb" style={{ backgroundImage: `url("${thumb}")` }} />
      )}
      <div className="clip-body">
        {!compact && (
          <>
            <span className="clip-name">{basename(clip.sourcePath)}</span>
            <span className="clip-dur">{timecode(duration, false)}</span>
          </>
        )}
      </div>

      <div
        className="trim-handle left"
        onPointerDown={(e) => {
          e.stopPropagation()
          onSelect()
          onDragHandle('trim-in', e)
        }}
      />
      <div
        className="trim-handle right"
        onPointerDown={(e) => {
          e.stopPropagation()
          onSelect()
          onDragHandle('trim-out', e)
        }}
      />
    </div>
  )
}
