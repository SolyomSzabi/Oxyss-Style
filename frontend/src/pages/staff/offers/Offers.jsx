import { useTranslation } from 'react-i18next'
import { useSearchParams } from 'react-router'

import EmptyState from '../../../components/staff/EmptyState.jsx'
import ErrorState from '../../../components/staff/ErrorState.jsx'
import { inputClass } from '../../../components/staff/styles.js'
import { useAuth } from '../../../lib/staffAuth.jsx'
import { useApi } from '../../../lib/useApi.js'
import { useStaffQuery } from '../../../lib/useStaffQuery.js'
import OfferRow from './OfferRow.jsx'

/** Which services the barber does, with their own price and duration. */
export default function Offers() {
  const { t } = useTranslation('staff')
  const { account, isAdmin } = useAuth()
  const [params, setParams] = useSearchParams()
  const barbers = useApi('/barbers')
  // Only admins may look at someone else's offers (the backend refuses the rest anyway).
  const requested = params.get('barber')
  const barberId = isAdmin && requested && /^[a-z0-9-]{2,32}$/.test(requested) ? requested : account.barber_id

  const services = useApi('/services')
  const offers = useStaffQuery(`/staff/barbers/${encodeURIComponent(barberId)}/offers`)

  const failed = services.error ? services.error : offers.error && !offers.data ? offers.error : null
  const ready = services.data && offers.data

  return (
    <section className="space-y-5">
      <h1 className="text-3xl font-bold">{t('offers.title')}</h1>
      <p className="max-w-prose">{t('offers.intro')}</p>

      {isAdmin && (
        <div className="max-w-xs">
          <label htmlFor="offers-barber" className="font-semibold">
            {t('offers.barber')}
          </label>
          <select
            id="offers-barber"
            value={barberId}
            onChange={(event) => setParams(event.target.value === account.barber_id ? {} : { barber: event.target.value }, { replace: true })}
            className={inputClass}
          >
            {(barbers.data ?? [{ id: account.barber_id, name: account.barber_name ?? account.username }]).map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
        </div>
      )}

      {!ready && !failed && <p role="status">{t('common.loading')}</p>}
      {failed && <ErrorState error={failed} onRetry={offers.reload} />}
      {ready && services.data.length === 0 && <EmptyState>{t('offers.empty')}</EmptyState>}
      {ready && services.data.length > 0 && (
        <ul className="grid gap-3 lg:grid-cols-2">
          {services.data.map((service) => {
            const offer = offers.data.find((o) => o.id === service.id) ?? null
            return (
              <OfferRow
                key={`${barberId}:${service.id}:${offer?.price}:${offer?.duration_minutes}`}
                service={service}
                offer={offer}
                barberId={barberId}
                onChanged={offers.reload}
              />
            )
          })}
        </ul>
      )}
    </section>
  )
}
