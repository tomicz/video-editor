import { basename } from '@/lib/path'
import { dimensions, fileSize, timecode } from '@/lib/format'
import { useBrowserStore } from '@/state/browserStore'
import { useThumbStore } from '@/state/thumbStore'
import { useProjectStore } from '@/state/projectStore'
import type { DirEntry } from '@shared/types'

export function FileBrowser() {
  const { listing, loading, error, selectedPath, openFolder, navigate, select } =
    useBrowserStore()

  return (
    <section className="pane browser">
      <div className="pane-header">
        <span>Files</span>
        <span className="spacer" />
        <button className="mini" onClick={() => void openFolder()}>
          Open…
        </button>
      </div>

      {listing && (
        <div className="crumb" title={listing.path}>
          <button
            className="mini"
            disabled={!listing.parent}
            onClick={() => listing.parent && void navigate(listing.parent)}
          >
            ↑
          </button>
          <span className="crumb-path">{basename(listing.path)}</span>
        </div>
      )}

      {error && <div className="placeholder error">{error}</div>}

      {!listing && !error && (
        <div className="placeholder">
          <div className="empty">
            <p>No folder open</p>
            <button onClick={() => void openFolder()}>Open a folder…</button>
          </div>
        </div>
      )}

      {listing && (
        <ul className="file-list">
          {listing.entries.map((entry) =>
            entry.isDirectory ? (
              <FolderRow
                key={entry.path}
                entry={entry}
                onOpen={() => void navigate(entry.path)}
              />
            ) : (
              <FileRow
                key={entry.path}
                entry={entry}
                selected={entry.path === selectedPath}
                onSelect={() => select(entry.path)}
              />
            ),
          )}
          {listing.entries.length === 0 && (
            <li className="file-row empty-note">No videos here</li>
          )}
        </ul>
      )}

      {loading && <div className="loading-bar" />}
    </section>
  )
}

function FolderRow({ entry, onOpen }: { entry: DirEntry; onOpen: () => void }) {
  return (
    <li className="file-row folder" onDoubleClick={onOpen}>
      <span className="folder-icon">▸</span>
      <span className="file-name">{entry.name}</span>
    </li>
  )
}

function FileRow({
  entry,
  selected,
  onSelect,
}: {
  entry: DirEntry
  selected: boolean
  onSelect: () => void
}) {
  const info = useBrowserStore((s) => s.media[entry.path])
  const thumb = useThumbStore((s) => s.thumbs[entry.path])
  const append = useProjectStore((s) => s.append)

  return (
    <li
      className={`file-row video${selected ? ' selected' : ''}`}
      onClick={onSelect}
      onDoubleClick={() => info && append(info)}
      title={`${entry.path}\n\nDouble-click to add to the timeline`}
    >
      <div className="thumb">
        {thumb ? <img src={thumb} alt="" draggable={false} /> : <div className="thumb-empty" />}
        {info && <span className="thumb-dur">{timecode(info.duration, false)}</span>}
      </div>
      <div className="file-meta">
        <span className="file-name">{entry.name}</span>
        <span className="file-sub">
          {info
            ? `${dimensions(info.width, info.height, info.fps)} · ${fileSize(info.size)}`
            : 'reading…'}
        </span>
      </div>
    </li>
  )
}
