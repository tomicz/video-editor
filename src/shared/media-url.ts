export const MEDIA_SCHEME = 'media'

/**
 * URL the renderer uses to read a local file. The path travels as a query
 * parameter rather than in the URL path so that spaces, `#`, `?` and
 * non-ASCII filenames survive round-tripping untouched.
 */
export function mediaUrl(absPath: string): string {
  return `${MEDIA_SCHEME}://local/?p=${encodeURIComponent(absPath)}`
}
