import type { components, paths } from './schema'

/*
  Short names for the API's own types. schema.d.ts is generated (`npm run types`) from
  openapi.json, which the backend writes; a field renamed there is a type error here.
*/
type Schemas = components['schemas']

export type Lang = Schemas['Lang']
export type Barber = Schemas['BarberPublic']
export type Service = Schemas['ServicePublic']
export type ServiceCategory = Schemas['ServiceCategory']
export type Slot = Schemas['SlotPublic']
export type BookingRequest = Schemas['AppointmentCreate']
export type BookingConfirmation = Schemas['AppointmentPublic']
export type Appointment = Schemas['AppointmentBarber']
export type StaffBookingRequest = Schemas['BarberBookingCreate']
export type BarberAdmin = Schemas['BarberAdmin']
export type ServiceAdmin = Schemas['ServiceAdmin']
export type Break = Schemas['BreakOut']
export type Block = Schemas['BlockOut']
export type BlockedContact = Schemas['BlockedContact']
export type BlockedContactCreate = Schemas['BlockedContactCreate']
export type MoveRequest = Schemas['AppointmentMove']
export type Account = Schemas['AccountMe']
export type LoginAnswer = Schemas['TokenResponse']

type Json<T> = T extends { content: { 'application/json': infer Body } } ? Body : never

/** What `GET <path>` answers: Answer<'/barbers/{barber_id}/slots'>. */
export type Answer<Path extends string> = `/api${Path}` extends infer Key extends keyof paths
  ? paths[Key] extends { get: { responses: { 200: infer Ok } } }
    ? Json<Ok>
    : never
  : never
