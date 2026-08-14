import { existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { ipcMain } from 'electron'
import { IPC } from '@shared/ipc-contract'
import type { Clip, ExportSettings, Project } from '@shared/types'
import { cancelExport, startExport } from './export'
import { listDirectory, pickFolder, pickOutputFile } from './fs-service'
import { openProject, saveProject } from './project-file'
import { grantRoot } from './media-protocol'
import { probe } from './probe'
import { thumbnail } from './thumbnails'

/**
 * `--dir=/path/to/folder` or `VE_DIR=/path/to/folder` opens a folder at launch,
 * skipping the picker. Also how the e2e suite gets a folder open, since a
 * native dialog cannot be driven from a test.
 */
function initialDirectory(): string | null {
  const flag = process.argv.find((a) => a.startsWith('--dir='))
  const dir = flag ? flag.slice('--dir='.length) : process.env['VE_DIR']
  if (!dir) return null
  const resolved = resolve(dir)
  if (!existsSync(resolved)) return null
  grantRoot(resolved)
  return resolved
}

export function registerIpc(): void {
  ipcMain.handle(IPC.initialDirectory, () => initialDirectory())

  ipcMain.handle(IPC.pickFolder, async () => {
    const dir = await pickFolder()
    // Opening a folder is what grants media:// access to its contents.
    if (dir) grantRoot(dir)
    return dir
  })

  ipcMain.handle(IPC.listDirectory, async (_e, dirPath: string) => {
    const listing = await listDirectory(dirPath)
    grantRoot(listing.path)
    return listing
  })

  ipcMain.handle(IPC.probe, (_e, filePath: string) => probe(filePath))

  ipcMain.handle(IPC.thumbnail, (_e, filePath: string) => thumbnail(filePath))

  ipcMain.handle(
    IPC.saveProject,
    (_e, project: Project, defaultName: string) =>
      saveProject(project, defaultName),
  )

  ipcMain.handle(IPC.openProject, () => openProject())

  ipcMain.handle(IPC.pickOutputFile, (_e, defaultName: string) =>
    pickOutputFile(defaultName),
  )

  ipcMain.handle(
    IPC.startExport,
    (e, clips: Clip[], settings: ExportSettings) =>
      startExport(e.sender, clips, settings),
  )

  ipcMain.handle(IPC.cancelExport, () => cancelExport())
}
