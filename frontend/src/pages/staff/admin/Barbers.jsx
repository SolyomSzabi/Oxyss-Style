import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import EmptyState from '../../../components/staff/EmptyState.jsx'
import ErrorState from '../../../components/staff/ErrorState.jsx'
import { primaryButton, secondaryButton } from '../../../components/staff/styles.js'
import { useStaffQuery } from '../../../lib/useStaffQuery.js'
import AdminTabs from './AdminTabs.jsx'
import BarberForm from './BarberForm.jsx'

/** Admin: all barbers, including inactive ones. No delete: deactivate instead. */
export default function Barbers() {
  const { t } = useTranslation('staff')
  const { data, error, loading, reload } = useStaffQuery('/staff/barbers')
  const [editing, setEditing] = useState(null) // null, 'new' or a barber id

  function saved() {
    setEditing(null)
    reload()
  }

  const sorted = [...(data ?? [])].sort((a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name))

  return (
    <section className="space-y-5">
      <h1 className="text-3xl font-bold">{t('admin.barbers.title')}</h1>
      <AdminTabs />
      {editing !== 'new' && (
        <button type="button" className={primaryButton} onClick={() => setEditing('new')}>
          {t('admin.common.add')}
        </button>
      )}
      {editing === 'new' && <BarberForm barber={null} onSaved={saved} onCancel={() => setEditing(null)} />}

      {loading && <p role="status">{t('common.loading')}</p>}
      {error && !data && <ErrorState error={error} onRetry={reload} />}
      {data && sorted.length === 0 && <EmptyState>{t('admin.barbers.empty')}</EmptyState>}
      {data && (
        <ul className="space-y-3">
          {sorted.map((barber) =>
            editing === barber.id ? (
              <li key={barber.id}>
                <BarberForm barber={barber} onSaved={saved} onCancel={() => setEditing(null)} />
              </li>
            ) : (
              <li key={barber.id} className="flex flex-wrap items-center justify-between gap-3 border border-paper-line bg-white p-4">
                <div className="flex min-w-0 items-center gap-3">
                  {barber.image_url && <img src={barber.image_url} alt="" referrerPolicy="no-referrer" className="size-12 object-cover" />}
                  <div className="min-w-0">
                    <p className="font-semibold break-words">{barber.name}</p>
                    <p className="text-sm break-all text-ink/70">
                      {barber.id} · {barber.active ? t('admin.common.active') : t('admin.common.inactive')}
                    </p>
                  </div>
                </div>
                <button type="button" className={secondaryButton} onClick={() => setEditing(barber.id)}>
                  {t('admin.common.edit')}{' '}
                  <span className="sr-only">{barber.name}</span>
                </button>
              </li>
            ),
          )}
        </ul>
      )}
    </section>
  )
}
