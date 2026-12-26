import { contextBridge, ipcRenderer } from 'electron'
import type { NotesAPI } from '../shared/notes'

const notes: NotesAPI = {
  load: () => ipcRenderer.invoke('notes:load'),
  save: (library) => ipcRenderer.invoke('notes:save', library),
  markDirty: (dirty) => ipcRenderer.send('notes:dirty', dirty),
  onCloseRequested: (callback) => {
    const listener = (): void => callback()
    ipcRenderer.on('notes:close-requested', listener)
    return () => {
      ipcRenderer.off('notes:close-requested', listener)
    }
  }
}
contextBridge.exposeInMainWorld('notes', notes)
