import type { ExportSettings } from './types'

export type ExportSegment = {
  sourcePath: string
  /** Seconds into the source. */
  in: number
  out: number
  hasAudio: boolean
}

export const AUDIO_RATE = 48_000

const secs = (n: number) => n.toFixed(6)

/**
 * Build the whole ffmpeg command line for an export.
 *
 * Kept pure and away from Electron so the graph can be unit-tested — the
 * filter string is the part most likely to be subtly wrong, and the failure
 * mode is a broken file rather than an exception.
 *
 * Two things the graph must get right:
 *
 *  - Every segment is normalised to the same resolution, frame rate, pixel
 *    aspect and sample rate *before* concat. concat refuses inputs that do not
 *    already agree.
 *  - Segments whose source has no audio get a generated silent track. concat
 *    matches streams by position, so one segment missing audio would shift
 *    every later segment's audio onto the wrong video.
 */
export function buildExportArgs(
  segments: ExportSegment[],
  settings: ExportSettings,
): string[] {
  if (segments.length === 0) throw new Error('Nothing to export')

  const { width, height, fps, videoBitrate, outputPath } = settings
  const inputs: string[] = []
  const graph: string[] = []

  segments.forEach((segment, i) => {
    const duration = segment.out - segment.in

    // Seeking on the *input* means ffmpeg does not decode from the start of
    // the file just to reach a late in-point. It stays frame accurate: when
    // transcoding, ffmpeg decodes and discards from the preceding keyframe.
    inputs.push(
      '-ss', secs(segment.in),
      '-t', secs(duration),
      '-i', segment.sourcePath,
    )

    graph.push(
      [
        `[${i}:v]setpts=PTS-STARTPTS`,
        // Fit inside the frame, then pillar/letterbox the remainder.
        `scale=${width}:${height}:force_original_aspect_ratio=decrease`,
        `pad=${width}:${height}:(ow-iw)/2:(oh-ih)/2`,
        `setsar=1`,
        `fps=${fps}`,
      ].join(',') + `[v${i}]`,
    )

    graph.push(
      segment.hasAudio
        ? `[${i}:a]asetpts=PTS-STARTPTS,aresample=${AUDIO_RATE},aformat=channel_layouts=stereo[a${i}]`
        : `anullsrc=channel_layout=stereo:sample_rate=${AUDIO_RATE}:d=${secs(duration)}[a${i}]`,
    )
  })

  const concatInputs = segments
    .map((_, i) => `[v${i}][a${i}]`)
    .join('')
  graph.push(`${concatInputs}concat=n=${segments.length}:v=1:a=1[vout][aout]`)

  return [
    '-hide_banner',
    '-v', 'error',
    '-y',
    ...inputs,
    '-filter_complex', graph.join(';'),
    '-map', '[vout]',
    '-map', '[aout]',
    '-c:v', 'h264_videotoolbox',
    '-b:v', String(videoBitrate),
    '-pix_fmt', 'yuv420p',
    '-c:a', 'aac',
    '-b:a', '192k',
    '-ar', String(AUDIO_RATE),
    // Lets a player start before the whole file has downloaded/loaded.
    '-movflags', '+faststart',
    // Machine-readable progress on stdout; stderr stays for real errors.
    '-progress', 'pipe:1',
    '-nostats',
    outputPath,
  ]
}

/** Total output length, which is what progress is measured against. */
export function exportDuration(segments: ExportSegment[]): number {
  return segments.reduce((total, s) => total + (s.out - s.in), 0)
}

/**
 * Pull the elapsed output time out of an `-progress` block.
 * Returns null for chunks that carry no timing line.
 */
export function parseProgress(chunk: string): number | null {
  let seconds: number | null = null
  for (const line of chunk.split('\n')) {
    const [key, value] = line.split('=')
    if (key === 'out_time_us' || key === 'out_time_ms') {
      // Despite the name, out_time_ms is microseconds in ffmpeg's output.
      const n = Number(value)
      if (Number.isFinite(n) && n >= 0) seconds = n / 1_000_000
    }
  }
  return seconds
}
