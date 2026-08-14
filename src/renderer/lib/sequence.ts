import type { Clip } from '@shared/types'

/**
 * Timeline maths. Everything here is pure — no React, no IPC — because this is
 * the part that has to be exactly right, and pure functions are the part you
 * can actually pin down with tests.
 *
 * The one invariant worth internalising: a clip's position on the timeline is
 * *not* stored. It falls out of the clip's index in the array. Reordering,
 * splitting and deleting therefore cannot leave a gap or an overlap.
 */

/** A clip with its derived position on the timeline. */
export type Placed = {
  clip: Clip
  index: number
  /** Timeline seconds. */
  start: number
  end: number
  duration: number
}

/**
 * Shortest clip we will produce. Below roughly one frame a clip is invisible
 * during playback and ffmpeg's trim filter may round it away to nothing, so
 * edits that would create one are refused instead.
 */
export const MIN_CLIP_SECONDS = 0.04

export const clipDuration = (clip: Clip): number => clip.out - clip.in

/** Lay clips end to end. This is the single source of truth for positions. */
export function layout(clips: Clip[]): Placed[] {
  const placed: Placed[] = []
  let cursor = 0
  for (let index = 0; index < clips.length; index++) {
    const clip = clips[index]!
    const duration = clipDuration(clip)
    placed.push({ clip, index, start: cursor, end: cursor + duration, duration })
    cursor += duration
  }
  return placed
}

export function totalDuration(clips: Clip[]): number {
  let total = 0
  for (const clip of clips) total += clipDuration(clip)
  return total
}

/**
 * Which clip is showing at a given timeline position.
 *
 * A boundary belongs to the clip that *starts* there, matching what the eye
 * expects when the playhead lands exactly on a cut. Returns null past the end.
 */
export function clipAt(
  clips: Clip[],
  time: number,
): { placed: Placed; localTime: number } | null {
  if (time < 0) return null
  for (const placed of layout(clips)) {
    if (time < placed.end) {
      const localTime = placed.clip.in + (time - placed.start)
      return { placed, localTime }
    }
  }
  return null
}

/** Timeline position where a clip begins. */
export function startOf(clips: Clip[], index: number): number {
  let start = 0
  for (let i = 0; i < index && i < clips.length; i++) {
    start += clipDuration(clips[i]!)
  }
  return start
}

type MakeId = () => string

const defaultMakeId: MakeId = () => crypto.randomUUID()

/**
 * Cut the clip under `time` in two. Returns the array unchanged if the
 * playhead is past the end or so close to a cut that it would produce a
 * sliver.
 */
export function splitAt(
  clips: Clip[],
  time: number,
  makeId: MakeId = defaultMakeId,
): Clip[] {
  const hit = clipAt(clips, time)
  if (!hit) return clips

  const { placed, localTime } = hit
  const { clip } = placed
  if (
    localTime - clip.in < MIN_CLIP_SECONDS ||
    clip.out - localTime < MIN_CLIP_SECONDS
  ) {
    return clips
  }

  const left: Clip = { ...clip, out: localTime }
  const right: Clip = { ...clip, id: makeId(), in: localTime }
  return clips.toSpliced(placed.index, 1, left, right)
}

/** Remove a clip; everything after it slides back to close the gap. */
export function removeClip(clips: Clip[], id: string): Clip[] {
  return clips.filter((c) => c.id !== id)
}

/** Move the clip at `from` so it sits at index `to`. */
export function moveClip(clips: Clip[], from: number, to: number): Clip[] {
  if (from === to) return clips
  if (from < 0 || from >= clips.length) return clips

  const next = clips.slice()
  const [moved] = next.splice(from, 1)
  if (!moved) return clips
  next.splice(Math.max(0, Math.min(to, next.length)), 0, moved)
  return next
}

/**
 * Adjust a clip's in/out points, clamped to the source's bounds and to a
 * sensible minimum length. `sourceDuration` is the length of the underlying
 * file; without it the out point is only bounded below.
 */
export function trimClip(
  clips: Clip[],
  id: string,
  edge: 'in' | 'out',
  value: number,
  sourceDuration?: number,
): Clip[] {
  return clips.map((clip) => {
    if (clip.id !== id) return clip

    if (edge === 'in') {
      const max = clip.out - MIN_CLIP_SECONDS
      return { ...clip, in: Math.min(Math.max(0, value), max) }
    }

    const min = clip.in + MIN_CLIP_SECONDS
    const max = sourceDuration ?? Number.POSITIVE_INFINITY
    return { ...clip, out: Math.max(Math.min(value, max), min) }
  })
}

/** Index a clip would land at if dropped at `time`, for drag-to-reorder. */
export function indexAtTime(clips: Clip[], time: number): number {
  const placed = layout(clips)
  for (const p of placed) {
    // Past the midpoint of a clip means "after it".
    if (time < p.start + p.duration / 2) return p.index
  }
  return clips.length
}
