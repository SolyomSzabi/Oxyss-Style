import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import type { Service, ServiceCategory } from '../../api/types.ts'
import { MAX_SERVICES, bundleTotals } from '../../lib/bundle.ts'
import { formatPrice, localized } from '../../lib/format.ts'
import type { Query } from '../../lib/useApi.ts'
import ChoiceButton from './ChoiceButton.tsx'
import StepStatus from './StepStatus.tsx'

const CATEGORIES: ServiceCategory[] = ['men', 'women', 'children']

interface ServiceStepProps {
  services: Pick<Query<Service[]>, 'data' | 'error' | 'loading'>
  selectedIds: string[]
  onPick?: (ids: string[]) => void
  onConfirm: (ids: string[]) => void
}

/**
 * The chosen stylist's own services, with that stylist's price and duration. Several may
 * be ticked (up to MAX_SERVICES); they are booked together in one slot. `onPick` hears
 * every tick (in tick order), `onConfirm` gets the ids in the list's order.
 */
export default function ServiceStep({ services, selectedIds, onPick, onConfirm }: ServiceStepProps) {
  const { t } = useTranslation()
  const [picked, setPicked] = useState(selectedIds)

  function toggle(id: string) {
    const next = picked.includes(id) ? picked.filter((x) => x !== id) : [...picked, id]
    setPicked(next)
    onPick?.(next)
  }

  return (
    <StepStatus query={services} emptyText={t('booking.service.none')}>
      {(list) => <ServiceList list={list} picked={picked} onToggle={toggle} onConfirm={onConfirm} />}
    </StepStatus>
  )
}

interface ServiceListProps {
  list: Service[]
  picked: string[]
  onToggle: (id: string) => void
  onConfirm: (ids: string[]) => void
}

function ServiceList({ list, picked, onToggle, onConfirm }: ServiceListProps) {
  const { t, i18n } = useTranslation()
  const lang = i18n.resolvedLanguage
  const chosen = list.filter((s) => picked.includes(s.id))
  const full = chosen.length >= MAX_SERVICES
  const totals = bundleTotals(chosen)

  return (
    <>
      <p className="text-ink-2">{t('booking.service.hint', { max: MAX_SERVICES })}</p>
      <div className="mt-6 space-y-8">
        {CATEGORIES.map((category) => {
          const items = list.filter((s) => s.category === category)
          if (!items.length) return null
          return (
            <section key={category} aria-labelledby={`svc-${category}`}>
              <h3 id={`svc-${category}`} className="text-lg text-muted">
                {t(`services.page.categories.${category}`)}
              </h3>
              <ul className="mt-3 grid gap-3">
                {items.map((service) => {
                  const selected = picked.includes(service.id)
                  return (
                    <li key={service.id}>
                      <ChoiceButton selected={selected} disabled={full && !selected} onClick={() => onToggle(service.id)}>
                        <span className="flex items-baseline justify-between gap-4">
                          <span className="flex items-baseline gap-3">
                            <span
                              aria-hidden="true"
                              className={`inline-flex h-5 w-5 shrink-0 translate-y-0.5 items-center justify-center rounded border text-sm leading-none ${
                                selected ? 'border-bone bg-bone text-ink' : 'border-ink/50'
                              }`}
                            >
                              {selected ? '✓' : ''}
                            </span>
                            <span className="text-lg font-semibold">{localized(service.name, lang)}</span>
                          </span>
                          <span className="text-lg font-semibold whitespace-nowrap tabular-nums">
                            {formatPrice(service.price, lang)}
                          </span>
                        </span>
                        <span className={`mt-1 block pl-8 text-sm ${selected ? 'text-bone-dim' : 'text-muted'}`}>
                          {service.description ? `${localized(service.description, lang)}. ` : ''}
                          {t('services.durationMinutes', { minutes: service.duration_minutes })}
                        </span>
                      </ChoiceButton>
                    </li>
                  )
                })}
              </ul>
            </section>
          )
        })}
      </div>

      {/* Sticks to the bottom of the screen while the list scrolls, so the total and the
          button stay in reach on a phone. */}
      <div className="sticky bottom-0 z-10 mt-8 border-t border-paper-line bg-paper pt-4 pb-[calc(1rem+env(safe-area-inset-bottom))]">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <p aria-live="polite" className="text-ink-2">
            {chosen.length ? (
              <>
                <span className="block text-sm text-muted">
                  {t('booking.service.count', { count: chosen.length })}
                  {full && ` · ${t('booking.service.max', { max: MAX_SERVICES })}`}
                </span>
                <span className="font-semibold tabular-nums">
                  {t('services.durationMinutes', { minutes: totals.duration })} · {formatPrice(totals.price, lang)}
                </span>
              </>
            ) : (
              t('booking.service.pickOne')
            )}
          </p>
          <button
            type="button"
            className="btn-primary disabled:cursor-not-allowed disabled:opacity-50"
            disabled={!chosen.length}
            onClick={() => onConfirm(chosen.map((s) => s.id))}
          >
            {t('booking.service.continue')}
          </button>
        </div>
      </div>
    </>
  )
}
