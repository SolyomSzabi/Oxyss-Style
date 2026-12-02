import { useEffect, useState } from 'react'

const MINUTE = 60_000

/** The current time, updated just after every full minute (and when the tab comes back). */
export function useNow() {
  const [now, setNow] = useState(() => new Date())

  useEffect(() => {
    let timer
    function schedule() {
      timer = setTimeout(() => {
        setNow(new Date())
        schedule()
      }, MINUTE - (Date.now() % MINUTE) + 50)
    }
    schedule()
    const onReturn = () => {
      if (document.visibilityState === 'visible') setNow(new Date())
    }
    document.addEventListener('visibilitychange', onReturn)
    return () => {
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', onReturn)
    }
  }, [])

  return now
}
