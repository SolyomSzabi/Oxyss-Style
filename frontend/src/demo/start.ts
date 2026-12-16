import type { Account, LoginAnswer } from '../api/types.ts'
import { setTransport } from '../lib/api.ts'
import { addDays, shopNowTime, shopToday } from '../lib/dates.ts'
import { loadSession, saveSession } from '../lib/staffSession.ts'
import { dayHours, toMinutes } from '../lib/timeline.js'
import { type DemoData, makeDemoData } from './data.ts'
import { answer } from './server.ts'

const STORAGE_KEY = 'oxyss_demo'
const DELAY_MS = 120 // so loading states show, as they would with a real server

export type DemoRole = 'owner' | 'barber'

const ACCOUNTS: Record<DemoRole, Account> = {
  owner: { username: 'kata', barber_id: 'kata', barber_name: 'Kata', is_admin: true },
  barber: { username: 'alex', barber_id: 'alex', barber_name: 'Alex', is_admin: false },
}

function load(): DemoData {
  try {
    const stored = JSON.parse(sessionStorage.getItem(STORAGE_KEY) ?? 'null') as DemoData | null
    // Data stored by an older release may lack a list; it is made anew then.
    if (stored?.madeOn === shopToday() && Array.isArray(stored.blocked)) return stored
  } catch {
    // storage blocked or damaged: start over
  }
  return makeDemoData()
}

function store(data: DemoData) {
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(data))
  } catch {
    // storage blocked: the changes last until the page is loaded again
  }
}

// The "token" is just the role's name: there is nothing to protect in made-up data.
function login(role: DemoRole): LoginAnswer {
  return { access_token: role, token_type: 'bearer', expires_in: 24 * 60 * 60, account: ACCOUNTS[role] }
}

export function currentRole(): DemoRole {
  return loadSession()?.token === 'barber' ? 'barber' : 'owner'
}

/** The page has to load again after this one and resetDemo(), so every part starts over. */
export function switchRole(role: DemoRole) {
  saveSession(login(role))
}

export function resetDemo() {
  sessionStorage.removeItem(STORAGE_KEY)
}

/** Today while there is work left in it, otherwise the next open day. */
function dayToShow(): string {
  const enoughLeft = (date: string) => (dayHours(date)?.close ?? 0) - 2 * 60 > toMinutes(shopNowTime())
  let date = shopToday()
  if (!enoughLeft(date)) date = addDays(date, 1)
  while (!dayHours(date)) date = addDays(date, 1)
  return date
}

/** From here on every request is answered in this tab; the visitor is already signed in. */
export function startDemo() {
  // The bare address opens the calendar, the part that is hidden on the real site.
  if (/^\/demo(\/staff)?\/?$/.test(window.location.pathname)) {
    window.history.replaceState(null, '', `/demo/staff/appointments?date=${dayToShow()}`)
  }
  const data = load()
  if (!loadSession()) saveSession(login('owner'))

  setTransport(async (path, options) => {
    await new Promise((resolve) => setTimeout(resolve, DELAY_MS))
    if (path === '/auth/login') {
      // Any name and password will do; "alex" signs in as a barber without admin rights.
      const { username } = options.body as { username: string }
      return { status: 200, data: login(username.toLowerCase() === 'alex' ? 'barber' : 'owner') }
    }
    const account = options.token ? ACCOUNTS[options.token as DemoRole] : null
    const result = answer(data, account, path, options)
    if (options.method && options.method !== 'GET') store(data)
    return result
  })
}
