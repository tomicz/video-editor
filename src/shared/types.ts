/** Probed facts about a source file on disk. */
export type MediaInfo = {
  path: string
  name: string
  /** Seconds. */
  duration: number
  width: number
  height: number
  fps: number
  vcodec: string
  hasAudio: boolean
  /** File size in bytes. */
  size: number
}

/**
 * A slice of a source file placed on the timeline.
 *
 * `in`/`out` are offsets into the *source*, not the timeline. Where a clip sits
 * on the timeline is derived from its position in the clip array — see
 * `layout()` in src/renderer/lib/sequence.ts. Nothing stores absolute start
 * times, which is what makes reorder/split/delete gap-free by construction.
 */
export type Clip = {
  id: string
  sourcePath: string
  in: number
  out: number
}

export type Project = {
  clips: Clip[]
  media: Record<string, MediaInfo>
}

/** One entry in a browsed directory. */
export type DirEntry = {
  name: string
  path: string
  isDirectory: boolean
  /** True for files whose extension we know how to open. */
  isVideo: boolean
}

export type DirListing = {
  path: string
  parent: string | null
  entries: DirEntry[]
}

export type ExportSettings = {
  outputPath: string
  width: number
  height: number
  fps: number
  /** Video bitrate in bits per second. */
  videoBitrate: number
}

export type ExportProgress =
  | { state: 'running'; seconds: number; total: number; fraction: number }
  | { state: 'done'; outputPath: string }
  | { state: 'error'; message: string }

export const VIDEO_EXTENSIONS = [
  '.mp4',
  '.mov',
  '.m4v',
  '.mkv',
  '.webm',
  '.avi',
] as const
