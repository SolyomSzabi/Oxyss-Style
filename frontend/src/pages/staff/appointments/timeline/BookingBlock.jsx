import { useTranslation } from 'react-i18next'

import { localized } from '../../../../lib/format.ts'
import { toMinutes, minuteToPx, PX_PER_MIN } from '../../../../lib/timeline.js'

/** Who comes: a tint of the category's colour on the raised background, and its stripe. */
function categoryStyle(category) {
  const colour = category ? `var(--color-cat-${category})` : 'var(--color-bone-dim)'
  return {
    background: category ? `color-mix(in srgb, ${colour} 16%, var(--color-bone))` : 'var(--color-bone)',
    borderLeft: `5px solid ${colour}`,
  }
}

// How the booking stands, on top of the category colour.
const STATUS = {
  pending: 'border-dashed border-ink/50',
  confirmed: 'border-ink/25',
  completed: 'border-ink/25',
  no_show: 'border-2 border-alert',
  cancelled: 'border-ink/25 line-through',
}

// A block shows more lines the taller it is (2 px per minute).
const SHOW_NAME_PX = 38
const SHOW_SERVICE_PX = 56
const SHOW_STATUS_PX = 76
// Statuses worth a word on the block; "confirmed" is what almost every booking is.
const SAY_STATUS = new Set(['pending', 'completed', 'no_show', 'cancelled'])

/**
 * One booking as a button in a barber's column. `lane`/`lanes` place overlapping bookings
 * side by side. `category` colours it (men, women, children); `when` is 'past' (grey),
 * 'now' (gold ring) or 'future'. `dragProps` (from the drag hook) are spread on the button;
 * `lifted` marks the block being dragged.
 */
export default function BookingBlock({
  appointment,
  rangeStart,
  lane,
  lanes,
  category = null,
  when = 'future',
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
  const past = when === 'past'
  const status = t(`status.${a.status}`, { defaultValue: a.status })
  const label = [
    `${a.time}–${a.end_time}`,
    name,
    service,
    category ? t(`categories.${category}`) : null,
    status,
    past ? t('appointments.timeline.past') : null,
    when === 'now' ? t('appointments.timeline.now') : null,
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
      className={`absolute z-[5] flex flex-col overflow-hidden rounded-sm border px-1.5 py-0.5 text-left text-xs leading-tight text-ink select-none [-webkit-touch-callout:none] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-alert ${
        STATUS[a.status] ?? STATUS.confirmed
      } ${past ? 'grayscale' : ''} ${selected ? 'ring-2 ring-ink' : when === 'now' ? 'ring-2 ring-oak' : ''} ${
        lifted ? 'opacity-40' : ''
      }`}
      style={{
        top,
        height,
        left: `calc(${(lane / lanes) * 100}% + 1px)`,
        width: `calc(${100 / lanes}% - 2px)`,
        ...categoryStyle(category),
        ...(past ? { background: 'var(--color-paper-2)' } : null),
      }}
      {...dragProps}
    >
      <span className="flex w-full items-baseline gap-1 whitespace-nowrap">
        <span className="font-semibold">{a.time}</span>
        {/* Too short for a second line: the name goes next to the time. */}
        {height < SHOW_NAME_PX && <span className="truncate font-medium">{name}</span>}
        {a.status === 'completed' && (
          <span aria-hidden="true" className="font-bold">
            ✓
          </span>
        )}
        {when !== 'future' && (
          <span className={`ml-auto rounded-sm px-1 text-[0.65rem] font-semibold ${past ? '' : 'bg-oak'}`}>
            {t(past ? 'appointments.timeline.past' : 'appointments.timeline.now')}
          </span>
        )}
      </span>
      {height >= SHOW_NAME_PX && <span className="w-full truncate font-medium">{name}</span>}
      {height >= SHOW_SERVICE_PX && <span className="w-full truncate">{service}</span>}
      {height >= SHOW_STATUS_PX && SAY_STATUS.has(a.status) && (
        <span className="w-full truncate text-[0.7rem] font-semibold">{status}</span>
      )}
    </button>
  )
}
