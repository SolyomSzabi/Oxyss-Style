import type { Appointment, MoveRequest } from '../api/types.ts'
import type { ApiOptions } from './api.ts'

/*
  The request that moves an appointment, shared by the drag-and-drop bar and the move form.
  `target` is { barberId, date, time: 'HH:MM' }. `expected` is where the screen last saw the
  appointment: the server refuses (409) if it was moved or changed in the meantime.
*/
export interface MoveTarget {
  barberId: string
  date: string
  time: string
}

export function moveBody(
  appointment: Pick<Appointment, 'barber_id' | 'date' | 'time'>,
  target: MoveTarget,
): MoveRequest {
  return {
    target: { barber_id: target.barberId, date: target.date, time: target.time },
    expected: { barber_id: appointment.barber_id, date: appointment.date, time: appointment.time },
  }
}

/** POST the move as the signed-in staff member (`request` is useAuth().request). */
export function postMove(
  request: <T>(path: string, options?: ApiOptions) => Promise<T>,
  appointment: Appointment,
  target: MoveTarget,
) {
  return request<Appointment>(`/staff/appointments/${encodeURIComponent(appointment.id)}/move`, {
    method: 'POST',
    body: moveBody(appointment, target),
  })
}
