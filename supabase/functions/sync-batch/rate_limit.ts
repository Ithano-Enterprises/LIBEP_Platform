/**
 * Optional per-device rate-limit mechanism. PENDING T04: no request limits are
 * approved, so this is disabled unless explicitly configured and the repository
 * contains no production numbers.
 *
 * Fixed window, in memory, per Edge Function instance. It is best effort only: separate
 * instances keep separate counts. A shared/durable limiter needs the T04 targets and an
 * infrastructure decision before it can replace this.
 */
export type RateDecision = { allowed: true } | { allowed: false; retryAfterSeconds: number };
export type RateLimiter = (key: string) => RateDecision;

export function createFixedWindowLimiter(
  maxRequests: number,
  windowMs: number,
  now: () => number = Date.now,
  maxKeys = 10_000,
): RateLimiter {
  for (const value of [maxRequests, windowMs, maxKeys]) {
    if (!Number.isSafeInteger(value) || value < 1) throw new RangeError("Invalid rate limit");
  }
  const windows = new Map<string, { start: number; count: number }>();
  return (key) => {
    const t = now();
    let entry = windows.get(key);
    if (!entry || t - entry.start >= windowMs) {
      // Bound memory: drop expired windows before admitting a new key.
      if (!entry && windows.size >= maxKeys) {
        for (const [k, v] of windows) if (t - v.start >= windowMs) windows.delete(k);
        if (windows.size >= maxKeys) return { allowed: false, retryAfterSeconds: 1 };
      }
      entry = { start: t, count: 0 };
      windows.set(key, entry);
    }
    if (entry.count >= maxRequests) {
      return {
        allowed: false,
        retryAfterSeconds: Math.max(1, Math.ceil((entry.start + windowMs - t) / 1000)),
      };
    }
    entry.count += 1;
    return { allowed: true };
  };
}
