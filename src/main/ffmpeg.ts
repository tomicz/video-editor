import { execFile } from 'node:child_process'
import { existsSync } from 'node:fs'
import { promisify } from 'node:util'

const execFileAsync = promisify(execFile)

/**
 * Where to look for the binaries, in order:
 *   1. FFMPEG_PATH / FFPROBE_PATH env override
 *   2. a bundled static build (for a packaged app — not wired up yet)
 *   3. the usual install locations, then bare name on PATH
 *
 * Resolution is cached: the answer cannot change while the app is running,
 * and probing runs on every file the user browses.
 */
const COMMON_DIRS = ['/opt/homebrew/bin', '/usr/local/bin', '/usr/bin']

const cache = new Map<string, string>()

function resolveBinary(name: 'ffmpeg' | 'ffprobe'): string {
  const cached = cache.get(name)
  if (cached) return cached

  const override = process.env[`${name.toUpperCase()}_PATH`]
  const candidates = [
    ...(override ? [override] : []),
    ...COMMON_DIRS.map((dir) => `${dir}/${name}`),
  ]

  // Fall back to the bare name so PATH lookup still gets a chance.
  const found = candidates.find((p) => existsSync(p)) ?? name
  cache.set(name, found)
  return found
}

export const ffmpegPath = (): string => resolveBinary('ffmpeg')
export const ffprobePath = (): string => resolveBinary('ffprobe')

/** Run ffprobe/ffmpeg and return stdout. Rejects with stderr on failure. */
export async function run(
  bin: string,
  args: string[],
  { maxBuffer = 8 * 1024 * 1024 } = {},
): Promise<string> {
  try {
    const { stdout } = await execFileAsync(bin, args, { maxBuffer })
    return stdout
  } catch (err) {
    const e = err as { stderr?: string; message?: string }
    // ffmpeg's stderr says what actually went wrong; the exec message does not.
    throw new Error(e.stderr?.trim() || e.message || `${bin} failed`)
  }
}
