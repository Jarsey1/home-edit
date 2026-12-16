/**
 * Pure helpers for the Street View photo proxy: cost caps, kill switch,
 * and cache keys. Kept free of I/O so they can be unit-tested.
 *
 * Cost model: Google Street View Static is free for the first
 * 10,000 images/month, then $7 per 1,000. The daily cap (default
 * 300/day ≈ 9,000/month) keeps usage inside the free tier even if
 * every request were billable, and browser/CDN caching means repeat
 * views of the same home never re-bill.
 */

export const DEFAULT_DAILY_CAP = 300;
export const PER_IP_HOURLY_LIMIT = 60;

/** STREET_VIEW_ENABLED=false (or 0/no/off) turns the feature off. */
export function streetViewEnabled(value: string | undefined): boolean {
  if (value === undefined) return true;
  return !/^(false|0|no|off)$/i.test(value.trim());
}

/** Parse STREET_VIEW_DAILY_CAP; invalid or negative values use default. */
export function parseDailyCap(value: string | undefined): number {
  if (value === undefined) return DEFAULT_DAILY_CAP;
  const parsed = Number.parseInt(value, 10);
  if (!Number.isFinite(parsed) || parsed < 0) return DEFAULT_DAILY_CAP;
  return parsed;
}

/** Normalize an address for use as a cache key / location string. */
export function normalizeAddress(address: string, city?: string): string {
  return [address, city]
    .filter((part): part is string => Boolean(part?.trim()))
    .join(", ")
    .replace(/\s+/g, " ")
    .replace(/\s+,/g, ",")
    .trim()
    .toLowerCase();
}

/** UTC day key, e.g. "2026-12-16", for the daily counter. */
export function utcDayKey(now: Date): string {
  return now.toISOString().slice(0, 10);
}

/**
 * In-memory daily counter. Per-isolate on Cloudflare, so the true
 * global cap is cap × isolates — still bounded, and the hard ceiling
 * is the Google Cloud quota Jarsey sets on the API itself.
 */
export class DailyCap {
  private day = "";
  private count = 0;

  constructor(private readonly cap: number) {}

  /** Returns true and consumes one slot, or false when over cap. */
  tryConsume(now: Date): boolean {
    const day = utcDayKey(now);
    if (day !== this.day) {
      this.day = day;
      this.count = 0;
    }
    if (this.count >= this.cap) return false;
    this.count += 1;
    return true;
  }

  get used(): number {
    return this.count;
  }
}

/** Simple fixed-window per-IP rate limiter. */
export class IpRateLimiter {
  private readonly windows = new Map<string, { start: number; count: number }>();

  constructor(
    private readonly limit: number,
    private readonly windowMs: number,
  ) {}

  /** Returns true if the request is allowed. */
  allow(ip: string, now: number): boolean {
    const existing = this.windows.get(ip);
    if (!existing || now - existing.start >= this.windowMs) {
      this.windows.set(ip, { start: now, count: 1 });
      if (this.windows.size > 5000) {
        // Drop stale windows so the map cannot grow unbounded.
        for (const [key, value] of this.windows) {
          if (now - value.start >= this.windowMs) this.windows.delete(key);
        }
      }
      return true;
    }
    if (existing.count >= this.limit) return false;
    existing.count += 1;
    return true;
  }
}
