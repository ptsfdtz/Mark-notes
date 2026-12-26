import type { Library, Note, NotesAPI } from '@shared/notes'

export interface SaveState {
  phase: 'pending' | 'saving' | 'saved' | 'failed'
  error?: string
}

// Keep one write in flight. Switching notes or editing during an IPC request
// replaces only the pending snapshot, never the note that is being persisted.
export function createSaveQueue(
  api: Pick<NotesAPI, 'save' | 'markDirty'>,
  library: Library,
  report: (state: SaveState) => void
): {
  change: (notes: Note[]) => void
  flush: () => Promise<boolean>
  dispose: () => void
} {
  let revision = library.revision
  let saved = library.notes
  let latest = saved
  let timer: ReturnType<typeof setTimeout> | undefined
  let writing: Promise<boolean> | null = null

  async function persist(): Promise<boolean> {
    try {
      while (latest !== saved) {
        const snapshot = latest
        report({ phase: 'saving' })
        revision = await api.save({ version: 1, revision, notes: snapshot })
        saved = snapshot
      }
      api.markDirty(false)
      report({ phase: 'saved' })
      return true
    } catch (error) {
      report({ phase: 'failed', error: error instanceof Error ? error.message : String(error) })
      return false
    }
  }

  function flush(): Promise<boolean> {
    clearTimeout(timer)
    if (writing) return writing
    if (latest === saved) return Promise.resolve(true)
    writing = persist().finally(() => {
      writing = null
    })
    return writing
  }

  return {
    change(notes: Note[]): void {
      if (latest === saved) api.markDirty(true)
      latest = notes
      report({ phase: 'pending' })
      clearTimeout(timer)
      timer = setTimeout(() => void flush(), 550)
    },
    flush,
    dispose: (): void => clearTimeout(timer)
  }
}
