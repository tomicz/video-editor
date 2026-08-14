import { useCallback, useEffect, useRef, useState } from 'react'
import { mediaUrl } from '@shared/media-url'
import { clipAt, layout, totalDuration } from '@/lib/sequence'
import { useProjectStore } from '@/state/projectStore'
import { usePlaybackStore } from '@/state/playbackStore'
import type { Clip } from '@shared/types'

/** Re-seek the element only when it has drifted further than this. */
const DRIFT_TOLERANCE = 0.25
/** Treat the playhead as "the same place" within this many seconds. */
const EPSILON = 0.005

type Slot = 0 | 1

/**
 * Plays a sequence of clips through two <video> elements.
 *
 * One element is on screen; the other sits behind it holding the *next* clip,
 * already seeked to its in-point. At a cut we swap which one is visible.
 * Loading the next source into the single visible element instead would show
 * a black flash at every cut, because a fresh `src` has to fetch and decode
 * before it can paint.
 */
export function usePlaybackEngine() {
  const clips = useProjectStore((s) => s.clips)
  const playing = usePlaybackStore((s) => s.playing)
  const rate = usePlaybackStore((s) => s.rate)
  const playhead = usePlaybackStore((s) => s.playhead)
  const seek = usePlaybackStore((s) => s.seek)
  const setPlaying = usePlaybackStore((s) => s.setPlaying)

  const refs = [
    useRef<HTMLVideoElement>(null),
    useRef<HTMLVideoElement>(null),
  ] as const

  const [activeSlot, setActiveSlot] = useState<Slot>(0)

  const active = useRef<Slot>(0)
  const loadedSource = useRef<[string | null, string | null]>([null, null])
  const loadedClip = useRef<[string | null, string | null]>([null, null])
  /** Seeks requested before the element had metadata to seek against. */
  const pendingSeek = useRef<[number | null, number | null]>([null, null])
  /** Last playhead value written *by* the engine, to spot external seeks. */
  const engineWrote = useRef(-1)

  const clipsRef = useRef(clips)
  clipsRef.current = clips

  const el = (slot: Slot) => refs[slot].current

  const seekSlot = useCallback((slot: Slot, time: number) => {
    const v = el(slot)
    if (!v) return
    // HAVE_METADATA. Assigning currentTime before that point is discarded.
    if (v.readyState >= 1) {
      v.currentTime = time
      pendingSeek.current[slot] = null
    } else {
      pendingSeek.current[slot] = time
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  /** Called from the element's onLoadedMetadata. */
  const flushPendingSeek = useCallback((slot: Slot) => {
    const time = pendingSeek.current[slot]
    const v = el(slot)
    if (time === null || !v) return
    v.currentTime = time
    pendingSeek.current[slot] = null
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const load = useCallback((slot: Slot, clip: Clip) => {
    const v = el(slot)
    if (!v) return
    if (loadedSource.current[slot] !== clip.sourcePath) {
      v.src = mediaUrl(clip.sourcePath)
      loadedSource.current[slot] = clip.sourcePath
      // A new src resets readyState, so any queued seek must be re-queued.
      pendingSeek.current[slot] = null
    }
    loadedClip.current[slot] = clip.id
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const pauseAll = useCallback(() => {
    el(0)?.pause()
    el(1)?.pause()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  /**
   * Point the player at a timeline position: pick the slot showing that clip
   * (swapping if the standby slot already has it), seek it, and stage the
   * following clip in the other slot.
   */
  const showTime = useCallback(
    (time: number, force = false) => {
      const list = clipsRef.current
      const hit = clipAt(list, time)
      if (!hit) {
        pauseAll()
        return
      }

      const { placed, localTime } = hit
      let slot = active.current

      if (loadedClip.current[slot] !== placed.clip.id) {
        const standby = (1 - slot) as Slot
        // The standby slot was staged with this clip — that is the cheap swap.
        slot = loadedClip.current[standby] === placed.clip.id ? standby : slot
        load(slot, placed.clip)
        if (slot !== active.current) {
          el(active.current)?.pause()
          active.current = slot
          setActiveSlot(slot)
        }
        force = true
      }

      const v = el(slot)
      if (v && (force || Math.abs(v.currentTime - localTime) > DRIFT_TOLERANCE)) {
        seekSlot(slot, localTime)
      }

      // Stage the next clip so the following cut is instant.
      const next = list[placed.index + 1]
      const standby = (1 - slot) as Slot
      if (next && loadedClip.current[standby] !== next.id) {
        load(standby, next)
        el(standby)?.pause()
        seekSlot(standby, next.in)
      }
    },
    [load, pauseAll, seekSlot],
  )

  // ── External seeks ───────────────────────────────────────────────────────
  // Anything that moves the playhead other than playback itself: scrubbing,
  // the keyboard, the transport buttons. Playback also writes the playhead
  // many times a second, and re-seeking the element in response to its own
  // clock would fight itself — hence the engineWrote check.
  useEffect(() => {
    if (Math.abs(playhead - engineWrote.current) < EPSILON) return
    engineWrote.current = playhead
    showTime(playhead, true)
    if (playing) void el(active.current)?.play().catch(() => {})
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playhead, showTime])

  // ── Edits ────────────────────────────────────────────────────────────────
  // A changed clip list always needs re-staging, even at an unchanged
  // playhead: adding the very first clip leaves the playhead at 0, and the
  // seek effect above would dismiss that as "already there".
  useEffect(() => {
    showTime(usePlaybackStore.getState().playhead, true)
  }, [clips, showTime])

  // ── Transport ────────────────────────────────────────────────────────────
  useEffect(() => {
    if (!playing) {
      pauseAll()
      return
    }

    showTime(usePlaybackStore.getState().playhead, true)
    void el(active.current)?.play().catch(() => {})

    let raf = 0
    const tick = () => {
      raf = requestAnimationFrame(tick)

      const list = clipsRef.current
      const slot = active.current
      const v = el(slot)
      const clipId = loadedClip.current[slot]
      const placed = layout(list).find((p) => p.clip.id === clipId)
      if (!v || !placed) return

      // Timeline position is derived from the element's own clock, so audio
      // and video stay the reference rather than a wall-clock estimate.
      const time = placed.start + (v.currentTime - placed.clip.in)

      if (time >= placed.end - EPSILON) {
        const total = totalDuration(list)
        if (placed.end >= total - EPSILON) {
          setPlaying(false)
          engineWrote.current = total
          seek(total)
          return
        }
        // `placed.end` is exactly the next clip's start — clipAt hands a
        // boundary to the clip that begins there.
        showTime(placed.end, true)
        void el(active.current)?.play().catch(() => {})
        engineWrote.current = placed.end
        seek(placed.end)
        return
      }

      engineWrote.current = time
      seek(time)
    }

    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [playing, pauseAll, seek, setPlaying, showTime])

  // Both elements carry the rate, so it survives a swap at a cut.
  useEffect(() => {
    for (const ref of refs) {
      if (ref.current) ref.current.playbackRate = rate
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rate, activeSlot, clips])

  // Nothing left to play: reset so a stale frame does not linger on screen.
  useEffect(() => {
    if (clips.length === 0) {
      pauseAll()
      loadedClip.current = [null, null]
      loadedSource.current = [null, null]
      for (const ref of refs) {
        if (ref.current) ref.current.removeAttribute('src')
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clips.length, pauseAll])

  return { refs, activeSlot, flushPendingSeek }
}
