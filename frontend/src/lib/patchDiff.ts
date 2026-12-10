/**
 * The fields of `current` that differ from `original`, for a PATCH that sends only what
 * changed. Values are compared by content (objects such as { ro, hu, en } as a whole).
 */
export function patchDiff(original, current, fields) {
  const changes = {}
  for (const field of fields) {
    if (JSON.stringify(original[field] ?? null) !== JSON.stringify(current[field] ?? null)) {
      changes[field] = current[field] ?? null
    }
  }
  return changes
}
