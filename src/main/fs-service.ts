import { readdir } from 'node:fs/promises'
import { dirname, extname, join, parse } from 'node:path'
import { dialog } from 'electron'
import { VIDEO_EXTENSIONS, type DirEntry, type DirListing } from '@shared/types'

const videoExts = new Set<string>(VIDEO_EXTENSIONS)

export async function pickFolder(): Promise<string | null> {
  const { canceled, filePaths } = await dialog.showOpenDialog({
    properties: ['openDirectory'],
    title: 'Open a folder of videos',
  })
  return canceled ? null : (filePaths[0] ?? null)
}

export async function pickOutputFile(
  defaultName: string,
): Promise<string | null> {
  const { canceled, filePath } = await dialog.showSaveDialog({
    title: 'Export video',
    defaultPath: defaultName,
    filters: [{ name: 'MP4 video', extensions: ['mp4'] }],
  })
  return canceled ? null : (filePath ?? null)
}

/**
 * List one directory: subfolders first, then video files, both alphabetical.
 * Non-video files are dropped — this is a media browser, not Finder.
 */
export async function listDirectory(dirPath: string): Promise<DirListing> {
  const dirents = await readdir(dirPath, { withFileTypes: true })

  const entries: DirEntry[] = []
  for (const d of dirents) {
    if (d.name.startsWith('.')) continue

    const isDirectory = d.isDirectory()
    const isVideo = !isDirectory && videoExts.has(extname(d.name).toLowerCase())
    if (!isDirectory && !isVideo) continue

    entries.push({
      name: d.name,
      path: join(dirPath, d.name),
      isDirectory,
      isVideo,
    })
  }

  entries.sort((a, b) => {
    if (a.isDirectory !== b.isDirectory) return a.isDirectory ? -1 : 1
    return a.name.localeCompare(b.name, undefined, { numeric: true })
  })

  // parse().root === dirPath means we are at the filesystem root.
  const parent = parse(dirPath).root === dirPath ? null : dirname(dirPath)

  return { path: dirPath, parent, entries }
}
