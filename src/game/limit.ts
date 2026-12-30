/**
 * A deliberately small in-memory rate limiter. It is per instance, so it is a brake on
 * runaway clients, not a security control — see the "Limits" note in the README.
 */
const hits = new Map<string, { n: number; reset: number }>();

export function allow(key: string, max: number, windowMs: number): boolean {
  const now = Date.now();
  const row = hits.get(key);
  if (!row || now > row.reset) {
    // keep the map from growing without bound on a long-lived instance
    if (hits.size > 10_000) hits.clear();
    hits.set(key, { n: 1, reset: now + windowMs });
    return true;
  }
  row.n++;
  return row.n <= max;
}

/** best effort: proxies set this, and Render always does */
export function clientKey(req: Request): string {
  const fwd = req.headers.get("x-forwarded-for");
  return (fwd ? fwd.split(",")[0] : req.headers.get("x-real-ip"))?.trim() || "local";
}
