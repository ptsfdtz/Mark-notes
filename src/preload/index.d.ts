import type { NotesAPI } from '../shared/notes'

declare global {
  interface Window {
    notes: NotesAPI
  }
}
