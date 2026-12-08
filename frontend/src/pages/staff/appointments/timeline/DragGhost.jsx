import { useTranslation } from 'react-i18next'

import { minuteToPx, PX_PER_MIN, toTime } from '../../../../lib/timeline.js'

/**
 * The picked-up booking at the (snapped) place it would land, inside the target column.
 * While dragging a refused place gets a red outline and the reason; after a valid drop the
 * ghost stays until Save or Cancel. `ghost` is the state of useTimelineDrag.
 */
export default function DragGhost({ ghost, barberName, rangeStart }) {
  const { t } = useTranslation('staff')
  const { appointment, target, verdict, phase } = ghost
  const refused = phase === 'dragging' && !verdict.ok && !verdict.same
  const height = appointment.duration_minutes * PX_PER_MIN

  return (
    <div
      data-testid="drag-ghost"
      data-refused={refused ? 'true' : 'false'}
      className={`pointer-events-none absolute inset-x-1 z-[8] overflow-hidden border-2 px-1.5 py-0.5 text-xs leading-tight font-semibold shadow-lg ${
        refused ? 'border-red-600 bg-red-50 text-red-900 outline-2 outline-red-600' : 'border-oxblood bg-white text-ink'
      }`}
      style={{ top: minuteToPx(target.minute, rangeStart), height }}
    >
      <span className="block truncate">{t('appointments.move.ghost', { time: toTime(target.minute), barber: barberName })}</span>
      {refused && verdict.reason && (
        <span className="block font-medium">{t(`appointments.move.reasons.${verdict.reason}`)}</span>
      )}
    </div>
  )
}
