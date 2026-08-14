import { create } from 'zustand'
import type { DirListing, MediaInfo } from '@shared/types'

type BrowserState = {
  listing: DirListing | null
  loading: boolean
  error: string | null
  /** Source file highlighted in the list — this is what the preview shows. */
  selectedPath: string | null

  /** Probed metadata, keyed by absolute path. Populated lazily per entry. */
  media: Record<string, MediaInfo>
  /** Poster frame URLs, keyed by absolute path. `null` means "tried, failed". */
  thumbs: Record<string, string | null>

  openFolder: () => Promise<void>
  navigate: (dirPath: string) => Promise<void>
  select: (filePath: string | null) => void
}

export const useBrowserStore = create<BrowserState>((set, get) => ({
  listing: null,
  loading: false,
  error: null,
  selectedPath: null,
  media: {},
  thumbs: {},

  openFolder: async () => {
    const dir = await window.api.pickFolder()
    if (dir) await get().navigate(dir)
  },

  navigate: async (dirPath) => {
    set({ loading: true, error: null })
    try {
      const listing = await window.api.listDirectory(dirPath)
      set({ listing, loading: false, selectedPath: null })
      void loadMetadata(listing, set, get)
    } catch (err) {
      set({ loading: false, error: (err as Error).message })
    }
  },

  select: (filePath) => set({ selectedPath: filePath }),
}))

type Set = (partial: Partial<BrowserState>) => void
type Get = () => BrowserState

/**
 * Probe and thumbnail every video in the listing, one at a time.
 *
 * Sequential on purpose: each call spawns an ffmpeg/ffprobe process, and
 * firing off one per file in a large folder would swamp the machine. Results
 * stream into the store as they land, so rows fill in progressively.
 */
async function loadMetadata(listing: DirListing, set: Set, get: Get) {
  for (const entry of listing.entries) {
    if (!entry.isVideo) continue
    // The user navigated away — stop working on a listing nobody is looking at.
    if (get().listing?.path !== listing.path) return

    if (!get().media[entry.path]) {
      try {
        const info = await window.api.probe(entry.path)
        set({ media: { ...get().media, [entry.path]: info } })
      } catch {
        // Unreadable file: leave it without metadata rather than failing the list.
      }
    }

    if (get().thumbs[entry.path] === undefined) {
      const url = await window.api.thumbnail(entry.path)
      set({ thumbs: { ...get().thumbs, [entry.path]: url } })
    }
  }
}
