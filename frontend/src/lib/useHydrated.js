import { useSyncExternalStore } from 'react'

const never = () => () => {}

/**
 * False while prerendering and while React takes over the prerendered page, true right
 * after. For anything the server cannot know: the time, storage, the visitor's choices.
 */
export function useHydrated() {
  return useSyncExternalStore(
    never,
    () => true,
    () => false,
  )
}
