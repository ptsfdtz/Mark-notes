import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { LuFileText, LuNotebookPen, LuPin, LuPlus, LuSearch, LuTrash2, LuX } from 'react-icons/lu'
import { newNote, noteTitle, visibleNotes, type Note } from '@shared/notes'
import { createSaveQueue, type SaveState } from './saveQueue'
import { NoteEditor } from './components/NoteEditor'

function App(): JSX.Element {
  const [notes, setNotes] = useState<Note[]>([])
  const [ready, setReady] = useState(false)
  const [loadError, setLoadError] = useState('')
  const [save, setSave] = useState<SaveState>({ phase: 'saved' })
  const [selected, setSelected] = useState<string | null>(null)
  const [created, setCreated] = useState<string | null>(null)
  const [trash, setTrash] = useState(false)
  const [query, setQuery] = useState('')
  const search = useRef<HTMLInputElement>(null)
  const queue = useRef<ReturnType<typeof createSaveQueue> | null>(null)

  useEffect(() => {
    let live = true
    const api = window.notes
    if (!api) {
      setLoadError('无法连接本地笔记库，请在桌面应用中打开。')
      return
    }
    void api
      .load()
      .then((library) => {
        if (!live) return
        queue.current = createSaveQueue(api, library, setSave)
        setNotes(library.notes)
        setReady(true)
      })
      .catch((error) => {
        if (live) setLoadError(String(error))
      })
    const detach = api.onCloseRequested(() => {
      void queue.current?.flush().then((success) => {
        if (success) window.close()
      })
    })
    return (): void => {
      live = false
      detach()
      queue.current?.dispose()
    }
  }, [])

  const change = useCallback((next: Note[]) => {
    setNotes(next)
    queue.current?.change(next)
  }, [])

  const add = useCallback(() => {
    if (!ready) return
    const note = newNote()
    change([note, ...notes])
    setQuery('')
    setTrash(false)
    setSelected(note.id)
    setCreated(note.id)
  }, [ready, notes, change])

  useEffect(() => {
    const shortcut = (event: KeyboardEvent): void => {
      if ((!event.ctrlKey && !event.metaKey) || event.altKey || event.isComposing) return
      const key = event.key.toLowerCase()
      if (!['s', 'n', 'f'].includes(key)) return
      event.preventDefault()
      if (key === 's') void queue.current?.flush()
      if (key === 'n' && !event.repeat) add()
      if (key === 'f') search.current?.select()
    }
    window.addEventListener('keydown', shortcut)
    return (): void => window.removeEventListener('keydown', shortcut)
  }, [add])

  const list = useMemo(() => visibleNotes(notes, query, trash), [notes, query, trash])
  const active = list.find((note) => note.id === selected) ?? list[0]
  const trashCount = notes.filter((note) => note.trashed).length

  function edit(patch: Partial<Note>): void {
    if (!active) return
    const updated = { ...active, ...patch, updatedAt: Date.now() }
    change(notes.map((note) => (note.id === active.id ? updated : note)))
    setSelected(active.id)
    if (query && !visibleNotes([updated], query, trash).length) setQuery('')
  }

  function showFolder(deleted: boolean): void {
    setSelected(null)
    setCreated(null)
    setQuery('')
    setTrash(deleted)
  }

  function moveNote(): void {
    if (!active) return
    edit({ trashed: !trash })
    if (trash) {
      showFolder(false)
      setSelected(active.id)
    } else {
      setSelected(null)
    }
    void queue.current?.flush()
  }

  if (loadError)
    return (
      <main className="empty">
        <h1>暂时无法打开笔记库</h1>
        <p role="alert">{loadError}</p>
        <button className="primary" onClick={() => window.location.reload()}>
          重新读取
        </button>
      </main>
    )
  if (!ready)
    return (
      <main className="empty" role="status">
        正在读取本地笔记…
      </main>
    )

  return (
    <div className="shell">
      {save.phase === 'failed' && (
        <div className="error-banner" role="alert">
          <span>未能保存。{save.error}</span>
          <button onClick={() => void queue.current?.flush()}>重试</button>
          <button
            onClick={() => {
              if (window.confirm('放弃尚未保存的修改并重新加载？')) {
                queue.current?.dispose()
                window.notes.markDirty(false)
                window.location.reload()
              }
            }}
          >
            放弃修改
          </button>
        </div>
      )}
      <aside>
        <header className="brand">
          <LuNotebookPen /> Mark Notes
          <button
            className="primary add"
            onClick={add}
            title="新建笔记 (Ctrl + N)"
            aria-label="新建笔记"
          >
            <LuPlus />
          </button>
        </header>
        <div className="search">
          <LuSearch />
          <input
            ref={search}
            value={query}
            aria-label="搜索笔记"
            placeholder="搜索标题和正文"
            onChange={(event) => {
              setQuery(event.target.value)
              setSelected(null)
              setCreated(null)
            }}
          />
          {query && (
            <button className="tool" aria-label="清空搜索" onClick={() => setQuery('')}>
              <LuX />
            </button>
          )}
        </div>
        <nav aria-label="笔记分类">
          <button aria-pressed={!trash} onClick={() => showFolder(false)}>
            <LuFileText />
            全部笔记 <span>{notes.length - trashCount}</span>
          </button>
          <button aria-pressed={trash} onClick={() => showFolder(true)}>
            <LuTrash2 />
            回收站 <span>{trashCount}</span>
          </button>
        </nav>
        <div className="note-list">
          {list.map((note) => (
            <button
              key={note.id}
              className="note-entry"
              aria-pressed={active?.id === note.id}
              onClick={() => {
                setSelected(note.id)
                setCreated(null)
              }}
            >
              <strong>
                {note.pinned && !trash && <LuPin />}
                {noteTitle(note)}
              </strong>
              <span>{note.body.trim().slice(0, 100) || '暂无正文'}</span>
              <time>
                {new Date(note.updatedAt).toLocaleString('zh-CN', {
                  dateStyle: 'short',
                  timeStyle: 'short'
                })}
              </time>
            </button>
          ))}
          {!list.length && (
            <p className="no-results">
              {query ? '没有匹配的笔记' : trash ? '回收站为空' : '还没有笔记'}
            </p>
          )}
        </div>
      </aside>
      {active ? (
        <NoteEditor
          key={active.id}
          note={active}
          save={save}
          onEdit={edit}
          onTrash={moveNote}
          focusTitle={created === active.id}
          onSave={() => void queue.current?.flush()}
        />
      ) : (
        <main className="empty">
          <div className="empty-icon">{trash ? <LuTrash2 /> : <LuNotebookPen />}</div>
          <h1>{query ? '未找到笔记' : trash ? '回收站为空' : '写下第一条笔记'}</h1>
          <p>
            {query
              ? '试试更短的关键词。'
              : trash
                ? '移到这里的笔记可以随时恢复。'
                : '笔记自动保存在这台电脑上。'}
          </p>
          {query ? (
            <button className="primary" onClick={() => setQuery('')}>
              清空搜索条件
            </button>
          ) : (
            !trash && (
              <button className="primary" onClick={add}>
                <LuPlus />
                新建笔记
              </button>
            )
          )}
        </main>
      )}
    </div>
  )
}

export default App
