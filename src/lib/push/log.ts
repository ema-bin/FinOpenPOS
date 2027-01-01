/** Logs operativos de push. Nunca incluyen endpoints, claves ni payloads completos. */

export function pushLog(
  event: string,
  details: Record<string, string | number | boolean | null | undefined> = {}
) {
  const safe: Record<string, string | number | boolean> = { event };
  for (const [key, value] of Object.entries(details)) {
    if (value == null) continue;
    if (/endpoint|p256dh|auth|private|secret|key/i.test(key)) continue;
    safe[key] = value;
  }
  console.info("[push]", safe);
}
