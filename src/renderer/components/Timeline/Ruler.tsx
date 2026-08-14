import { timecode } from '@/lib/format'
import { tickInterval, ticks } from './ticks'

export function Ruler({
  duration,
  pxPerSecond,
  width,
}: {
  duration: number
  pxPerSecond: number
  width: number
}) {
  const interval = tickInterval(pxPerSecond)
  // Rule across the whole scrollable width, not just the clips, so the empty
  // area past the last clip is still a usable place to click.
  const marks = ticks(width / pxPerSecond, interval)
  const showMillis = interval < 1

  return (
    <div className="ruler" style={{ width }}>
      {marks.map((t) => (
        <div key={t} className="tick" style={{ left: t * pxPerSecond }}>
          <span className="tick-label">{timecode(t, showMillis)}</span>
        </div>
      ))}
      {duration > 0 && (
        <div className="ruler-end" style={{ left: duration * pxPerSecond }} />
      )}
    </div>
  )
}
