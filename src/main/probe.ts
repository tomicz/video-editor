import { basename } from 'node:path'
import { stat } from 'node:fs/promises'
import { ffprobePath, run } from './ffmpeg'
import type { MediaInfo } from '@shared/types'

type ProbeStream = {
  codec_type?: string
  codec_name?: string
  width?: number
  height?: number
  avg_frame_rate?: string
  r_frame_rate?: string
  duration?: string
}

type ProbeOutput = {
  streams?: ProbeStream[]
  format?: { duration?: string }
}

/** ffprobe reports frame rates as the rational string "30000/1001". */
function parseRate(rate: string | undefined): number {
  if (!rate) return 0
  const [num, den] = rate.split('/')
  const n = Number(num)
  const d = den === undefined ? 1 : Number(den)
  if (!Number.isFinite(n) || !Number.isFinite(d) || d === 0) return 0
  return n / d
}

const cache = new Map<string, { mtimeMs: number; info: MediaInfo }>()

/**
 * Read the facts we need about a media file. Cached per path+mtime, because the
 * file browser probes every visible file and ffprobe costs ~30ms a pop.
 */
export async function probe(filePath: string): Promise<MediaInfo> {
  const stats = await stat(filePath)
  const hit = cache.get(filePath)
  if (hit && hit.mtimeMs === stats.mtimeMs) return hit.info

  const stdout = await run(ffprobePath(), [
    '-v',
    'error',
    '-print_format',
    'json',
    '-show_format',
    '-show_streams',
    filePath,
  ])

  const parsed = JSON.parse(stdout) as ProbeOutput
  const streams = parsed.streams ?? []
  const video = streams.find((s) => s.codec_type === 'video')
  if (!video) throw new Error(`No video stream in ${basename(filePath)}`)

  // Prefer the container duration: stream duration is missing in some formats.
  const duration =
    Number(parsed.format?.duration) || Number(video.duration) || 0
  if (!duration) throw new Error(`Could not determine duration of ${basename(filePath)}`)

  const info: MediaInfo = {
    path: filePath,
    name: basename(filePath),
    duration,
    width: video.width ?? 0,
    height: video.height ?? 0,
    fps: parseRate(video.avg_frame_rate) || parseRate(video.r_frame_rate) || 30,
    vcodec: video.codec_name ?? 'unknown',
    hasAudio: streams.some((s) => s.codec_type === 'audio'),
    size: stats.size,
  }

  cache.set(filePath, { mtimeMs: stats.mtimeMs, info })
  return info
}
