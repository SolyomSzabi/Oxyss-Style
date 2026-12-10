import type { ChangeEvent, SubmitEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

const inputClass =
  'mt-1 block w-full min-h-12 rounded-md border border-ink/40 bg-bone px-3 text-base focus:border-ink aria-[invalid=true]:border-alert'

export interface BookingForm {
  name: string
  phone: string
  email: string
  note: string
}

/** Messages by field; `form` is for the ones that belong to no field. */
export type BookingErrors = Partial<Record<keyof BookingForm | 'form', string>>

interface DetailsStepProps {
  values: BookingForm
  onChange: (name: keyof BookingForm, value: string) => void
  errors: BookingErrors
  submitting: boolean
  onSubmit: () => void
}

/** Contact details form. `errors` maps field names to messages from the server. */
export default function DetailsStep({ values, onChange, errors, submitting, onSubmit }: DetailsStepProps) {
  const { t } = useTranslation()

  function field(name: keyof BookingForm) {
    return {
      id: `booking-${name}`,
      name,
      value: values[name],
      onChange: (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => onChange(name, event.target.value),
      'aria-invalid': errors[name] ? (true as const) : undefined,
      'aria-describedby': errors[name] ? `booking-${name}-error` : undefined,
    }
  }

  function handleSubmit(event: SubmitEvent) {
    event.preventDefault()
    onSubmit()
  }

  return (
    <form onSubmit={handleSubmit} noValidate={false} className="max-w-xl space-y-5">
      <div>
        <label htmlFor="booking-name" className="font-semibold">{t('booking.details.name')}</label>
        <input {...field('name')} type="text" autoComplete="name" autoCapitalize="words" enterKeyHint="next" required minLength={2} maxLength={80} className={inputClass} />
        <FieldError name="name" errors={errors} />
      </div>
      <div>
        <label htmlFor="booking-phone" className="font-semibold">{t('booking.details.phone')}</label>
        <input {...field('phone')} type="tel" autoComplete="tel" inputMode="tel" enterKeyHint="next" required maxLength={40} placeholder="07xx xxx xxx" className={inputClass} />
        <FieldError name="phone" errors={errors} />
      </div>
      <div>
        <label htmlFor="booking-email" className="font-semibold">{t('booking.details.email')}</label>
        <input {...field('email')} type="email" autoComplete="email" autoCapitalize="none" spellCheck={false} enterKeyHint="next" required maxLength={254} className={inputClass} />
        <p className="mt-1 text-sm text-muted">{t('booking.details.emailHint')}</p>
        <FieldError name="email" errors={errors} />
      </div>
      <div>
        <label htmlFor="booking-note" className="font-semibold">
          {t('booking.details.note')} <span className="font-normal text-muted">{t('booking.details.optional')}</span>
        </label>
        <textarea {...field('note')} rows={3} maxLength={300} className={`${inputClass} py-2`} />
        <FieldError name="note" errors={errors} />
      </div>

      {errors.form && (
        <p role="alert" className="border-l-2 border-alert pl-3">
          {errors.form}
        </p>
      )}

      <p className="text-sm text-muted">
        {t('booking.details.legalBefore')}{' '}
        <Link to="/terms" className="underline underline-offset-2">{t('footer.legal.terms')}</Link>
        {t('booking.details.legalAnd')}
        <Link to="/privacy" className="underline underline-offset-2">{t('footer.legal.privacy')}</Link>
        {t('booking.details.legalAfter')}
      </p>

      <button
        type="submit"
        disabled={submitting}
        className="btn-primary min-h-14 px-8 text-lg"
      >
        {submitting ? t('booking.details.sending') : t('booking.details.submit')}
      </button>
    </form>
  )
}

function FieldError({ name, errors }: { name: keyof BookingForm; errors: BookingErrors }) {
  if (!errors[name]) return null
  return (
    <p id={`booking-${name}-error`} className="mt-1 text-sm font-semibold text-alert">
      {errors[name]}
    </p>
  )
}
