/**
 * Limits wrong passwords per IP. Kept in memory: enough for one server instance, and it resets on deploy.
 */
const MAX_FAILURES = 10;
const WINDOW_MS = 15 * 60 * 1000;
const MAX_IPS = 10_000;

const attempts = new Map<string, { count: number; resetAt: number }>();

/**
 * X-Real-IP is set by Railway's proxy. Otherwise use the last X-Forwarded-For entry, the one added by the
 * nearest proxy: the first ones come from the client and could be changed on every try.
 */
export function clientIp(req: Request): string {
  return req.headers.get("x-real-ip")?.trim() || req.headers.get("x-forwarded-for")?.split(",").pop()?.trim() || "unknown";
}

/**
 * Counts one attempt before the password is checked, so parallel requests can't get past the limit.
 * Returns 0 when allowed, or how many seconds to wait.
 */
export function takeAttempt(ip: string, now = Date.now()): number {
  const cur = attempts.get(ip);
  if (cur && cur.resetAt > now) {
    if (cur.count >= MAX_FAILURES) return Math.ceil((cur.resetAt - now) / 1000);
    cur.count++;
    return 0;
  }
  if (attempts.size >= MAX_IPS) {
    for (const [k, v] of attempts) if (v.resetAt <= now) attempts.delete(k);
    // Still full: drop the oldest entry, so memory never grows without limit.
    if (attempts.size >= MAX_IPS) attempts.delete(attempts.keys().next().value!);
  }
  attempts.delete(ip);
  attempts.set(ip, { count: 1, resetAt: now + WINDOW_MS });
  return 0;
}

/** Right password: forget this IP's failures. */
export function clearAttempts(ip: string) {
  attempts.delete(ip);
}
