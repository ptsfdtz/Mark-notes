import {
  existsSync,
  fsyncSync,
  openSync,
  readFileSync,
  closeSync,
  renameSync,
  rmSync,
  writeFileSync
} from 'node:fs'
import { randomUUID } from 'node:crypto'
import type { Library } from '../../shared/notes'

function validateLibrary(value: unknown): asserts value is Library {
  const candidate = value as Partial<Library> | null
  const ids = new Set<string>()
  if (
    !candidate ||
    candidate.version !== 1 ||
    !Number.isSafeInteger(candidate.revision) ||
    (candidate.revision ?? -1) < 0 ||
    !Array.isArray(candidate.notes)
  ) {
    throw new Error('笔记库格式无效，请先检查本地文件和备份。')
  }
  for (const note of candidate.notes) {
    if (
      !note ||
      typeof note.id !== 'string' ||
      !note.id ||
      ids.has(note.id) ||
      typeof note.title !== 'string' ||
      typeof note.body !== 'string' ||
      typeof note.trashed !== 'boolean' ||
      typeof note.pinned !== 'boolean' ||
      !Number.isSafeInteger(note.updatedAt) ||
      note.updatedAt < 0 ||
      note.updatedAt > 8640000000000000
    ) {
      throw new Error('笔记内容不完整，已停止写入。')
    }
    ids.add(note.id)
  }
}

// Stage in the same directory so a failed write cannot truncate a working copy.
function replaceFile(path: string, data: string): void {
  const temporary = path + '.' + randomUUID() + '.tmp'
  const fd = openSync(temporary, 'wx', 0o600)
  try {
    try {
      writeFileSync(fd, data, 'utf8')
      fsyncSync(fd)
    } finally {
      closeSync(fd)
    }
    renameSync(temporary, path)
  } catch (error) {
    rmSync(temporary, { force: true })
    throw error
  }
}

export function createNotebook(path: string): {
  load: () => Library
  save: (value: unknown) => number
} {
  const backup = path + '.bak'
  let lastRead: string | null | undefined
  let revision = 0

  function read(): string | null {
    try {
      return readFileSync(path, 'utf8')
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error
      if (existsSync(backup)) throw new Error('主文件丢失。请先检查 notes-v1.json.bak 备份。')
      return null
    }
  }

  return {
    load(): Library {
      const raw = read()
      let library: unknown
      try {
        library = raw === null ? { version: 1, revision: 0, notes: [] } : JSON.parse(raw)
      } catch {
        throw new Error('笔记库无法读取，已保留原文件。请检查 notes-v1.json.bak 备份。')
      }
      validateLibrary(library)
      lastRead = raw
      revision = library.revision
      return library
    },
    save(value: unknown): number {
      validateLibrary(value)
      if (lastRead === undefined || value.revision !== revision || lastRead !== read()) {
        throw new Error('笔记库已变化。请先复制未保存内容，再重新打开应用。')
      }
      const next: Library = { version: 1, revision: revision + 1, notes: value.notes }
      const raw = JSON.stringify(next)
      if (lastRead !== null) replaceFile(backup, lastRead)
      replaceFile(path, raw)
      lastRead = raw
      revision = next.revision
      return revision
    }
  }
}
