import { Check, CircleAlert, Download, Monitor, Upload } from 'lucide-react'
import { useEffect, useId, useRef } from 'react'
import type { KeyboardEvent } from 'react'
import { lastExportLabel, reminderInfo } from '../../settingsModel'
import { shouldRemindExport } from '../../store/exportImport'
import { Button, Notice } from '../../ui'
import type { ScreenProps } from '../types'
import { useBackup } from './useBackup'
import type { PendingImport } from './useBackup'

type I18n = ScreenProps['i18n']

function ImportConfirmation({ pending, busy, i18n, onCancel, onConfirm }: { pending: PendingImport; busy: boolean; i18n: I18n; onCancel: () => void; onConfirm: () => void }) {
  const { t } = i18n
  const titleId = useId()
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => { ref.current?.focus() }, [])
  const count = pending.toAdd.length
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'Escape') { event.stopPropagation(); onCancel() }
  }
  return (
    <div ref={ref} role="alertdialog" aria-labelledby={titleId} tabIndex={-1} className="ws-settings__ask" onKeyDown={onKeyDown}>
      <strong id={titleId} className="ws-settings__ask-title">{t('settings.importAskTitle', { count })}</strong>
      <p className="ws-settings__ask-body">
        {t('settings.importAskBody', { fileName: pending.fileName, total: pending.total, skipped: pending.skipped, count })}
      </p>
      <div className="ws-settings__ask-actions">
        <Button variant="secondary" size="md" onClick={onCancel}>{t('settings.importCancel')}</Button>
        <Button variant="primary" size="md" disabled={busy} onClick={onConfirm}>{t('settings.importConfirm')}</Button>
      </div>
    </div>
  )
}

export function BackupCard({ kv, memos, refreshMemos, i18n }: Pick<ScreenProps, 'kv' | 'memos' | 'refreshMemos' | 'i18n'>) {
  const { t, formatDate } = i18n
  const backup = useBackup({ kv, memos, refreshMemos })
  const { lastExport, justExported, notice, pending } = backup

  const label = lastExportLabel({ lastExport, justExported })
  const lastText = label.kind === 'never' ? t('settings.lastExportNever')
    : label.kind === 'justNow' ? t('settings.lastExportJustNow')
      : t('settings.lastExportOn', { date: formatDate(label.date, { month: 'long', day: 'numeric' }) })

  const now = new Date()
  const remind = !notice && !pending && shouldRemindExport({ lastExport, memos, now })
  let reminderText = ''
  if (remind) {
    const info = reminderInfo({ lastExport, memos, now })
    const lead = info.kind === 'never'
      ? t('settings.reminderNever', { added: info.added })
      : `${info.months > 1 ? t('settings.reminderSinceMany', { months: info.months }) : t('settings.reminderSinceOne')} ${t('settings.reminderAdded', { added: info.added })}`
    reminderText = `${lead} ${t('settings.reminderTail')}`
  }

  return (
    <section className="ws-card" aria-labelledby="ws-settings-backup-title">
      <h2 className="ws-card__title" id="ws-settings-backup-title">{t('settings.backupTitle')}</h2>
      <p className="ws-settings__status">
        <Monitor size={16} aria-hidden="true" />
        <strong>{t('settings.localOnly')}</strong>
      </p>
      <p className="ws-settings__help">{t('settings.backupHelp')}</p>
      <div className="ws-settings__summary">
        <span>{t('settings.noteCount', { count: memos.length })}</span>
        <span className="ws-settings__summary-muted">{lastText}</span>
      </div>
      {notice ? (
        <Notice tone={notice.tone} icon={<span className="ws-settings__notice-icon">{notice.tone === 'error' ? <CircleAlert size={14} aria-hidden="true" /> : <Check size={14} aria-hidden="true" />}</span>}>
          {t(notice.key, notice.values)}
        </Notice>
      ) : null}
      {remind ? (
        <Notice tone="info" icon={<span className="ws-settings__notice-icon"><CircleAlert size={14} aria-hidden="true" /></span>}>{reminderText}</Notice>
      ) : null}
      {pending ? (
        <ImportConfirmation pending={pending} busy={backup.busy} i18n={i18n} onCancel={backup.cancelImport} onConfirm={() => { void backup.confirmImport() }} />
      ) : (
        <div ref={backup.actionsRef} className="ws-settings__actions">
          <Button variant="secondary" size="lg" icon={<Download size={16} aria-hidden="true" />} disabled={memos.length === 0 || backup.busy} onClick={() => { void backup.exportNotes() }}>
            {t('settings.exportButton')}
          </Button>
          <Button variant="secondary" size="lg" icon={<Upload size={16} aria-hidden="true" />} onClick={backup.openFilePicker}>
            {t('settings.importButton')}
          </Button>
        </div>
      )}
      <input ref={backup.fileInputRef} type="file" accept="application/json,.json,application/zip,.zip" hidden tabIndex={-1} onChange={(event) => { void backup.onFileChosen(event) }} />
    </section>
  )
}
