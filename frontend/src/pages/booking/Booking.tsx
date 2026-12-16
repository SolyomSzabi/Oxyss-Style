import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useSearchParams } from 'react-router'

import type { Answer, BookingConfirmation, BookingRequest, Lang } from '../../api/types.ts'
import PageHeader from '../../components/PageHeader.tsx'
import { ApiError, api } from '../../lib/api.ts'
import { parseServiceIds, pickServices } from '../../lib/bundle.ts'
import { useApi } from '../../lib/useApi.ts'
import BarberStep from './BarberStep.tsx'
import BookingDone from './BookingDone.tsx'
import BookingSummary, { type EditableStep } from './BookingSummary.tsx'
import DetailsStep, { type BookingErrors, type BookingForm } from './DetailsStep.tsx'
import ServiceStep from './ServiceStep.tsx'
import TimeStep from './TimeStep.tsx'

const STEPS = ['barber', 'service', 'time', 'details'] as const
const EMPTY_FORM: BookingForm = { name: '', phone: '', email: '', note: '' }
// Server field names -> form field names, for 422 messages.
const FIELD_OF: Partial<Record<string, keyof BookingForm>> = { customer_name: 'name', customer_phone: 'phone', customer_email: 'email', note: 'note' }

/*
  Stylist, services (?services=cut,color) and day live in the URL, so links like
  /booking?barber=x work and the back button behaves. The time stays in memory: after a reload it must be picked again,
  because it may have been taken meanwhile.
*/
export default function Booking() {
  const { t, i18n } = useTranslation()
  const [params, setParams] = useSearchParams()
  const [time, setTime] = useState<string | null>(null)
  const [slotPrice, setSlotPrice] = useState<number | null>(null)
  const [form, setForm] = useState(EMPTY_FORM)
  const [errors, setErrors] = useState<BookingErrors>({})
  const [submitting, setSubmitting] = useState(false)
  const [done, setDone] = useState<BookingConfirmation | null>(null)
  const [reloadKey, setReloadKey] = useState(0)
  const stepRef = useRef<HTMLHeadingElement>(null)

  const barbers = useApi<Answer<'/barbers'>>('/barbers')
  const barber = barbers.data?.find((b) => b.id === params.get('barber')) ?? null
  const services = useApi<Answer<'/barbers/{barber_id}/services'>>(
    barber ? `/barbers/${encodeURIComponent(barber.id)}/services` : null,
  )
  // ?service=x is the single-service link format from before bundles.
  const serviceIds = parseServiceIds(params.get('services') ?? params.get('service'))
  // Booked together in one slot; null until the customer confirmed the service step.
  const chosen = pickServices(services.data, serviceIds)
  // "Change" keeps the ticked services in the URL so the service step starts from them.
  const editingServices = params.get('step') === 'service'
  const date = barber && chosen && !editingServices ? params.get('date') : null

  const step: (typeof STEPS)[number] = !barber ? 'barber' : !chosen || editingServices ? 'service' : !date || !time ? 'time' : 'details'
  const stepIndex = STEPS.indexOf(step)

  // Bring the next step into view (and to screen readers) after the user's own choice;
  // not when data finishes loading on a deep link like /booking?barber=x.
  const userMoved = useRef(false)
  useEffect(() => {
    if (!userMoved.current) return
    userMoved.current = false
    stepRef.current?.focus({ preventScroll: true })
    stepRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }, [step])

  function choose(next: Partial<Record<'barber' | 'services' | 'service' | 'step' | 'date', string | null>>) {
    userMoved.current = true
    // Changing an earlier choice clears the ones after it.
    const updated = new URLSearchParams(params)
    for (const [key, value] of Object.entries(next)) {
      if (value === null) updated.delete(key)
      else updated.set(key, value)
    }
    setParams(updated)
    setTime(null)
    setSlotPrice(null)
  }

  // Ticks go into the current history entry (no new one), so the browser's Back from the
  // time step returns to the service step with them still ticked.
  function keepPicks(ids: string[]) {
    const updated = new URLSearchParams(params)
    updated.delete('service')
    if (ids.length > 0) {
      updated.set('services', ids.join(','))
      updated.set('step', 'service')
    } else {
      updated.delete('services')
      updated.delete('step')
    }
    setParams(updated, { replace: true })
  }

  function edit(target: EditableStep) {
    if (target === 'barber') choose({ barber: null, services: null, service: null, step: null, date: null })
    if (target === 'service') choose({ step: 'service', date: null })
    if (target === 'time') choose({ date: null })
  }

  async function submit() {
    if (!barber || !chosen || !date || !time) return
    setSubmitting(true)
    setErrors({})
    try {
      const body: BookingRequest = {
        barber_id: barber.id,
        service_ids: chosen.map((s) => s.id),
        date,
        time,
        customer_name: form.name.trim(),
        customer_phone: form.phone.trim(),
        customer_email: form.email.trim(),
        note: form.note.trim() || null,
        lang: i18n.resolvedLanguage as Lang,
      }
      setDone(await api<BookingConfirmation>('/appointments', { method: 'POST', body }))
      setForm(EMPTY_FORM)
      window.scrollTo({ top: 0 })
    } catch (error) {
      handleError(error)
    } finally {
      setSubmitting(false)
    }
  }

  function handleError(error: unknown) {
    const { status, detail } = error instanceof ApiError ? error : { status: 0, detail: null }
    if (status === 409) {
      // Someone else took the slot: back to the times, with fresh availability.
      userMoved.current = true
      setTime(null)
      setSlotPrice(null)
      setReloadKey((k) => k + 1)
      setErrors({ form: t('booking.errors.slotTaken') })
    } else if (status === 422 && Array.isArray(detail)) {
      const fieldErrors: BookingErrors = {}
      for (const item of detail as { loc?: string[] }[]) {
        const field = FIELD_OF[item.loc?.at(-1) ?? '']
        if (field) fieldErrors[field] = t(`booking.errors.${field}`)
      }
      setErrors(Object.keys(fieldErrors).length ? fieldErrors : { form: t('booking.errors.generic') })
    } else if (status === 403) {
      setErrors({ form: t('booking.errors.blocked') })
    } else if (status === 429) {
      setErrors({ form: t('booking.errors.tooMany') })
    } else {
      setErrors({ form: t('booking.errors.generic') })
    }
  }

  if (done) {
    return (
      <>
        <PageHeader title={t('booking.page.title')} />
        <div className="site-container py-14 md:py-20">
          <BookingDone appointment={done} />
        </div>
      </>
    )
  }

  return (
    <>
      <PageHeader title={t('booking.page.title')} intro={t('booking.page.intro')} />

      <div className="site-container grid gap-10 py-12 md:py-16 lg:grid-cols-[minmax(0,2fr)_minmax(18rem,1fr)] lg:gap-14">
        <div>
          <ol className="flex flex-wrap gap-x-6 gap-y-2 text-sm" aria-label={t('booking.page.progress')}>
            {STEPS.map((name, index) => (
              <li
                key={name}
                aria-current={index === stepIndex ? 'step' : undefined}
                className={`flex items-center gap-2 ${index === stepIndex ? 'font-semibold text-ink' : 'text-muted'}`}
              >
                <span
                  aria-hidden="true"
                  className={`flex h-7 w-7 items-center justify-center rounded-full text-sm tabular-nums ${
                    index < stepIndex ? 'bg-paper-2 text-ink' : index === stepIndex ? 'bg-ink text-bone' : 'border border-muted/40'
                  }`}
                >
                  {index + 1}
                </span>
                {t(`booking.steps.${name}`)}
              </li>
            ))}
          </ol>

          <section aria-labelledby="step-title" className="mt-8">
            <h2 id="step-title" ref={stepRef} tabIndex={-1} className="scroll-mt-24 text-3xl focus:outline-none md:text-4xl">
              {t(`booking.titles.${step}`)}
            </h2>
            {errors.form && step === 'time' && (
              <p role="alert" className="mt-4 border-l-2 border-alert pl-3 text-lg">{errors.form}</p>
            )}
            <div key={step} className="step-in mt-6">
              {step === 'barber' && (
                <BarberStep barbers={barbers} selectedId={barber?.id} onSelect={(id) => choose({ barber: id, services: null, service: null, step: null, date: null })} />
              )}
              {step === 'service' && (
                <ServiceStep
                  services={services}
                  selectedIds={serviceIds}
                  onPick={keepPicks}
                  onConfirm={(ids) => choose({ services: ids.join(','), service: null, step: null, date: null })}
                />
              )}
              {step === 'time' && barber && chosen && (
                <TimeStep
                  barberId={barber.id}
                  serviceIds={chosen.map((s) => s.id)}
                  date={date}
                  time={time}
                  reloadKey={reloadKey}
                  onSelectDate={(day) => choose({ date: day })}
                  onSelectTime={(slot, price) => {
                    userMoved.current = true
                    setTime(slot)
                    setSlotPrice(price)
                    setErrors({})
                  }}
                />
              )}
              {step === 'details' && (
                <DetailsStep
                  values={form}
                  errors={errors}
                  submitting={submitting}
                  onChange={(name, value) => setForm((f) => ({ ...f, [name]: value }))}
                  onSubmit={submit}
                />
              )}
            </div>
          </section>
        </div>

        {/* On a phone the summary sits under the steps; empty it would only push the page. */}
        <BookingSummary
          className={barber ? '' : 'hidden lg:block'}
          barber={barber} services={chosen} date={date} time={time} slotPrice={slotPrice} onEdit={edit} />
      </div>
    </>
  )
}
