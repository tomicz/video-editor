import { readFile, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'
import { dialog } from 'electron'
import type { Project } from '@shared/types'
import { grantRoot } from './media-protocol'

const FORMAT_VERSION = 1
const FILTERS = [{ name: 'Video Editor project', extensions: ['veproj'] }]

type ProjectFile = Project & { version: number }

export async function saveProject(
  project: Project,
  defaultName: string,
): Promise<string | null> {
  const { canceled, filePath } = await dialog.showSaveDialog({
    title: 'Save project',
    defaultPath: defaultName,
    filters: FILTERS,
  })
  if (canceled || !filePath) return null

  const payload: ProjectFile = { version: FORMAT_VERSION, ...project }
  await writeFile(filePath, JSON.stringify(payload, null, 2), 'utf8')
  return filePath
}

export async function openProject(): Promise<Project | null> {
  const { canceled, filePaths } = await dialog.showOpenDialog({
    title: 'Open project',
    properties: ['openFile'],
    filters: FILTERS,
  })
  const filePath = filePaths[0]
  if (canceled || !filePath) return null

  const parsed = JSON.parse(await readFile(filePath, 'utf8')) as ProjectFile
  if (parsed.version !== FORMAT_VERSION) {
    throw new Error(
      `Project was written by a different version (${parsed.version})`,
    )
  }
  if (!Array.isArray(parsed.clips)) throw new Error('Project file is malformed')

  // Sources referenced by a saved project were granted in whatever session
  // created it; re-grant their folders or the preview loads nothing.
  for (const clip of parsed.clips) grantRoot(dirname(clip.sourcePath))

  return { clips: parsed.clips, media: parsed.media ?? {} }
}
