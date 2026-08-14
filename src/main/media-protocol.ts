import { realpath } from 'node:fs/promises'
import { relative, isAbsolute, sep } from 'node:path'
import { pathToFileURL } from 'node:url'
import { net, protocol } from 'electron'

export const MEDIA_SCHEME = 'media'

/**
 * Directories the renderer is allowed to read through `media://`.
 *
 * The renderer never sees `file://`. Without this allowlist a bug (or an
 * injected script) in the renderer could stream any file on disk to a
 * `<video>` element, so grants are added only as the user actually opens
 * folders.
 */
const grantedRoots = new Set<string>()

export function grantRoot(dirPath: string): void {
  grantedRoots.add(dirPath)
}

/** Register the scheme's privileges. Must run before `app.whenReady()`. */
export function registerMediaScheme(): void {
  protocol.registerSchemesAsPrivileged([
    {
      scheme: MEDIA_SCHEME,
      privileges: {
        standard: true,
        secure: true,
        supportFetchAPI: true,
        // Range requests — without this, seeking in <video> does not work.
        stream: true,
      },
    },
  ])
}

/** Build the URL the renderer uses to reference a local file. */
export function mediaUrl(absPath: string): string {
  return `${MEDIA_SCHEME}://local/?p=${encodeURIComponent(absPath)}`
}

function isInsideGrantedRoot(resolved: string): boolean {
  for (const root of grantedRoots) {
    const rel = relative(root, resolved)
    if (rel === '') return true
    if (!rel.startsWith('..' + sep) && rel !== '..' && !isAbsolute(rel)) {
      return true
    }
  }
  return false
}

/** Install the handler. Must run after `app.whenReady()`. */
export function registerMediaProtocol(): void {
  protocol.handle(MEDIA_SCHEME, async (request) => {
    const requested = new URL(request.url).searchParams.get('p')
    if (!requested) return new Response('missing p', { status: 400 })

    let resolved: string
    try {
      // realpath first: otherwise `..` segments or a symlink could escape.
      resolved = await realpath(requested)
    } catch {
      return new Response('not found', { status: 404 })
    }

    if (!isInsideGrantedRoot(resolved)) {
      return new Response('forbidden', { status: 403 })
    }

    // net.fetch on a file URL gives us range-request handling for free.
    return net.fetch(pathToFileURL(resolved).toString(), {
      headers: request.headers,
      bypassCustomProtocolHandlers: true,
    })
  })
}
