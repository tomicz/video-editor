import { useEffect, useState } from 'react'
import { timecode } from '@/lib/format'
import { basename, stem } from '@/lib/path'
import { totalDuration } from '@/lib/sequence'
import { useProjectStore } from '@/state/projectStore'
import type { ExportProgress } from '@shared/types'

/** Sensible output shapes; the default follows the first clip's source. */
const PRESETS = [
  { label: '1080p', width: 1920, height: 1080, bitrate: 10_000_000 },
  { label: '720p', width: 1280, height: 720, bitrate: 5_000_000 },
  { label: '4K', width: 3840, height: 2160, bitrate: 40_000_000 },
  { label: 'Vertical 1080', width: 1080, height: 1920, bitrate: 10_000_000 },
] as const

export function ExportDialog({ onClose }: { onClose: () => void }) {
  const clips = useProjectStore((s) => s.clips)
  const media = useProjectStore((s) => s.media)

  const first = clips[0]
  const firstInfo = first ? media[first.sourcePath] : undefined
  // Match the source shape by default: exporting a vertical timeline into a
  // 16:9 frame would pillarbox everything for no reason.
  const defaultPreset =
    firstInfo && firstInfo.height > firstInfo.width ? PRESETS[3] : PRESETS[0]

  const [preset, setPreset] = useState<(typeof PRESETS)[number]>(defaultPreset)
  const [fps, setFps] = useState(Math.round(firstInfo?.fps ?? 30))
  const [progress, setProgress] = useState<ExportProgress | null>(null)
  const [busy, setBusy] = useState(false)

  const duration = totalDuration(clips)

  useEffect(() => window.api.onExportProgress(setProgress), [])

  const run = async () => {
    const suggested = first ? `${stem(first.sourcePath)}-edit.mp4` : 'export.mp4'
    const outputPath = await window.api.pickOutputFile(suggested)
    if (!outputPath) return

    setProgress(null)
    setBusy(true)
    try {
      await window.api.startExport(clips, {
        outputPath,
        width: preset.width,
        height: preset.height,
        fps,
        videoBitrate: preset.bitrate,
      })
    } catch (err) {
      setProgress({ state: 'error', message: (err as Error).message })
    } finally {
      setBusy(false)
    }
  }

  const done = progress?.state === 'done'
  const failed = progress?.state === 'error'

  return (
    <div className="modal-backdrop" onClick={() => !busy && onClose()}>
      <div
        className="modal"
        onClick={(e) => e.stopPropagation()}
        data-testid="export-dialog"
      >
        <h2>Export</h2>

        <div className="field">
          <label>Sequence</label>
          <span className="value">
            {clips.length} clip{clips.length === 1 ? '' : 's'} ·{' '}
            {timecode(duration, false)}
          </span>
        </div>

        <div className="field">
          <label>Size</label>
          <div className="choices">
            {PRESETS.map((p) => (
              <button
                key={p.label}
                className={`mini${p === preset ? ' on' : ''}`}
                disabled={busy}
                onClick={() => setPreset(p)}
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>

        <div className="field">
          <label>Frame rate</label>
          <div className="choices">
            {[24, 25, 30, 60].map((f) => (
              <button
                key={f}
                className={`mini${f === fps ? ' on' : ''}`}
                disabled={busy}
                onClick={() => setFps(f)}
              >
                {f}
              </button>
            ))}
          </div>
        </div>

        <p className="note">
          Re-encoded to {preset.width}×{preset.height} at {fps} fps so every cut
          lands exactly where the preview showed it.
        </p>

        {progress?.state === 'running' && (
          <div className="progress" data-testid="export-progress">
            <div className="bar">
              <div
                className="fill"
                style={{ width: `${Math.round(progress.fraction * 100)}%` }}
              />
            </div>
            <span className="progress-label">
              {timecode(progress.seconds, false)} / {timecode(progress.total, false)}
            </span>
          </div>
        )}

        {done && (
          <p className="result ok" data-testid="export-done">
            Wrote {basename(progress.outputPath)}
          </p>
        )}

        {failed && (
          <p className="result bad" data-testid="export-error">
            {progress.message}
          </p>
        )}

        <div className="modal-actions">
          {busy ? (
            <button onClick={() => void window.api.cancelExport()}>Cancel</button>
          ) : (
            <button onClick={onClose}>{done ? 'Done' : 'Close'}</button>
          )}
          <button
            className="primary"
            onClick={() => void run()}
            disabled={busy || clips.length === 0}
            data-testid="export-start"
          >
            {busy ? 'Exporting…' : 'Export…'}
          </button>
        </div>
      </div>
    </div>
  )
}
