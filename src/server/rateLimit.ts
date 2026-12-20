interface RateBucket {
  timestamps: number[];
}

const buckets = new Map<string, RateBucket>();

export function checkRateLimit(key: string, maxRequests: number, windowMs: number): {
  allowed: boolean;
  retryAfterSec: number;
} {
  const now = Date.now();
  const cutoff = now - windowMs;
  const existing = buckets.get(key) ?? { timestamps: [] };
  const recent = existing.timestamps.filter((t) => t > cutoff);

  if (recent.length >= maxRequests) {
    const oldest = recent[0] ?? now;
    const retryAfterSec = Math.max(1, Math.ceil((oldest + windowMs - now) / 1000));
    buckets.set(key, { timestamps: recent });
    return { allowed: false, retryAfterSec };
  }

  recent.push(now);
  buckets.set(key, { timestamps: recent });
  return { allowed: true, retryAfterSec: 0 };
}
