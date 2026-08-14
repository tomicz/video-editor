import { contextBridge, ipcRenderer } from 'electron'
import { IPC, type RendererApi } from '@shared/ipc-contract'
import type { Clip, ExportProgress, ExportSettings } from '@shared/types'

/**
 * The only path from renderer to the filesystem. Every method is a thin
 * forwarder — no logic here, so there is nothing to audit but the surface.
 */
const api: RendererApi = {
  initialDirectory: () => ipcRenderer.invoke(IPC.initialDirectory),
  pickFolder: () => ipcRenderer.invoke(IPC.pickFolder),
  listDirectory: (dirPath: string) =>
    ipcRenderer.invoke(IPC.listDirectory, dirPath),
  probe: (filePath: string) => ipcRenderer.invoke(IPC.probe, filePath),
  thumbnail: (filePath: string) => ipcRenderer.invoke(IPC.thumbnail, filePath),
  saveProject: (project, defaultName) =>
    ipcRenderer.invoke(IPC.saveProject, project, defaultName),
  openProject: () => ipcRenderer.invoke(IPC.openProject),
  pickOutputFile: (defaultName: string) =>
    ipcRenderer.invoke(IPC.pickOutputFile, defaultName),
  startExport: (clips: Clip[], settings: ExportSettings) =>
    ipcRenderer.invoke(IPC.startExport, clips, settings),
  cancelExport: () => ipcRenderer.invoke(IPC.cancelExport),
  onExportProgress: (handler: (p: ExportProgress) => void) => {
    const listener = (_e: unknown, payload: ExportProgress) => handler(payload)
    ipcRenderer.on(IPC.exportProgress, listener)
    return () => {
      ipcRenderer.off(IPC.exportProgress, listener)
    }
  },
}

contextBridge.exposeInMainWorld('api', api)
