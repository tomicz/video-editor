/**
 * Path helpers for the renderer, which has no access to `node:path`.
 * Paths here are always absolute POSIX paths handed over by the main process.
 */

export function basename(p: string): string {
  const trimmed = p.endsWith('/') ? p.slice(0, -1) : p
  const i = trimmed.lastIndexOf('/')
  return i === -1 ? trimmed : trimmed.slice(i + 1)
}

/** Filename without its extension. */
export function stem(p: string): string {
  const name = basename(p)
  const i = name.lastIndexOf('.')
  return i <= 0 ? name : name.slice(0, i)
}
