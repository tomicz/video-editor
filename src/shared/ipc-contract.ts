import type {
  DirListing,
  ExportProgress,
  ExportSettings,
  MediaInfo,
  Clip,
  Project,
} from './types'

/**
 * Channel names live here so main and preload can never drift apart —
 * a typo becomes a type error rather than a silently dead channel.
 */
export const IPC = {
  initialDirectory: 'fs:initialDirectory',
  pickFolder: 'fs:pickFolder',
  listDirectory: 'fs:listDirectory',
  probe: 'media:probe',
  thumbnail: 'media:thumbnail',
  saveProject: 'project:save',
  openProject: 'project:open',
  pickOutputFile: 'export:pickOutput',
  startExport: 'export:start',
  cancelExport: 'export:cancel',
  exportProgress: 'export:progress',
} as const

/** The API surface exposed on `window.api` by the preload bridge. */
export type RendererApi = {
  /** Folder to open on launch (`--dir=…` or `VE_DIR`), if any. */
  initialDirectory(): Promise<string | null>
  pickFolder(): Promise<string | null>
  listDirectory(dirPath: string): Promise<DirListing>
  probe(filePath: string): Promise<MediaInfo>
  /** Returns a `media://` URL for a cached poster frame, or null on failure. */
  thumbnail(filePath: string): Promise<string | null>
  /** Returns the path written, or null if the user cancelled. */
  saveProject(project: Project, defaultName: string): Promise<string | null>
  openProject(): Promise<Project | null>
  pickOutputFile(defaultName: string): Promise<string | null>
  startExport(clips: Clip[], settings: ExportSettings): Promise<void>
  cancelExport(): Promise<void>
  /** Subscribe to export progress. Returns an unsubscribe function. */
  onExportProgress(handler: (p: ExportProgress) => void): () => void
}
