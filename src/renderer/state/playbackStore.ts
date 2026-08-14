import { create } from 'zustand'

/** View and transport state. Deliberately separate from the document. */
type PlaybackState = {
  /** Timeline seconds. */
  playhead: number
  playing: boolean
  /** Timeline zoom, in pixels per second. */
  pxPerSecond: number
  /** Playback speed multiplier, driven by the L / K shuttle keys. */
  rate: number

  seek: (time: number) => void
  setPlaying: (playing: boolean) => void
  togglePlay: () => void
  setRate: (rate: number) => void
  /** L: play, then step up through the shuttle speeds. */
  shuttleFaster: () => void
  zoomBy: (factor: number) => void
  setZoom: (pxPerSecond: number) => void
}

export const MIN_ZOOM = 4
export const MAX_ZOOM = 400

/** Shuttle speeds stepped through by repeated presses of L. */
export const SHUTTLE_RATES = [1, 2, 4, 8] as const

export const usePlaybackStore = create<PlaybackState>((set, get) => ({
  playhead: 0,
  playing: false,
  pxPerSecond: 60,
  rate: 1,

  seek: (time) => set({ playhead: Math.max(0, time) }),
  // Stopping always drops back to 1x, so the next play is not unexpectedly fast.
  setPlaying: (playing) => set(playing ? { playing } : { playing, rate: 1 }),
  togglePlay: () => {
    const next = !get().playing
    set(next ? { playing: true } : { playing: false, rate: 1 })
  },

  setRate: (rate) => set({ rate }),

  shuttleFaster: () => {
    const { playing, rate } = get()
    if (!playing) {
      set({ playing: true, rate: 1 })
      return
    }
    const next = SHUTTLE_RATES.find((r) => r > rate + 0.01)
    set({ rate: next ?? SHUTTLE_RATES.at(-1)! })
  },

  zoomBy: (factor) =>
    set({
      pxPerSecond: clampZoom(get().pxPerSecond * factor),
    }),

  setZoom: (pxPerSecond) => set({ pxPerSecond: clampZoom(pxPerSecond) }),
}))

const clampZoom = (v: number) => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, v))
