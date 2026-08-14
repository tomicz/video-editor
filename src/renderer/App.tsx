export function App() {
  return (
    <div className="app">
      <header className="titlebar">
        <span className="title">Video Editor</span>
        <span className="spacer" />
        <button disabled>Export…</button>
      </header>

      <div className="upper">
        <section className="pane browser">
          <div className="pane-header">Files</div>
          <div className="placeholder">No folder open</div>
        </section>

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
