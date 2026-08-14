import { create } from 'zustand'

/** View and transport state. Deliberately separate from the document. */
type PlaybackState = {
  /** Timeline seconds. */
  playhead: number
  playing: boolean
  /** Timeline zoom, in pixels per second. */
  pxPerSecond: number

  seek: (time: number) => void
  setPlaying: (playing: boolean) => void
  togglePlay: () => void
  zoomBy: (factor: number) => void
  setZoom: (pxPerSecond: number) => void
}

export const MIN_ZOOM = 4
export const MAX_ZOOM = 400

export const usePlaybackStore = create<PlaybackState>((set, get) => ({
  playhead: 0,
  playing: false,
  pxPerSecond: 60,

  seek: (time) => set({ playhead: Math.max(0, time) }),
  setPlaying: (playing) => set({ playing }),
  togglePlay: () => set({ playing: !get().playing }),

  zoomBy: (factor) =>
    set({
      pxPerSecond: clampZoom(get().pxPerSecond * factor),
    }),

  setZoom: (pxPerSecond) => set({ pxPerSecond: clampZoom(pxPerSecond) }),
}))

const clampZoom = (v: number) => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, v))
