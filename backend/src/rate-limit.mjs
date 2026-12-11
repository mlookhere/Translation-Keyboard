export function createRateLimiter({ maxRequests, windowMs, now = Date.now }) {
  const buckets = new Map();
  let checks = 0;
  return function check(key) {
    const timestamp = now();
    checks += 1;
    if (checks % 256 === 0) {
      for (const [bucketKey, bucket] of buckets) {
        if (timestamp >= bucket.resetAt) buckets.delete(bucketKey);
      }
    }
    const current = buckets.get(key);
    if (!current || timestamp >= current.resetAt) {
      buckets.set(key, { count: 1, resetAt: timestamp + windowMs });
      return { allowed: true, remaining: maxRequests - 1, resetAt: timestamp + windowMs };
    }
    current.count += 1;
    if (current.count > maxRequests) return { allowed: false, remaining: 0, resetAt: current.resetAt };
    return { allowed: true, remaining: maxRequests - current.count, resetAt: current.resetAt };
  };
}
