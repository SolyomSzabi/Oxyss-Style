import { useTranslation } from 'react-i18next'

import { localized } from '../../../../lib/format.ts'
import { toMinutes, minuteToPx, PX_PER_MIN } from '../../../../lib/timeline.js'
import { hatch } from './layout.js'

const TONES = {
  pending: 'border-muted bg-paper text-ink',
  confirmed: 'border-ink bg-ink text-bone',
  completed: 'border-leaf bg-leaf/15 text-ink',
  no_show: 'border-alert bg-alert/10 text-ink',
  cancelled: 'border-ink/40 bg-bone text-muted line-through',
}

// A block shows more lines the taller it is (2 px per minute).
const SHOW_NAME_PX = 38
const SHOW_SERVICE_PX = 56
const SHOW_STATUS_PX = 76

/**
 * One booking as a button in a barber's column. `lane`/`lanes` place overlapping bookings
 * side by side. `past` bookings are hatched, dimmed and labelled. `dragProps` (from the
 * drag hook) are spread on the button; `lifted` marks the block being dragged.
 */
export default function BookingBlock({
  appointment,
  rangeStart,
  lane,
  lanes,
  past,
  selected = false,
  lifted = false,
  dragProps = {},
  onSelect,
}) {
  const { t, i18n } = useTranslation('staff')
  const a = appointment
  const top = minuteToPx(toMinutes(a.time), rangeStart)
  const height = Math.max((toMinutes(a.end_time) - toMinutes(a.time)) * PX_PER_MIN, 16)
  const service = localized(a.service_name, i18n.resolvedLanguage)
  const name = a.customer_name || '—'
  const status = t(`status.${a.status}`, { defaultValue: a.status })
  const label = [
    `${a.time}–${a.end_time}`,
    name,
    service,
    status,
    past ? t('appointments.timeline.past') : null,
    a.barber_name,
  ]
    .filter(Boolean)
    .join(', ')

  return (
    <button
      type="button"
      aria-label={label}
      aria-haspopup="dialog"
      data-appointment-id={a.id}
      onClick={() => onSelect(a.id)}
      className={`absolute z-[5] flex flex-col overflow-hidden border px-1.5 py-0.5 text-left text-xs leading-tight select-none [-webkit-touch-callout:none] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-alert ${TONES[a.status] ?? TONES.confirmed} ${
        past ? 'opacity-60' : ''
      } ${selected ? 'ring-2 ring-oak' : ''} ${lifted ? 'opacity-40' : ''}`}
      style={{
        top,
        height,
        // Without this line two bookings in a row would look like one.
        borderBottomColor: 'var(--color-paper)',
        left: `calc(${(lane / lanes) * 100}% + 1px)`,
        width: `calc(${100 / lanes}% - 2px)`,
        ...(past ? hatch(a.status === 'confirmed' ? 'rgb(244 236 220 / 0.22)' : undefined) : null),
      }}
      {...dragProps}
    >
      <span className="flex items-baseline gap-1 font-semibold whitespace-nowrap">
        <span>{a.time}</span>
        {past && <span className="text-[0.65rem] font-medium tracking-wide uppercase">{t('appointments.timeline.past')}</span>}
      </span>
      {height >= SHOW_NAME_PX && <span className="truncate">{name}</span>}
      {height >= SHOW_SERVICE_PX && <span className="truncate opacity-80">{service}</span>}
      {height >= SHOW_STATUS_PX && <span className="truncate text-[0.7rem] tracking-wide uppercase opacity-80">{status}</span>}
    </button>
  )
}
