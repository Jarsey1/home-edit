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

export type PhotoSource = "streetview" | "satellite";

/**
 * Which image to fetch given the Street View metadata status.
 * Gated/new communities often have no panorama (ZERO_RESULTS);
 * fall back to a satellite aerial so the home still gets a pic.
 */
export function photoSourceForMetadataStatus(
  status: string | undefined,
): PhotoSource {
  return status === "OK" ? "streetview" : "satellite";
}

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

/**
 * Whether an address looks complete enough to spend a Street View
 * lookup on: a street number followed by a street name, e.g.
 * "3685 W 85th Path". Partial typing ("3685", "3685 W") returns
 * false so the Add Home preview does not burn quota mid-keystroke.
 */
export function isCompleteStreetAddress(address: string | undefined): boolean {
  const trimmed = (address ?? "").trim().replace(/\s+/g, " ");
  if (trimmed.length < 8) return false;
  // Street number (optionally with a unit letter, e.g. "123A") plus at
  // least two more tokens: a direction/name and a suffix or name word.
  return /^\d{1,6}[a-z]?\s+\S+\s+\S+/i.test(trimmed);
}

/**
 * Preview image URL for the photo picker, or null when the address is
 * not complete enough yet. Callers debounce before using the result.
 */
export function streetViewPreviewSrc(
  address: string | undefined,
  city?: string,
): string | null {
  if (!isCompleteStreetAddress(address)) return null;
  const params = new URLSearchParams({ address: address!.trim() });
  if (city?.trim()) params.set("city", city.trim());
  return `/api/street-view?${params.toString()}`;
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
