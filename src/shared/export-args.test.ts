import { describe, expect, it } from 'vitest'
import {
  buildExportArgs,
  exportDuration,
  parseProgress,
  type ExportSegment,
} from './export-args'
import type { ExportSettings } from './types'

const settings: ExportSettings = {
  outputPath: '/out/final.mp4',
  width: 1920,
  height: 1080,
  fps: 30,
  videoBitrate: 8_000_000,
}

const segment = (over: Partial<ExportSegment> = {}): ExportSegment => ({
  sourcePath: '/v/a.mp4',
  in: 0,
  out: 5,
  hasAudio: true,
  ...over,
})

/** The graph is one `-filter_complex` argument; pull it back out to inspect. */
const graphOf = (args: string[]) => args[args.indexOf('-filter_complex') + 1]!

describe('buildExportArgs', () => {
  it('refuses an empty timeline', () => {
    expect(() => buildExportArgs([], settings)).toThrow(/nothing to export/i)
  })

  it('seeks on the input rather than decoding from the start', () => {
    const args = buildExportArgs([segment({ in: 42, out: 47 })], settings)
    const i = args.indexOf('-i')
    // -ss and -t must precede the -i they belong to.
    expect(args.slice(i - 4, i + 2)).toEqual([
      '-ss',
      '42.000000',
      '-t',
      '5.000000',
      '-i',
      '/v/a.mp4',
    ])
  })

  it('gives every segment its own input, even from one file', () => {
    const args = buildExportArgs(
      [segment({ in: 0, out: 2 }), segment({ in: 8, out: 9 })],
      settings,
    )
    expect(args.filter((a) => a === '-i')).toHaveLength(2)
    expect(args.filter((a) => a === '/v/a.mp4')).toHaveLength(2)
  })

  it('normalises each segment before concat', () => {
    const graph = graphOf(buildExportArgs([segment()], settings))
    expect(graph).toContain('scale=1920:1080:force_original_aspect_ratio=decrease')
    expect(graph).toContain('pad=1920:1080:(ow-iw)/2:(oh-ih)/2')
    expect(graph).toContain('setsar=1')
    expect(graph).toContain('fps=30')
  })

  it('concats every segment as one video and one audio stream', () => {
    const graph = graphOf(
      buildExportArgs([segment(), segment(), segment()], settings),
    )
    expect(graph).toContain('[v0][a0][v1][a1][v2][a2]concat=n=3:v=1:a=1[vout][aout]')
  })

  it('substitutes silence for a segment whose source has no audio', () => {
    const graph = graphOf(
      buildExportArgs([segment({ hasAudio: false, in: 1, out: 4 })], settings),
    )
    // Without this the stream count mismatches and concat fails outright.
    expect(graph).toContain('anullsrc=channel_layout=stereo:sample_rate=48000:d=3.000000[a0]')
    expect(graph).not.toContain('[0:a]')
  })

  it('keeps audio and video paired when only the middle clip is silent', () => {
    const graph = graphOf(
      buildExportArgs(
        [segment(), segment({ hasAudio: false }), segment()],
        settings,
      ),
    )
    expect(graph).toContain('[0:a]')
    expect(graph).toContain('anullsrc')
    expect(graph).toContain('[2:a]')
    expect(graph).toContain('concat=n=3:v=1:a=1')
  })

  it('honours the requested output settings', () => {
    const args = buildExportArgs([segment()], {
      ...settings,
      width: 1280,
      height: 720,
      fps: 25,
      videoBitrate: 4_000_000,
    })
    expect(graphOf(args)).toContain('scale=1280:720')
    expect(graphOf(args)).toContain('fps=25')
    expect(args[args.indexOf('-b:v') + 1]).toBe('4000000')
    expect(args.at(-1)).toBe('/out/final.mp4')
  })

  it('asks for machine-readable progress', () => {
    const args = buildExportArgs([segment()], settings)
    expect(args).toContain('-progress')
    expect(args[args.indexOf('-progress') + 1]).toBe('pipe:1')
  })
})

describe('exportDuration', () => {
  it('sums the segments', () => {
    expect(
      exportDuration([
        segment({ in: 0, out: 5 }),
        segment({ in: 10, out: 13 }),
      ]),
    ).toBe(8)
  })
})

describe('parseProgress', () => {
  it('reads out_time_us', () => {
    expect(parseProgress('frame=30\nout_time_us=1500000\nprogress=continue')).toBe(1.5)
  })

  it('reads out_time_ms, which ffmpeg also reports in microseconds', () => {
    expect(parseProgress('out_time_ms=2000000')).toBe(2)
  })

  it('takes the last value in a chunk holding several blocks', () => {
    expect(parseProgress('out_time_us=1000000\nprogress=continue\nout_time_us=3000000')).toBe(3)
  })

  it('returns null when a chunk has no timing line', () => {
    expect(parseProgress('bitrate=N/A\nspeed=1.2x')).toBeNull()
    expect(parseProgress('')).toBeNull()
  })

  it('ignores ffmpeg’s N/A placeholder', () => {
    expect(parseProgress('out_time_us=N/A')).toBeNull()
  })
})
