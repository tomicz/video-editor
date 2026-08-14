import { spawn, type ChildProcess } from 'node:child_process'
import type { WebContents } from 'electron'
import { IPC } from '@shared/ipc-contract'
import {
  buildExportArgs,
  exportDuration,
  parseProgress,
  type ExportSegment,
} from '@shared/export-args'
import type { Clip, ExportProgress, ExportSettings } from '@shared/types'
import { ffmpegPath } from './ffmpeg'
import { probe } from './probe'

let running: ChildProcess | null = null

export function cancelExport(): void {
  running?.kill('SIGKILL')
  running = null
}

export async function startExport(
  sender: WebContents,
  clips: Clip[],
  settings: ExportSettings,
): Promise<void> {
  if (running) throw new Error('An export is already running')
  if (clips.length === 0) throw new Error('Nothing to export')

  const send = (payload: ExportProgress) => {
    if (!sender.isDestroyed()) sender.send(IPC.exportProgress, payload)
  }

  // Whether a source carries audio decides whether its segment needs silence
  // generated, so this has to be known before the graph is built.
  const segments: ExportSegment[] = []
  for (const clip of clips) {
    const info = await probe(clip.sourcePath)
    segments.push({
      sourcePath: clip.sourcePath,
      in: clip.in,
      out: clip.out,
      hasAudio: info.hasAudio,
    })
  }

  const total = exportDuration(segments)
  const args = buildExportArgs(segments, settings)

  await new Promise<void>((resolve) => {
    const child = spawn(ffmpegPath(), args, { stdio: ['ignore', 'pipe', 'pipe'] })
    running = child

    child.stdout.setEncoding('utf8')
    child.stdout.on('data', (chunk: string) => {
      const seconds = parseProgress(chunk)
      if (seconds === null) return
      send({
        state: 'running',
        seconds,
        total,
        fraction: total > 0 ? Math.min(1, seconds / total) : 0,
      })
    })

    // ffmpeg runs with -v error, so anything here is worth reporting. Keep
    // only the tail: a failure repeats itself and the dialog has finite room.
    let stderr = ''
    child.stderr.setEncoding('utf8')
    child.stderr.on('data', (chunk: string) => {
      stderr = (stderr + chunk).slice(-4000)
    })

    child.on('error', (err) => {
      running = null
      send({ state: 'error', message: err.message })
      resolve()
    })

    child.on('close', (code, signal) => {
      running = null
      if (signal) {
        send({ state: 'error', message: 'Export cancelled' })
      } else if (code === 0) {
        send({ state: 'done', outputPath: settings.outputPath })
      } else {
        send({
          state: 'error',
          message: stderr.trim() || `ffmpeg exited with code ${code}`,
        })
      }
      resolve()
    })
  })
}
