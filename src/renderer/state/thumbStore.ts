import { create } from 'zustand'

type ThumbState = {
  /** `media://` URL, or null once we have tried and failed. */
  thumbs: Record<string, string | null>
  ensure: (filePath: string) => Promise<void>
}

/**
 * Poster frames, shared by the file browser and the timeline so a clip dragged
 * onto the track reuses the frame already rendered for its row.
 */
export const useThumbStore = create<ThumbState>((set, get) => {
  const inflight = new Set<string>()

  return {
    thumbs: {},

    ensure: async (filePath) => {
      if (filePath in get().thumbs || inflight.has(filePath)) return
      inflight.add(filePath)
      try {
        const url = await window.api.thumbnail(filePath)
        set({ thumbs: { ...get().thumbs, [filePath]: url } })
      } finally {
        inflight.delete(filePath)
      }
    },
  }
})
