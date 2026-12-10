/*
  API answers known before the first render: fetched at build time, used for prerendering
  and sent along in the page so the browser starts from the same content. They can be as
  old as the last deploy, so useApi and usePriceList always fetch fresh ones as well.
*/
let answers: Record<string, unknown> = {}

export function setPrefetched(next: Record<string, unknown>) {
  answers = next
}

export function prefetched<T>(path: string): T | null {
  return (answers[path] as T | undefined) ?? null
}
