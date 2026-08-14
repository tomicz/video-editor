import { createHash } from 'node:crypto'
import { mkdir, stat } from 'node:fs/promises'
import { join } from 'node:path'
import { app } from 'electron'
import { ffmpegPath, run } from './ffmpeg'
import { grantRoot, mediaUrl } from './media-protocol'
import { probe } from './probe'

let cacheDir: string | null = null

async function ensureCacheDir(): Promise<string> {
  if (cacheDir) return cacheDir
  const dir = join(app.getPath('userData'), 'thumbs')
  await mkdir(dir, { recursive: true })
  grantRoot(dir)
  cacheDir = dir
  return dir
}

/**
 * Extract a single poster frame and return its `media://` URL.
 *
 * The key includes mtime and size so an edited file re-renders rather than
 * serving a stale frame. Returns null instead of throwing — a missing
 * thumbnail should degrade to a placeholder, never break the file list.
 */
export async function thumbnail(filePath: string): Promise<string | null> {
  try {
    const dir = await ensureCacheDir()
    const stats = await stat(filePath)
    const key = createHash('sha1')
      .update(`${filePath}:${stats.mtimeMs}:${stats.size}`)
      .digest('hex')
      .slice(0, 16)
    const out = join(dir, `${key}.jpg`)

    const cached = await stat(out).catch(() => null)
    if (cached?.isFile()) return mediaUrl(out)

    // Grab a frame 10% in — frame 0 is often black or a fade-in.
    const { duration } = await probe(filePath)
    const at = Math.min(duration * 0.1, 10)

    await run(ffmpegPath(), [
      '-v', 'error',
      // -ss before -i seeks by keyframe, which is what makes this fast.
      '-ss', at.toFixed(3),
      '-i', filePath,
      '-frames:v', '1',
      '-vf', 'scale=320:-2',
      '-q:v', '5',
      '-y', out,
    ])

    return mediaUrl(out)
  } catch {
    return null
  }
}
