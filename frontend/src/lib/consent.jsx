import { createContext, useCallback, useContext, useMemo, useState } from 'react'

import { useHydrated } from './useHydrated.js'

/*
  Cookie / third-party consent. Only one optional category exists: Google content
  (the map embed and reviewer photos load from Google's servers). The choice is
  stored in localStorage; bumping VERSION asks everyone again.
*/
const STORAGE_KEY = 'oxyss_consent'
const VERSION = 1

const ConsentContext = createContext(null)

function readStored() {
  if (typeof window === 'undefined') return null
  try {
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY))
    return stored?.version === VERSION ? stored : null
  } catch {
    return null
  }
}

export function ConsentProvider({ children }) {
  const [consent, setConsent] = useState(readStored)
  const [settingsOpen, setSettingsOpen] = useState(false)
  // The prerendered page knows no choice yet: it neither asks nor loads anything.
  const hydrated = useHydrated()

  const choose = useCallback((google) => {
    const value = { version: VERSION, google, date: new Date().toISOString() }
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(value))
    } catch {
      // storage blocked: the choice still holds for this visit
    }
    setConsent(value)
    setSettingsOpen(false)
  }, [])

  const value = useMemo(
    () => ({
      decided: consent !== null,
      googleAllowed: hydrated && consent?.google === true,
      bannerOpen: hydrated && (consent === null || settingsOpen),
      choose,
      openSettings: () => setSettingsOpen(true),
    }),
    [consent, settingsOpen, choose, hydrated],
  )

  return <ConsentContext.Provider value={value}>{children}</ConsentContext.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export function useConsent() {
  const context = useContext(ConsentContext)
  if (!context) throw new Error('useConsent must be used inside ConsentProvider')
  return context
}
