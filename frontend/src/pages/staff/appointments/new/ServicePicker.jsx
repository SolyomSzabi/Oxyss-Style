import { useTranslation } from 'react-i18next'

import Notice from '../../../../components/staff/Notice.jsx'
import { MAX_SERVICES, bundleTotals } from '../../../../lib/bundle.js'
import { formatPrice, localized } from '../../../../lib/format.js'
import { errorKey } from '../../../../lib/staffErrors.js'

/**
 * Tick one or more of the stylist's services; they are booked together in one slot.
 * `selected` holds ids; `onChange` gets them in the list's order.
 */
export default function ServicePicker({ services, selected, onChange }) {
  const { t, i18n } = useTranslation('staff')
  const lang = i18n.resolvedLanguage
  const list = services.data ?? []
  const chosen = list.filter((s) => selected.includes(s.id))
  const full = chosen.length >= MAX_SERVICES
  const totals = bundleTotals(chosen)

  function toggle(id) {
    const next = selected.includes(id) ? selected.filter((x) => x !== id) : [...selected, id]
    onChange(list.filter((s) => next.includes(s.id)).map((s) => s.id))
  }

  return (
    <fieldset>
      <legend className="font-semibold">{t('manual.services')}</legend>
      <p className="text-sm text-muted">{t('manual.servicesHint', { max: MAX_SERVICES })}</p>
      {services.loading && <p className="mt-2 text-muted">{t('common.loading')}</p>}
      <ul className="mt-2 divide-y divide-ink/15 border-2 border-ink/30 bg-bone">
        {list.map((s) => {
          const checked = selected.includes(s.id)
          return (
            <li key={s.id}>
              <label
                className={`flex min-h-12 cursor-pointer items-center gap-3 px-3 py-2 ${
                  !checked && full ? 'cursor-not-allowed opacity-50' : ''
                }`}
              >
                <input
                  type="checkbox"
                  checked={checked}
                  disabled={!checked && full}
                  onChange={() => toggle(s.id)}
                  className="h-5 w-5 shrink-0 accent-oxblood"
                />
                <span className="flex-1">{localized(s.name, lang)}</span>
                <span className="text-sm whitespace-nowrap text-muted tabular-nums">
                  {formatPrice(s.price, lang)} · {t('appointments.card.minutes', { count: s.duration_minutes })}
                </span>
              </label>
            </li>
          )
        })}
      </ul>
      {chosen.length > 1 && (
        <p className="mt-2 font-medium tabular-nums">
          {t('manual.servicesTotal')}: {formatPrice(totals.price, lang)} ·{' '}
          {t('appointments.card.minutes', { count: totals.duration })}
        </p>
      )}
      {services.error && <Notice tone="error" className="mt-2">{t(errorKey(services.error))}</Notice>}
      {services.data?.length === 0 && <p className="mt-2 text-muted">{t('manual.noServices')}</p>}
    </fieldset>
  )
}
