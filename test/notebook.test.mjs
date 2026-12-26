import assert from 'node:assert/strict'
import test from 'node:test'
import { mkdtempSync, readFileSync, writeFileSync, rmSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { createNotebook } from '../src/main/lib/notebook.ts'
import { newNote, noteTitle, visibleNotes } from '../src/shared/notes.ts'
import { createSaveQueue } from '../src/renderer/src/saveQueue.ts'

function fixture(t) {
  const root = mkdtempSync(join(tmpdir(), 'mark-notes-test-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  const path = join(root, 'notes-v1.json')
  return { root, path, db: createNotebook(path) }
}

test('new library, edit, reopen, previous backup and restore from trash', (t) => {
  const { root, path, db } = fixture(t)
  const initial = db.load()
  const note = { ...newNote(), title: '笔记 📒', body: 'line 1\nline 2' }
  assert.deepEqual(initial, { version: 1, revision: 0, notes: [] })
  const revision = db.save({ ...initial, notes: [note] })
  assert.equal(revision, 1)
  const reopened = createNotebook(path)
  const restored = reopened.load()
  assert.deepEqual(restored.notes, [note])
  const trashed = { ...note, trashed: true }
  reopened.save({ ...restored, notes: [trashed] })
  assert.deepEqual(JSON.parse(readFileSync(path + '.bak', 'utf8')), restored)
  const state = reopened.load()
  assert.deepEqual(visibleNotes(state.notes, '', false), [])
  assert.deepEqual(visibleNotes(state.notes, '', true), [trashed])
  reopened.save({ ...state, notes: [{ ...trashed, trashed: false }] })
  assert.deepEqual(db.load().notes, [note])
  assert.deepEqual(readdirSync(root).sort(), ['notes-v1.json', 'notes-v1.json.bak'])
})

test('malformed data, missing originals and duplicate IDs cannot replace a working copy', (t) => {
  const { path, db } = fixture(t)
  writeFileSync(path, 'invalid')
  assert.throws(() => db.load(), /无法读取/)
  assert.throws(() => db.save({ version: 1, revision: 0, notes: [] }))
  assert.equal(readFileSync(path, 'utf8'), 'invalid')
  writeFileSync(path, JSON.stringify({ version: 1, revision: 3, notes: [newNote()] }))
  const current = db.load()
  const old = readFileSync(path, 'utf8')
  for (const candidate of [
    { ...current, revision: 2 },
    { ...current, notes: [...current.notes, ...current.notes] },
    { ...current, notes: [{ ...newNote(), body: null }] }
  ]) {
    assert.throws(() => db.save(candidate))
    assert.equal(readFileSync(path, 'utf8'), old)
  }
  writeFileSync(path + '.bak', old)
  rmSync(path)
  assert.throws(() => db.load(), /主文件丢失/)
  assert.equal(readFileSync(path + '.bak', 'utf8'), old)
})

test('a stale window or an outside edit cannot silently overwrite another version', (t) => {
  const { path, db } = fixture(t)
  const second = createNotebook(path)
  const a = db.load(),
    b = second.load()
  const note = newNote()
  db.save({ ...a, notes: [note] })
  assert.throws(() => second.save({ ...b, notes: [newNote()] }), /已变化/)
  const state = db.load()
  writeFileSync(path, JSON.stringify({ ...state, notes: [{ ...note, title: 'outside' }] }))
  assert.throws(() => db.save(state), /已变化/)
  assert.equal(second.load().notes[0].title, 'outside')
})

test('pending edits flush once per revision, even when a previous save is slow', async () => {
  const saves = [],
    dirty = []
  const api = {
    save: (library) => new Promise((resolve) => saves.push({ library, resolve })),
    markDirty: (v) => dirty.push(v)
  }
  const queue = createSaveQueue(api, { version: 1, revision: 2, notes: [] }, () => {})
  const note = newNote()
  queue.change([note])
  const pending = queue.flush()
  queue.change([{ ...note, body: 'middle' }])
  queue.change([{ ...note, body: 'latest' }])
  const closing = queue.flush()
  assert.equal(saves.length, 1)
  assert.equal(saves[0].library.revision, 2)
  saves[0].resolve(3)
  await Promise.resolve()
  assert.equal(saves.length, 2)
  assert.equal(saves[1].library.notes[0].body, 'latest')
  assert.equal(saves[1].library.revision, 3)
  saves[1].resolve(4)
  assert.equal(await pending, true)
  assert.equal(await closing, true)
  assert.deepEqual(dirty, [true, false])
  queue.dispose()
})

test('a failed save keeps the latest draft dirty for retry', async () => {
  const dirty = [],
    statuses = [],
    writes = []
  let fail = true
  const queue = createSaveQueue(
    {
      save: async (library) => {
        writes.push(library)
        if (fail) throw new Error('disk full')
        return 1
      },
      markDirty: (v) => dirty.push(v)
    },
    { version: 1, revision: 0, notes: [] },
    (status) => statuses.push(status)
  )
  queue.change([{ ...newNote(), body: 'draft' }])
  assert.equal(await queue.flush(), false)
  assert.deepEqual(dirty, [true])
  assert.deepEqual(statuses.at(-1), { phase: 'failed', error: 'disk full' })
  fail = false
  assert.equal(await queue.flush(), true)
  assert.deepEqual(writes[0], writes[1])
  assert.deepEqual(dirty, [true, false])
  queue.dispose()
})

test('search is literal, case-insensitive, pinned-first and separate from trash', () => {
  const a = { ...newNote(), title: 'First', body: '项目 *[abc]', updatedAt: 3 }
  const b = { ...newNote(), title: 'ABC', pinned: true, updatedAt: 2 }
  const c = { ...newNote(), body: 'abc', trashed: true, updatedAt: 4 }
  assert.deepEqual(visibleNotes([a, b, c], 'Abc', false), [b, a])
  assert.deepEqual(visibleNotes([a, b, c], '*[', false), [a])
  assert.deepEqual(visibleNotes([a, b, c], 'abc', true), [c])
  assert.equal(noteTitle(c), 'abc')
  assert.equal(noteTitle(newNote()), '无标题笔记')
})
