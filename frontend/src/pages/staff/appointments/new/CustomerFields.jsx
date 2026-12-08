import { useTranslation } from 'react-i18next'

import { inputClass } from '../../../../components/staff/styles.js'

const LANGUAGES = [
  { code: 'ro', name: 'Română' },
  { code: 'hu', name: 'Magyar' },
  { code: 'en', name: 'English' },
]

/**
 * The customer's details. The email is optional; the language select (for the
 * confirmation email) appears only when an email is given. `errors` maps field -> message.
 */
export default function CustomerFields({ values, errors, onChange, durations }) {
  const { t } = useTranslation('staff')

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
        <input {...field('name')} type="text" autoComplete="off" required minLength={2} maxLength={80} className={inputClass} />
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
