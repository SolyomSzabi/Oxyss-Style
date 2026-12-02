import { groupBy } from '../../../lib/appointmentList.js'
import { useMediaQuery } from '../../../lib/useMediaQuery.js'
import AppointmentCard from './AppointmentCard.jsx'

/**
 * A day's appointments, already filtered and sorted by time. Phones get one list in time
 * order; wide screens get one column per barber (when more than one barber has any).
 * `renderActions(appointment)` returns the action row for a card.
 */
export default function AppointmentList({ items, renderActions }) {
  const wide = useMediaQuery('(min-width: 64rem)')
  const columns = wide ? groupBy(items, (item) => item.barber_id) : []

  if (wide && columns.length > 1) {
    return (
      <div className="grid gap-4" style={{ gridTemplateColumns: `repeat(${columns.length}, minmax(0, 1fr))` }}>
        {columns.map((column) => (
          <section key={column.key} aria-label={column.items[0].barber_name} className="space-y-3">
            <h3 className="border-b-2 border-wall pb-1 text-lg font-bold">{column.items[0].barber_name}</h3>
            {column.items.map((item) => (
              <AppointmentCard key={item.id} appointment={item} actions={renderActions?.(item)} />
            ))}
          </section>
        ))}
      </div>
    )
  }

  return (
    <div className="space-y-3">
      {items.map((item) => (
        <AppointmentCard key={item.id} appointment={item} showBarber actions={renderActions?.(item)} />
      ))}
    </div>
  )
}
