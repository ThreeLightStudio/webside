import { useCallback, useEffect, useRef, useState } from 'react'
import type { ChangeEvent } from 'react'
import { importSummary, isImportSizeAllowed, MAX_ARCHIVE_IMPORT_BYTES, MAX_IMPORT_BYTES } from '../../settingsModel'
import type { ImportSummary } from '../../settingsModel'
import type { MessageKey, MessageValues } from '../../i18n'
import { buildArchive, buildExport, exportFileName, parseArchive, parseImport } from '../../store/exportImport'
import type { ParsedArchive } from '../../store/exportImport'
import { getImage, putImage } from '../../store/imageStore'
import { putMemos } from '../../store/memoStore'
import { loadLastExport, saveLastExport } from '../../store/settingsStore'
import type { LastExport } from '../../store/settingsStore'
import type { PageMemo } from '../../types'
import type { ScreenProps } from '../types'

export type BackupNotice = { tone: 'info' | 'error'; key: MessageKey; values?: MessageValues }
/** `images`: the pictures an archive carried, by image id; none for a plain JSON file. */
export type PendingImport = ImportSummary & { incoming: PageMemo[]; images: Map<string, Blob> }

/** Downloads a file without extra permissions: a Blob and a temporary link. */
function download(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = fileName
  link.hidden = true
  document.body.append(link)
  link.click()
  link.remove()
  // Not at once: the browser may still be reading the blob for the download.
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

export function useBackup({ kv, memos, refreshMemos }: Pick<ScreenProps, 'kv' | 'memos' | 'refreshMemos'>) {
  const [lastExport, setLastExport] = useState<LastExport | undefined>(undefined)
  const [justExported, setJustExported] = useState(false)
  const [notice, setNotice] = useState<BackupNotice | undefined>(undefined)
  const [pending, setPending] = useState<PendingImport | undefined>(undefined)
  const [busy, setBusy] = useState(false)
  const memosRef = useRef(memos)
  memosRef.current = memos
  const fileInputRef = useRef<HTMLInputElement>(null)
  /** Wraps the export / import buttons; the import button is its last button. */
  const actionsRef = useRef<HTMLDivElement>(null)
  const restoreFocus = useRef(false)

  useEffect(() => {
    let alive = true
    void loadLastExport(kv).then((value) => { if (alive) setLastExport(value) }).catch(() => {})
    return () => { alive = false }
  }, [kv])

  // After the confirmation closes, its buttons are gone: hand focus back to the import button.
  useEffect(() => {
    if (!pending && restoreFocus.current) {
      restoreFocus.current = false
      actionsRef.current?.querySelector<HTMLButtonElement>('button:last-of-type')?.focus()
    }
  }, [pending])

  const exportNotes = useCallback(async () => {
    const current = memosRef.current
    if (current.length === 0 || busy) return
    setBusy(true)
    setNotice(undefined)
    const now = new Date()
    let fileName = exportFileName(now)
    try {
      // With picked images the export is a ZIP (memos.json and images/); without, the plain JSON as before.
      if (current.some((memo) => memo.capture)) {
        fileName = exportFileName(now, 'zip')
        download(await buildArchive(current, now, async (imageId) => (await getImage(imageId))?.blob), fileName)
      } else {
        download(new Blob([JSON.stringify(buildExport(current, now), null, 2)], { type: 'application/json' }), fileName)
      }
    } catch {
      setNotice({ tone: 'error', key: 'settings.exportFailed' })
      setBusy(false)
      return
    }
    try {
      const record = { at: now.toISOString(), memoCount: current.length }
      await saveLastExport(kv, record)
      setLastExport(record)
      setJustExported(true)
      setNotice({ tone: 'info', key: 'settings.exported', values: { count: current.length, fileName } })
    } catch {
      setNotice({ tone: 'error', key: 'settings.exportSaveError' })
    }
    setBusy(false)
  }, [kv, busy])

  const openFilePicker = useCallback(() => { fileInputRef.current?.click() }, [])

  const onFileChosen = useCallback(async (event: ChangeEvent<HTMLInputElement>) => {
    const input = event.target
    const file = input.files?.[0]
    // Reset so choosing the same file again fires another change event.
    input.value = ''
    if (!file) return
    setNotice(undefined)
    const fail = () => setNotice({ tone: 'error', key: 'settings.importError' })
    const isArchive = file.name.toLowerCase().endsWith('.zip') || file.type === 'application/zip'
    if (!isImportSizeAllowed(file.size, isArchive ? MAX_ARCHIVE_IMPORT_BYTES : MAX_IMPORT_BYTES)) { fail(); return }
    let parsed: ParsedArchive
    try {
      if (isArchive) {
        parsed = await parseArchive(await file.arrayBuffer())
      } else {
        const plain = parseImport(await file.text())
        parsed = plain.ok ? { ...plain, images: new Map() } : plain
      }
    } catch {
      fail()
      return
    }
    if (!parsed.ok) { fail(); return }
    const summary = importSummary(file.name, memosRef.current, parsed.memos)
    if (summary.toAdd.length === 0) {
      setNotice({ tone: 'info', key: 'settings.importAllHere' })
      return
    }
    setPending({ ...summary, incoming: parsed.memos, images: parsed.images })
  }, [])

  const cancelImport = useCallback(() => {
    restoreFocus.current = true
    setPending(undefined)
  }, [])

  const confirmImport = useCallback(async () => {
    if (!pending || busy) return
    setBusy(true)
    // Plan again against the memos as they are now, so nothing added meanwhile is overwritten.
    const { toAdd } = importSummary(pending.fileName, memosRef.current, pending.incoming)
    restoreFocus.current = true
    try {
      // Images first: a memo never lands before the picture it points to.
      for (const memo of toAdd) {
        const image = memo.capture ? pending.images.get(memo.capture.imageId) : undefined
        if (memo.capture && image) await putImage({ id: memo.capture.imageId, blob: image, createdAt: new Date().toISOString() })
      }
      if (toAdd.length > 0) await putMemos(kv, toAdd)
      await refreshMemos()
      setNotice({ tone: 'info', key: 'settings.imported', values: { count: toAdd.length } })
    } catch {
      setNotice({ tone: 'error', key: 'settings.importWriteError' })
    }
    setPending(undefined)
    setBusy(false)
  }, [kv, pending, busy, refreshMemos])

  return {
    lastExport, justExported, notice, pending, busy,
    fileInputRef, actionsRef,
    exportNotes, openFilePicker, onFileChosen, cancelImport, confirmImport
  }
}
