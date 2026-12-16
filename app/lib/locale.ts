export type Locale = "en" | "es";

export const LOCALE_COOKIE = "nhe-lang";

export function isLocale(value: unknown): value is Locale {
  return value === "en" || value === "es";
}

/**
 * Pick the app locale from an Accept-Language header for a first visit
 * (no saved cookie choice yet). Only English and Spanish are supported;
 * anything else falls back to English. Entries are compared by q-value,
 * with header order breaking ties, and q=0 means "not acceptable".
 */
export function localeFromAcceptLanguage(
  header: string | null | undefined,
): Locale {
  if (!header) return "en";

  let best: { locale: Locale; quality: number; index: number } | null = null;

  const entries = header.split(",");
  for (let index = 0; index < entries.length; index++) {
    const [tagPart, ...params] = entries[index].split(";");
    const primary = tagPart?.trim().toLowerCase().split(/[-_]/)[0];
    if (!isLocale(primary)) continue;

    let quality = 1;
    for (const param of params) {
      const [name, rawValue] = param.split("=").map((part) => part.trim());
      if (name?.toLowerCase() === "q") {
        const parsed = Number.parseFloat(rawValue ?? "");
        quality = Number.isFinite(parsed)
          ? Math.min(1, Math.max(0, parsed))
          : 0;
      }
    }
    if (quality <= 0) continue;

    if (
      !best ||
      quality > best.quality ||
      (quality === best.quality && index < best.index)
    ) {
      best = { locale: primary, quality, index };
    }
  }

  return best?.locale ?? "en";
}
