import { Ellipsis } from 'lucide-react'
import { memo, useEffect, useRef, useState } from 'react'
import type { KeyboardEvent } from 'react'
import { CaptureThumb } from '../../picker/CaptureImage'
import { openViewer } from '../../picker/picker'
import { captureImageEntries } from '../../picker/types'
import { hasQuote } from '../../store/memoStore'
import type { MenuItem } from '../../ui'
import { IconButton, Menu, Notice } from '../../ui'
import { useClampOverflow } from '../../ui/useClampOverflow'
import type { PageMemo } from '../../types'
import { Highlight } from './Highlight'

export type NoteRowText = {
  openPage: string
  more: string
  menuOpen: string
  menuCopy: string
  menuEdit: string
  menuDelete: string
  menuViewImage: string
  imageMissing: string
  pagesLabel: (count: number) => string
  editLabel: string
  editHint: string
  editKeepTime: string
  editCancel: string
  editSave: string
  editError: string
  showMore: string
  showLess: string
}

export type NoteRowProps = {
  memo: PageMemo
  query: string
  /** Already formatted, e.g. "오후 2:14". */
  time: string
  text: NoteRowText
  editing: boolean
  onOpen: (memo: PageMemo) => void
  onCopy: (memo: PageMemo) => void
  onStartEdit: (memo: PageMemo) => void
  /** Whether the open editor holds text that differs from the saved note. */
  onEditDirtyChange: (dirty: boolean) => void
  onDelete: (memo: PageMemo) => void
  onCancelEdit: (memo: PageMemo) => void
  /** Resolves to true once saved; false keeps the editor open with its text. */
  onSaveEdit: (memo: PageMemo, note: string) => Promise<boolean>
}

export const openButtonId = (id: string) => `ws-an-open-${id}`

/** One memo: time, text (a button that opens the page), "more" menu. */
export const NoteRow = memo(function NoteRow(props: NoteRowProps) {
  return props.editing ? <EditingRow {...props} /> : <ReadingRow {...props} />
})

function ReadingRow({ memo, query, time, text, onOpen, onCopy, onStartEdit, onDelete }: NoteRowProps) {
  const items: MenuItem[] = [
    { id: 'open', label: text.menuOpen, onSelect: () => onOpen(memo) },
    ...(memo.capture ? [{ id: 'image', label: text.menuViewImage, onSelect: () => { void openViewer({ memo: memo.id }) } }] : []),
    { id: 'copy', label: text.menuCopy, shortcut: 'C', onSelect: () => onCopy(memo) },
    { id: 'edit', label: text.menuEdit, shortcut: 'E', onSelect: () => onStartEdit(memo) },
    { id: 'delete', label: text.menuDelete, shortcut: 'D', danger: true, onSelect: () => onDelete(memo) }
  ]
  const quoteRef = useRef<HTMLSpanElement>(null)
  const [expanded, setExpanded] = useState(false)
  // The quote shows three lines, as beside the page. While searching it is shown
  // whole, so a match is never hidden.
  const searching = query.trim() !== ''
  const clamped = !expanded && !searching
  const overflowing = useClampOverflow([quoteRef], clamped, memo.selectedText ?? '')
  return (
    <li className="ws-an-memo">
      <button type="button" id={openButtonId(memo.id)} className="ws-an-memo__open" title={text.openPage} onClick={() => onOpen(memo)}>
        <span className="ws-an-memo__time">{time}</span>
        <span className="ws-an-memo__body">
          {memo.capture ? <CaptureThumb capture={memo.capture} missingLabel={text.imageMissing} pagesLabel={text.pagesLabel(captureImageEntries(memo.capture).length)} /> : null}
          {memo.selectedText ? <span ref={quoteRef} className={`ws-an-memo__quote${clamped ? ' ws-an-memo__quote--clamped' : ''}`}><Highlight text={memo.selectedText} query={query} /></span> : null}
          {memo.note ? <span className="ws-an-memo__note"><Highlight text={memo.note} query={query} /></span> : null}
        </span>
      </button>
      <Menu
        items={items}
        label={text.more}
        trigger={(props) => <IconButton {...props} size="sm" label={text.more} icon={<Ellipsis size={16} aria-hidden="true" />} />}
      />
      {/* Outside the row's button, so it does not open the page. */}
      {!searching && (overflowing || expanded) ? (
        <button type="button" className="ws-button ws-button--text ws-an-memo__expand" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
          {expanded ? text.showLess : text.showMore}
        </button>
      ) : null}
    </li>
  )
}

function EditingRow({ memo, time, text, onCancelEdit, onSaveEdit, onEditDirtyChange }: NoteRowProps) {
  const [value, setValue] = useState(memo.note)
  const [saving, setSaving] = useState(false)
  const [failed, setFailed] = useState(false)
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const savingRef = useRef(false)
  // A memo that holds a quote may be left with nothing written.
  const canSave = !saving && (value.trim() !== '' || hasQuote(memo))
  const dirty = value !== memo.note

  useEffect(() => {
    onEditDirtyChange(dirty)
    return () => onEditDirtyChange(false)
  }, [dirty, onEditDirtyChange])

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      const input = inputRef.current
      if (!input) return
      input.focus()
      input.setSelectionRange(input.value.length, input.value.length)
    })
    return () => cancelAnimationFrame(frame)
  }, [])

  const save = async () => {
    if (savingRef.current || (value.trim() === '' && !hasQuote(memo))) return
    savingRef.current = true
    setSaving(true)
    try {
      const saved = await onSaveEdit(memo, value)
      setFailed(!saved)
    } catch {
      setFailed(true)
    } finally {
      savingRef.current = false
      setSaving(false)
    }
  }

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && (event.metaKey || event.ctrlKey) && !event.nativeEvent.isComposing) {
      event.preventDefault()
      void save()
    } else if (event.key === 'Escape') {
      event.preventDefault()
      event.stopPropagation()
      onCancelEdit(memo)
    }
  }

  return (
    <li className="ws-an-memo ws-an-memo--editing">
      <span className="ws-an-memo__time ws-an-memo__time--editing">{time}</span>
      <div className="ws-an-memo__edit">
        <label className="ws-an-memo__edit-label">
          <span className="ws-sr-only">{text.editLabel}</span>
          <textarea ref={inputRef} className="ws-an-memo__textarea" value={value} onChange={(event) => setValue(event.target.value)} onKeyDown={onKeyDown} />
        </label>
        {failed ? <Notice tone="error">{text.editError}</Notice> : null}
        <div className="ws-an-memo__edit-bar">
          <span className="ws-an-memo__edit-hint">{text.editHint}</span>
          <button type="button" className="ws-an-memo__edit-cancel" onClick={() => onCancelEdit(memo)}>{text.editCancel}</button>
          <button type="button" className="ws-an-memo__edit-save" disabled={!canSave} onClick={() => { void save() }}>{text.editSave}</button>
        </div>
        <span className="ws-an-memo__edit-note">{text.editKeepTime}</span>
      </div>
    </li>
  )
}
