/*
  /demo is the whole site over made-up data: requests are answered in the browser (src/demo)
  and nothing reaches the real server.
*/
export const isDemoPath = (pathname: string) => /^\/demo(\/|$)/.test(pathname)

export const IS_DEMO = typeof window !== 'undefined' && isDemoPath(window.location.pathname)
