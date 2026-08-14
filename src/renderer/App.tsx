import { useEffect, useState } from 'react'
import { ExportDialog } from './components/ExportDialog'
import { FileBrowser } from './components/FileBrowser'
import { Player } from './components/Player'
import { Timeline } from './components/Timeline/Timeline'
import { useShortcuts } from './hooks/useShortcuts'
import { openProjectFile, saveProjectAs } from './lib/projectIO'
import { useBrowserStore } from './state/browserStore'
import { useProjectStore } from './state/projectStore'

export function App() {
  const navigate = useBrowserStore((s) => s.navigate)
  const clipCount = useProjectStore((s) => s.clips.length)
  const [exporting, setExporting] = useState(false)
  useShortcuts()

  useEffect(() => {
    void window.api.initialDirectory().then((dir) => {
      if (dir) void navigate(dir)
    })
  }, [navigate])

  return (
    <div className="app">
      <header className="titlebar">
        <span className="title">Video Editor</span>
        <button
          className="mini"
          onClick={() => void openProjectFile()}
          title="Open project (⌘O)"
          data-testid="open-project"
        >
          Open
        </button>
        <button
          className="mini"
          onClick={() => void saveProjectAs()}
          disabled={clipCount === 0}
          title="Save project (⌘S)"
          data-testid="save-project"
        >
          Save
        </button>
        <span className="spacer" />
        <button
          className="primary"
          disabled={clipCount === 0}
          onClick={() => setExporting(true)}
          data-testid="open-export"
        >
          Export…
        </button>
      </header>

      <div className="upper">
        <FileBrowser />
        <Player />
      </div>

      <Timeline />

      {exporting && <ExportDialog onClose={() => setExporting(false)} />}
    </div>
  )
}
