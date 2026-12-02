/*
  Maps a failed staff request to a translation key (namespace `staff`). The backend's
  English `detail` text is never shown to people. Status 0 means "no connection".
*/
export function errorKey(error) {
  switch (error?.status) {
    case 0:
      return 'errors.network'
    case 401:
      return 'errors.sessionEnded'
    case 403:
      return 'errors.forbidden'
    case 404:
      return 'errors.notFound'
    case 409:
      return 'errors.conflict'
    case 422:
      return 'errors.invalid'
    case 429:
      return 'errors.tooMany'
    default:
      return 'errors.generic'
  }
}

/**
 * Like errorKey, for a move: a 429 that says the booking itself was moved too often is not
 * the general "too many requests" (the server's code is `move_limit_reached`).
 */
export function moveErrorKey(error) {
  if (error?.status === 429 && error.detail === 'move_limit_reached') return 'errors.moveLimit'
  return errorKey(error)
}
