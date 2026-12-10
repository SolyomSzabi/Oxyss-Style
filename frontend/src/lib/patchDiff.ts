/**
 * The fields of `current` that differ from `original`, for a PATCH that sends only what
 * changed. Values are compared by content (objects such as { ro, hu, en } as a whole).
 */
export function patchDiff<T extends object>(original: T, current: T, fields: (keyof T)[]): Partial<T> {
  const changes: Partial<Record<keyof T, unknown>> = {}
  for (const field of fields) {
    if (JSON.stringify(original[field] ?? null) !== JSON.stringify(current[field] ?? null)) {
      changes[field] = current[field] ?? null
    }
  }
  return changes as Partial<T>
}
