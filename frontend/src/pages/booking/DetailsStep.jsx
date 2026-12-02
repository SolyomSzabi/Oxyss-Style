import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

const inputClass =
  'mt-1 block w-full min-h-12 border border-vein/40 bg-white px-3 text-base focus:border-wall focus:outline-none aria-[invalid=true]:border-neon'

/** Contact details form. `errors` maps field names to messages from the server. */
export default function DetailsStep({ values, onChange, errors, submitting, onSubmit }) {
  const { t } = useTranslation()

  function field(name) {
    return {
      id: `booking-${name}`,
      name,
      value: values[name],
      onChange: (event) => onChange(name, event.target.value),
      'aria-invalid': errors[name] ? true : undefined,
      'aria-describedby': errors[name] ? `booking-${name}-error` : undefined,
    }
  }

  function handleSubmit(event) {
    event.preventDefault()
    onSubmit()
  }

  return (
    <form onSubmit={handleSubmit} noValidate={false} className="max-w-xl space-y-5">
      <div>
        <label htmlFor="booking-name" className="font-semibold">{t('booking.details.name')}</label>
        <input {...field('name')} type="text" autoComplete="name" required minLength={2} maxLength={80} className={inputClass} />
        <FieldError name="name" errors={errors} />
      </div>
      <div>
        <label htmlFor="booking-phone" className="font-semibold">{t('booking.details.phone')}</label>
        <input {...field('phone')} type="tel" autoComplete="tel" inputMode="tel" required maxLength={40} placeholder="07xx xxx xxx" className={inputClass} />
        <FieldError name="phone" errors={errors} />
      </div>
      <div>
        <label htmlFor="booking-email" className="font-semibold">{t('booking.details.email')}</label>
        <input {...field('email')} type="email" autoComplete="email" required maxLength={254} className={inputClass} />
        <p className="mt-1 text-sm text-vein">{t('booking.details.emailHint')}</p>
        <FieldError name="email" errors={errors} />
      </div>
      <div>
        <label htmlFor="booking-note" className="font-semibold">
          {t('booking.details.note')} <span className="font-normal text-vein">{t('booking.details.optional')}</span>
        </label>
        <textarea {...field('note')} rows={3} maxLength={300} className={`${inputClass} py-2`} />
        <FieldError name="note" errors={errors} />
      </div>

      {errors.form && (
        <p role="alert" className="border-l-2 border-neon pl-3">
          {errors.form}
        </p>
      )}

      <p className="text-sm text-vein">
        {t('booking.details.legalBefore')}{' '}
        <Link to="/terms" className="underline underline-offset-2">{t('footer.legal.terms')}</Link>
        {t('booking.details.legalAnd')}
        <Link to="/privacy" className="underline underline-offset-2">{t('footer.legal.privacy')}</Link>
        {t('booking.details.legalAfter')}
      </p>

      <button
        type="submit"
        disabled={submitting}
        className="inline-flex min-h-14 items-center bg-neon px-8 text-lg font-semibold text-white transition-colors hover:bg-neon-hover disabled:opacity-60"
      >
        {submitting ? t('booking.details.sending') : t('booking.details.submit')}
      </button>
    </form>
  )
}

function FieldError({ name, errors }) {
  if (!errors[name]) return null
  return (
    <p id={`booking-${name}-error`} className="mt-1 text-sm font-semibold text-neon-hover">
      {errors[name]}
    </p>
  )
}
