import { useEffect } from 'react'
import { openProjectFile, saveProjectAs } from '@/lib/projectIO'
import { clipAt, totalDuration } from '@/lib/sequence'
import { useProjectStore } from '@/state/projectStore'
import { usePlaybackStore } from '@/state/playbackStore'

/** Frame duration of the clip under the playhead, for frame-accurate stepping. */
function frameAt(time: number): number {
  const { clips, media } = useProjectStore.getState()
  const hit = clipAt(clips, time)
  const fps = hit ? (media[hit.placed.clip.sourcePath]?.fps ?? 30) : 30
  return 1 / fps
}

/**
 * Global editing shortcuts.
 *
 * Bound on the window rather than a focused element: this is a desktop app,
 * and expecting the user to click the timeline before space works would be
 * wrong. Typing in a field still wins, hence the editable-target check.
 */
export function useShortcuts() {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null
      if (
        target?.isContentEditable ||
        ['INPUT', 'TEXTAREA', 'SELECT'].includes(target?.tagName ?? '')
      ) {
        return
      }

      const project = useProjectStore.getState()
      const playback = usePlaybackStore.getState()
      const duration = totalDuration(project.clips)
      const mod = e.metaKey || e.ctrlKey

      if (mod) {
        switch (e.key.toLowerCase()) {
          // Shift+Z must not fall through to the plain-Z branch.
          case 'z':
            e.preventDefault()
            if (e.shiftKey) project.redo()
            else project.undo()
            break
          case 's':
            e.preventDefault()
            void saveProjectAs()
            break
          case 'o':
            e.preventDefault()
            void openProjectFile()
            break
        }
        return
      }

      const step = e.shiftKey ? 1 : frameAt(playback.playhead)

      switch (e.key) {
        case ' ':
          e.preventDefault()
          playback.togglePlay()
          break

        case 'ArrowLeft':
          e.preventDefault()
          playback.setPlaying(false)
          playback.seek(Math.max(0, playback.playhead - step))
          break

        case 'ArrowRight':
          e.preventDefault()
          playback.setPlaying(false)
          playback.seek(Math.min(duration, playback.playhead + step))
          break

        case 'Home':
          e.preventDefault()
          playback.seek(0)
          break

        case 'End':
          e.preventDefault()
          playback.seek(duration)
          break

        case 'Backspace':
        case 'Delete':
          if (project.selectedId) {
            e.preventDefault()
            project.remove(project.selectedId)
          }
          break

        default:
          switch (e.key.toLowerCase()) {
            case 's':
              e.preventDefault()
              project.split(playback.playhead)
              break
            case 'j':
              e.preventDefault()
              playback.setPlaying(false)
              playback.seek(Math.max(0, playback.playhead - 1))
              break
            case 'k':
              e.preventDefault()
              playback.setPlaying(false)
              break
            case 'l':
              e.preventDefault()
              playback.shuttleFaster()
              break
          }
      }
    }

    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])
}
