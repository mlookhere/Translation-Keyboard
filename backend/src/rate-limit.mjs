export function createRateLimiter({ maxRequests, windowMs, maxKeys = 10_000, now = Date.now }) {
  if (!Number.isSafeInteger(maxKeys) || maxKeys < 1) throw new Error("maxKeys must be a positive integer");
  const buckets = new Map();
  let nextSweep = 0;

  return function check(key) {
    const timestamp = now();
    if (timestamp >= nextSweep) {
      for (const [bucketKey, bucket] of buckets) {
        if (timestamp >= bucket.resetAt) buckets.delete(bucketKey);
      }
      nextSweep = timestamp + Math.min(windowMs, 1_000);
    }

    let current = buckets.get(key);
    if (!current || timestamp >= current.resetAt) {
      if (!current && buckets.size >= maxKeys) {
        return { allowed: false, remaining: 0, resetAt: nextSweep };
      }
      current = { count: 0, resetAt: timestamp + windowMs };
      buckets.set(key, current);
    }

    if (current.count >= maxRequests) return { allowed: false, remaining: 0, resetAt: current.resetAt };
    current.count += 1;
    return { allowed: true, remaining: maxRequests - current.count, resetAt: current.resetAt };
  };
}
