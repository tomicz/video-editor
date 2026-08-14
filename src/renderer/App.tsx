import { useEffect } from 'react'
import { FileBrowser } from './components/FileBrowser'
import { useBrowserStore } from './state/browserStore'

export function App() {
  const navigate = useBrowserStore((s) => s.navigate)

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

        <section className="pane stage">
          <div className="pane-header">Preview</div>
          <div className="placeholder">Nothing loaded</div>
        </section>
      </div>

      <section className="pane timeline-pane">
        <div className="pane-header">Timeline</div>
        <div className="placeholder">Timeline is empty</div>
      </section>
    </div>
  )
}
