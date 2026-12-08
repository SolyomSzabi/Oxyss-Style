import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import EmptyState from '../../../components/staff/EmptyState.jsx'
import ErrorState from '../../../components/staff/ErrorState.jsx'
import { primaryButton, secondaryButton } from '../../../components/staff/styles.js'
import { formatPrice, localized } from '../../../lib/format.js'
import { useStaffQuery } from '../../../lib/useStaffQuery.js'
import AdminTabs from './AdminTabs.jsx'
import ServiceForm from './ServiceForm.jsx'

/** Admin: all services, including inactive ones. No delete: deactivate instead. */
export default function Services() {
  const { t, i18n } = useTranslation('staff')
  const lang = i18n.resolvedLanguage
  const { data, error, loading, reload } = useStaffQuery('/staff/services')
  const [editing, setEditing] = useState(null) // null, 'new' or a service id

  function saved() {
    setEditing(null)
    reload()
  }

  const sorted = [...(data ?? [])].sort((a, b) => a.sort_order - b.sort_order || a.id.localeCompare(b.id))

  return (
    <section className="space-y-5">
      <h1 className="text-3xl font-bold">{t('admin.services.title')}</h1>
      <AdminTabs />
      {editing !== 'new' && (
        <button type="button" className={primaryButton} onClick={() => setEditing('new')}>
          {t('admin.common.add')}
        </button>
      )}
      {editing === 'new' && <ServiceForm service={null} onSaved={saved} onCancel={() => setEditing(null)} />}

      {loading && <p role="status">{t('common.loading')}</p>}
      {error && !data && <ErrorState error={error} onRetry={reload} />}
      {data && sorted.length === 0 && <EmptyState>{t('admin.services.empty')}</EmptyState>}
      {data && (
        <ul className="space-y-3">
          {sorted.map((service) =>
            editing === service.id ? (
              <li key={service.id}>
                <ServiceForm service={service} onSaved={saved} onCancel={() => setEditing(null)} />
              </li>
            ) : (
              <li key={service.id} className="flex flex-wrap items-center justify-between gap-3 border border-paper-line bg-white p-4">
                <div className="min-w-0">
                  <p className="font-semibold break-words">{localized(service.name, lang)}</p>
                  <p className="text-sm break-all text-ink/70">
                    {service.id} · {t(`categories.${service.category}`)} · {formatPrice(service.base_price, lang)} ·{' '}
                    {t('appointments.card.minutes', { count: service.duration_minutes })} ·{' '}
                    {service.active ? t('admin.common.active') : t('admin.common.inactive')}
                  </p>
                </div>
                <button type="button" className={secondaryButton} onClick={() => setEditing(service.id)}>
                  {t('admin.common.edit')}{' '}
                  <span className="sr-only">{localized(service.name, lang)}</span>
                </button>
              </li>
            ),
          )}
        </ul>
      )}
    </section>
  )
}
