import { useEffect } from 'react'
import { FileBrowser } from './components/FileBrowser'
import { Player } from './components/Player'
import { Timeline } from './components/Timeline/Timeline'
import { useShortcuts } from './hooks/useShortcuts'
import { useBrowserStore } from './state/browserStore'

export function App() {
  const navigate = useBrowserStore((s) => s.navigate)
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
        <span className="spacer" />
        <button disabled>Export…</button>
      </header>

      <div className="upper">
        <FileBrowser />

        <Player />
      </div>

      <Timeline />
    </div>
  )
}
