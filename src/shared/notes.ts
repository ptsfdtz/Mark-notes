export interface Note {
  id: string
  title: string
  body: string
  updatedAt: number
  trashed: boolean
  pinned: boolean
}

export interface Library {
  version: 1
  revision: number
  notes: Note[]
}

export interface NotesAPI {
  load: () => Promise<Library>
  save: (library: Library) => Promise<number>
  markDirty: (dirty: boolean) => void
  onCloseRequested: (callback: () => void) => () => void
}

export function newNote(): Note {
  return {
    id: crypto.randomUUID(),
    title: '',
    body: '',
    updatedAt: Date.now(),
    trashed: false,
    pinned: false
  }
}

export function noteTitle(note: Note): string {
  return note.title.trim() || note.body.trim().split('\n', 1)[0].slice(0, 48) || '无标题笔记'
}

export function visibleNotes(notes: Note[], query: string, trash: boolean): Note[] {
  const needle = query.trim().toLowerCase()
  return notes
    .filter(
      (note) =>
        note.trashed === trash &&
        (!needle ||
          noteTitle(note).toLowerCase().includes(needle) ||
          note.body.toLowerCase().includes(needle))
    )
    .sort(
      (left, right) =>
        (!trash && Number(right.pinned) - Number(left.pinned)) || right.updatedAt - left.updatedAt
    )
}
