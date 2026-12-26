import { useEffect, useRef } from 'react'
import { LuArchiveRestore, LuDownload, LuPin, LuPinOff, LuTrash2, LuSave } from 'react-icons/lu'
import { noteTitle, type Note } from '@shared/notes'
import type { SaveState } from '../saveQueue'

interface Props {
  note: Note
  save: SaveState
  onEdit: (patch: Partial<Note>) => void
  onTrash: () => void
  onSave: () => void
  focusTitle: boolean
}

const labels = { saved: '已保存', pending: '待保存', saving: '保存中…', failed: '未保存' }

function download(note: Note): void {
  const filename = noteTitle(note)
    .replace(/[\\/:*?"<>|]/g, '-')
    .slice(0, 100)
  const url = URL.createObjectURL(new Blob([note.body], { type: 'text/markdown;charset=utf-8' }))
  const a = document.createElement('a')
  a.href = url
  a.download = filename + '.md'
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function NoteEditor({
  note,
  save,
  onEdit,
  onTrash,
  onSave,
  focusTitle
}: Props): JSX.Element {
  const title = useRef<HTMLInputElement>(null)
  const body = useRef<HTMLTextAreaElement>(null)
  useEffect(() => {
    if (focusTitle) title.current?.focus()
  }, [focusTitle, note.id])
  const pinLabel = note.pinned ? '取消置顶' : '置顶'
  const time = new Date(note.updatedAt)
  return (
    <main className="editor">
      <div className="editor-tools">
        <span className="modified">
          {time.toLocaleString('zh-CN', { dateStyle: 'medium', timeStyle: 'short' })}
        </span>
        {!note.trashed && (
          <button
            className="tool"
            title={pinLabel}
            aria-label={pinLabel}
            aria-pressed={note.pinned}
            onClick={() => onEdit({ pinned: !note.pinned })}
          >
            {note.pinned ? <LuPinOff /> : <LuPin />}
          </button>
        )}
        <button
          className="tool"
          onClick={() => download(note)}
          title="导出 Markdown"
          aria-label="导出 Markdown"
        >
          <LuDownload />
        </button>
        {!note.trashed && (
          <button className="tool" title="保存 (Ctrl + S)" aria-label="保存" onClick={onSave}>
            <LuSave />
          </button>
        )}
        <span className="divider" />
        <button
          className={note.trashed ? 'restore' : 'tool remove'}
          onClick={onTrash}
          title={note.trashed ? '恢复笔记' : '移至回收站'}
          aria-label={note.trashed ? '恢复笔记' : '移至回收站'}
        >
          {note.trashed ? (
            <>
              <LuArchiveRestore />
              恢复笔记
            </>
          ) : (
            <LuTrash2 />
          )}
        </button>
      </div>
      <div className="document">
        <input
          className="note-title"
          ref={title}
          placeholder="无标题笔记"
          aria-label="标题"
          value={note.title}
          readOnly={note.trashed}
          onChange={(event) => onEdit({ title: event.target.value })}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && !event.nativeEvent.isComposing) body.current?.focus()
          }}
        />
        <textarea
          className="note-body"
          ref={body}
          aria-label="正文"
          placeholder="在这里写下想法…"
          spellCheck={false}
          value={note.body}
          readOnly={note.trashed}
          onChange={(event) => onEdit({ body: event.target.value })}
        />
      </div>
      <footer>
        <span className={'status ' + save.phase} role="status">
          {labels[save.phase]}
        </span>
        <span>{note.trashed ? '只读 · 恢复后可编辑' : '本地笔记'}</span>
        <span className="count">{Array.from(note.body).length.toLocaleString('zh-CN')} 字符</span>
      </footer>
    </main>
  )
}
