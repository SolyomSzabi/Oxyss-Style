import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { inputClass } from '../../../../components/staff/styles.js'
import { useCustomerSuggestions } from './useCustomerSuggestions.js'

const LANGUAGES = [
  { code: 'ro', name: 'Română' },
  { code: 'hu', name: 'Magyar' },
  { code: 'en', name: 'English' },
]

/**
 * The customer's details. The email is optional; the language select (for the
 * confirmation email) appears only when an email is given. `errors` maps field -> message.
 * Typing a name lists earlier customers; picking one hands its details to `onPick`.
 */
export default function CustomerFields({ values, errors, onChange, onPick, durations }) {
  const { t } = useTranslation('staff')
  const [listOpen, setListOpen] = useState(false)
  const suggestions = useCustomerSuggestions(values.name)
  const showList = listOpen && suggestions.length > 0

  function field(name) {
    return {
      id: `manual-${name}`,
      name,
      value: values[name],
      onChange: (event) => onChange(name, event.target.value),
      'aria-invalid': errors[name] ? true : undefined,
      'aria-describedby': errors[name] ? `manual-${name}-error` : undefined,
    }
  }

  return (
    <div className="space-y-5">
      <div>
        <label htmlFor="manual-name" className="font-semibold">
          {t('manual.name')}
        </label>
        <div className="relative">
          <input
            {...field('name')}
            onChange={(event) => {
              onChange('name', event.target.value)
              setListOpen(true)
            }}
            onFocus={() => setListOpen(true)}
            onBlur={() => setListOpen(false)}
            onKeyDown={(event) => event.key === 'Escape' && setListOpen(false)}
            aria-controls={showList ? 'manual-name-suggestions' : undefined}
            aria-expanded={showList}
            type="text"
            autoComplete="off"
            required
            minLength={2}
            maxLength={80}
            className={inputClass}
          />
          {showList && (
            <ul
              id="manual-name-suggestions"
              aria-label={t('manual.suggestions')}
              className="absolute inset-x-0 top-full z-20 mt-1 max-h-72 overflow-y-auto border border-ink bg-bone shadow-[4px_4px_0_var(--color-ink)]"
            >
              {suggestions.map((customer) => (
                <li key={`${customer.name}|${customer.phone}`} className="border-b border-ink/15 last:border-b-0">
                  <button
                    type="button"
                    // Keeps the focus in the name field, so the list is still there for the click.
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => {
                      onPick(customer)
                      setListOpen(false)
                    }}
                    className="flex min-h-11 w-full flex-col items-start px-3 py-2 text-left hover:bg-ink/5 focus-visible:bg-ink/5"
                  >
                    <span className="font-semibold">{customer.name}</span>
                    <span className="text-sm text-muted tabular-nums">
                      {customer.phone}
                      {customer.email && ` · ${customer.email}`}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
        <FieldError name="name" errors={errors} />
      </div>
      <div>
        <label htmlFor="manual-phone" className="font-semibold">
          {t('manual.phone')}
        </label>
        <input {...field('phone')} type="tel" inputMode="tel" autoComplete="off" required maxLength={40} className={inputClass} />
        <FieldError name="phone" errors={errors} />
      </div>
      <div>
        <label htmlFor="manual-email" className="font-semibold">
          {t('manual.email')}
        </label>
        <input {...field('email')} type="email" autoComplete="off" maxLength={254} className={inputClass} />
        <p className="mt-1 text-sm text-muted">{t('manual.emailHint')}</p>
        <FieldError name="email" errors={errors} />
      </div>
      {values.email.trim() !== '' && (
        <div>
          <label htmlFor="manual-lang" className="font-semibold">
            {t('manual.lang')}
          </label>
          <select {...field('lang')} id="manual-lang" className={inputClass}>
            {LANGUAGES.map(({ code, name }) => (
              <option key={code} value={code} lang={code}>
                {name}
              </option>
            ))}
          </select>
        </div>
      )}
      <div>
        <label htmlFor="manual-note" className="font-semibold">
          {t('manual.note')}
        </label>
        <textarea {...field('note')} rows={3} maxLength={300} className={`${inputClass} py-2`} />
        <FieldError name="note" errors={errors} />
      </div>
      {durations.length > 0 && (
        <div>
          <label htmlFor="manual-duration" className="font-semibold">
            {t('manual.duration')}
          </label>
          <select {...field('duration')} className={inputClass}>
            <option value="">{t('manual.durationDefault')}</option>
            {durations.map((minutes) => (
              <option key={minutes} value={minutes}>
                {t('appointments.card.minutes', { count: minutes })}
              </option>
            ))}
          </select>
        </div>
      )}
    </div>
  )
}

function FieldError({ name, errors }) {
  if (!errors[name]) return null
  return (
    <p id={`manual-${name}-error`} role="alert" className="mt-1 border-l-2 border-oxblood pl-3 text-sm">
      {errors[name]}
    </p>
  )
}
