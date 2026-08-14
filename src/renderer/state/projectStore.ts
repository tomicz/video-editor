import { create } from 'zustand'
import type { Clip, MediaInfo } from '@shared/types'
import {
  moveClip,
  removeClip,
  splitAt,
  totalDuration,
  trimClip,
} from '@/lib/sequence'

const HISTORY_LIMIT = 100

type ProjectState = {
  clips: Clip[]
  /** Metadata for every source referenced by a clip. */
  media: Record<string, MediaInfo>
  selectedId: string | null

  /** Undo/redo snapshots of `clips`. The clip array is the whole document. */
  past: Clip[][]
  future: Clip[][]

  append: (info: MediaInfo) => void
  split: (time: number) => void
  remove: (id: string) => void
  move: (from: number, to: number) => void
  trim: (id: string, edge: 'in' | 'out', value: number) => void
  select: (id: string | null) => void
  replaceAll: (clips: Clip[], media: Record<string, MediaInfo>) => void

  undo: () => void
  redo: () => void

  duration: () => number
  sourceDuration: (clip: Clip) => number | undefined
}

export const useProjectStore = create<ProjectState>((set, get) => {
  /**
   * Every mutation goes through here, so history is impossible to forget.
   * A transform returning the same array reference means "nothing changed" —
   * that keeps rejected edits (a split too near a cut, say) out of the undo
   * stack instead of littering it with no-ops.
   */
  const apply = (transform: (clips: Clip[]) => Clip[]) => {
    const { clips, past } = get()
    const next = transform(clips)
    if (next === clips) return
    set({
      clips: next,
      past: [...past, clips].slice(-HISTORY_LIMIT),
      future: [],
    })
  }

  return {
    clips: [],
    media: {},
    selectedId: null,
    past: [],
    future: [],

    append: (info) => {
      const clip: Clip = {
        id: crypto.randomUUID(),
        sourcePath: info.path,
        in: 0,
        out: info.duration,
      }
      set({ media: { ...get().media, [info.path]: info } })
      apply((clips) => [...clips, clip])
      set({ selectedId: clip.id })
    },

    split: (time) => apply((clips) => splitAt(clips, time)),

    remove: (id) => {
      apply((clips) => removeClip(clips, id))
      if (get().selectedId === id) set({ selectedId: null })
    },

    move: (from, to) => apply((clips) => moveClip(clips, from, to)),

    trim: (id, edge, value) =>
      apply((clips) => {
        const clip = clips.find((c) => c.id === id)
        if (!clip) return clips
        return trimClip(clips, id, edge, value, get().sourceDuration(clip))
      }),

    select: (id) => set({ selectedId: id }),

    replaceAll: (clips, media) =>
      set({ clips, media, selectedId: null, past: [], future: [] }),

    undo: () => {
      const { past, clips, future } = get()
      const previous = past.at(-1)
      if (!previous) return
      set({
        clips: previous,
        past: past.slice(0, -1),
        future: [clips, ...future].slice(0, HISTORY_LIMIT),
      })
    },

    redo: () => {
      const { future, clips, past } = get()
      const next = future[0]
      if (!next) return
      set({
        clips: next,
        past: [...past, clips].slice(-HISTORY_LIMIT),
        future: future.slice(1),
      })
    },

    duration: () => totalDuration(get().clips),

    sourceDuration: (clip) => get().media[clip.sourcePath]?.duration,
  }
})
