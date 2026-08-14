import { stem } from './path'
import { useProjectStore } from '@/state/projectStore'
import { usePlaybackStore } from '@/state/playbackStore'

/**
 * Save/open live here rather than in the store so the store stays a plain
 * synchronous state container with no IPC in it.
 */

export async function saveProjectAs(): Promise<string | null> {
  const { clips, media } = useProjectStore.getState()
  const first = clips[0]
  const suggested = first ? `${stem(first.sourcePath)}.veproj` : 'untitled.veproj'
  return window.api.saveProject({ clips, media }, suggested)
}

export async function openProjectFile(): Promise<boolean> {
  const project = await window.api.openProject()
  if (!project) return false

  useProjectStore.getState().replaceAll(project.clips, project.media)
  // A fresh document should not inherit the old playhead or transport state.
  usePlaybackStore.getState().setPlaying(false)
  usePlaybackStore.getState().seek(0)
  return true
}
