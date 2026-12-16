import { type FormEvent, useState } from 'react'
import { useTranslation } from 'react-i18next'

import type { BlockedContact, BlockedContactCreate } from '../../../api/types.ts'
import ConfirmButton from '../../../components/staff/ConfirmButton.jsx'
import EmptyState from '../../../components/staff/EmptyState.jsx'
import ErrorState from '../../../components/staff/ErrorState.jsx'
import Notice from '../../../components/staff/Notice.jsx'
import { inputClass, primaryButton, secondaryButton } from '../../../components/staff/styles.js'
import { ApiError } from '../../../lib/api.ts'
import { localeFor } from '../../../lib/format.ts'
import { useAuth } from '../../../lib/staffAuth.tsx'
import { errorKey } from '../../../lib/staffErrors.js'
import { useStaffQuery } from '../../../lib/useStaffQuery.ts'
import AdminTabs from './AdminTabs.jsx'

type Kind = BlockedContact['kind']

/** Admin: phone numbers and email addresses that may not book online. */
export default function Blocked() {
  const { t, i18n } = useTranslation('staff')
  const { request } = useAuth()
  const { data, error, loading, reload } = useStaffQuery<BlockedContact[]>('/staff/blocked-contacts')
  const [failure, setFailure] = useState<string | null>(null)

  async function unblock(entry: BlockedContact) {
    setFailure(null)
    try {
      await request(`/staff/blocked-contacts/${entry.id}`, { method: 'DELETE' })
    } catch (caught) {
      setFailure(t(errorKey(caught)))
    }
    reload()
  }

  const added = (entry: BlockedContact) =>
    new Date(entry.created_at).toLocaleDateString(localeFor(i18n.resolvedLanguage), { dateStyle: 'medium' })

  return (
    <section className="space-y-5">
      <h1 className="text-3xl">{t('admin.blocked.title')}</h1>
      <AdminTabs />
      <p className="max-w-prose text-ink/80">{t('admin.blocked.intro')}</p>
      <BlockForm onAdded={reload} />

      <Notice tone="error">{failure}</Notice>
      {loading && <p role="status">{t('common.loading')}</p>}
      {error != null && !data && <ErrorState error={error} onRetry={reload} />}
      {data && data.length === 0 && <EmptyState>{t('admin.blocked.empty')}</EmptyState>}
      {data && data.length > 0 && (
        <ul className="space-y-3">
          {data.map((entry) => (
            <li key={entry.id} className="flex flex-wrap items-center justify-between gap-3 border border-paper-line bg-bone p-4">
              <div className="min-w-0">
                <p className="font-semibold break-all">{entry.value}</p>
                {entry.note && <p className="break-words">{entry.note}</p>}
                <p className="text-sm text-ink/70">
                  {t(`admin.blocked.kinds.${entry.kind}`)},{' '}
                  {t('admin.blocked.addedBy', { name: entry.created_by, date: added(entry) })}
                </p>
              </div>
              <ConfirmButton className={secondaryButton} onConfirm={() => unblock(entry)}>
                {t('admin.blocked.unblock')} <span className="sr-only">{entry.value}</span>
              </ConfirmButton>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

function BlockForm({ onAdded }: { onAdded: () => void }) {
  const { t } = useTranslation('staff')
  const { request } = useAuth()
  const [kind, setKind] = useState<Kind>('phone')
  const [value, setValue] = useState('')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState<string | null>(null)

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (busy || !value.trim()) return
    setBusy(true)
    setFailure(null)
    const body: BlockedContactCreate = { kind, value: value.trim(), note: note.trim() || null }
    try {
      await request('/staff/blocked-contacts', { method: 'POST', body })
      setValue('')
      setNote('')
      onAdded()
    } catch (caught) {
      const status = caught instanceof ApiError ? caught.status : 0
      if (status === 409) setFailure(t('admin.blocked.exists'))
      else if (status === 422) setFailure(t(`admin.blocked.invalid.${kind}`))
      else setFailure(t(errorKey(caught)))
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} noValidate className="grid gap-4 border border-paper-line bg-bone p-4 sm:grid-cols-[auto_1fr]">
      <label className="block">
        <span className="text-sm font-medium">{t('admin.blocked.kind')}</span>
        <select className={inputClass} value={kind} onChange={(e) => setKind(e.target.value as Kind)}>
          <option value="phone">{t('admin.blocked.kinds.phone')}</option>
          <option value="email">{t('admin.blocked.kinds.email')}</option>
        </select>
      </label>
      <label className="block">
        <span className="text-sm font-medium">{t(`admin.blocked.value.${kind}`)}</span>
        <input
          className={inputClass}
          type={kind === 'email' ? 'email' : 'tel'}
          autoComplete="off"
          maxLength={254}
          required
          value={value}
          onChange={(e) => setValue(e.target.value)}
        />
      </label>
      <label className="block sm:col-span-2">
        <span className="text-sm font-medium">{t('admin.blocked.note')}</span>
        <input className={inputClass} maxLength={200} value={note} onChange={(e) => setNote(e.target.value)} />
      </label>
      <Notice tone="error" className="sm:col-span-2">
        {failure}
      </Notice>
      <div className="sm:col-span-2">
        <button type="submit" className={primaryButton} disabled={busy || !value.trim()}>
          {t('admin.blocked.add')}
        </button>
      </div>
    </form>
  )
}
