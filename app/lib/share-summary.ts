import { formatPrice } from "./homes";
import type { Locale } from "./locale";

export type ShareHomeSummary = {
  address: string;
  city?: string | null;
  /** Match percent (0-100), or null when not scored / disqualified. */
  matchPercent: number | null;
  disqualified?: boolean;
  /** Estimated monthly cost, or null when unknown/partial. */
  monthlyCost: number | null;
  price?: number | null;
};

const copy = {
  en: {
    match: (percent: number) => `${percent}% match`,
    disqualified: "Confirmed dealbreaker",
    notScored: "Match not scored yet",
    monthly: (amount: string) => `Est. ${amount}/mo`,
    monthlyUnknown: "Monthly cost not estimated yet",
    price: (amount: string) => `Listed at ${amount}`,
    via: (url: string) => `Shared from The Next Home Edit: ${url}`,
    compareTitle: "Comparing homes in The Next Home Edit",
  },
  es: {
    match: (percent: number) => `${percent}% de coincidencia`,
    disqualified: "Condición eliminatoria confirmada",
    notScored: "Coincidencia aún sin evaluar",
    monthly: (amount: string) => `Est. ${amount}/mes`,
    monthlyUnknown: "Costo mensual aún sin estimar",
    price: (amount: string) => `Precio ${amount}`,
    via: (url: string) => `Compartido desde The Next Home Edit: ${url}`,
    compareTitle: "Comparando casas en The Next Home Edit",
  },
} as const;

function homeLine(home: ShareHomeSummary, locale: Locale): string {
  const text = copy[locale];
  const place = [home.address.trim(), home.city?.trim()]
    .filter(Boolean)
    .join(", ");
  const match = home.disqualified
    ? text.disqualified
    : home.matchPercent !== null && Number.isFinite(home.matchPercent)
      ? text.match(Math.round(home.matchPercent))
      : text.notScored;
  const monthly =
    home.monthlyCost !== null &&
    Number.isFinite(home.monthlyCost) &&
    home.monthlyCost > 0
      ? text.monthly(formatPrice(Math.round(home.monthlyCost), locale))
      : text.monthlyUnknown;
  const price =
    home.price !== null &&
    home.price !== undefined &&
    Number.isFinite(home.price) &&
    home.price > 0
      ? text.price(formatPrice(Math.round(home.price), locale))
      : null;
  return [place, match, monthly, price].filter(Boolean).join(" · ");
}

export function buildHomeShareText(
  home: ShareHomeSummary,
  appUrl: string,
  locale: Locale,
): string {
  return `${homeLine(home, locale)}\n${copy[locale].via(appUrl)}`;
}

export function buildCompareShareText(
  homes: ShareHomeSummary[],
  appUrl: string,
  locale: Locale,
): string {
  const lines = homes.map((home) => `• ${homeLine(home, locale)}`);
  return [copy[locale].compareTitle, ...lines, copy[locale].via(appUrl)].join(
    "\n",
  );
}

export type ShareOutcome = "shared" | "copied" | "cancelled" | "failed";

type ShareNavigator = {
  share?: (data: { title?: string; text?: string; url?: string }) => Promise<void>;
  clipboard?: { writeText: (text: string) => Promise<void> };
};

function legacyCopy(text: string): boolean {
  if (typeof document === "undefined") return false;
  try {
    const textarea = document.createElement("textarea");
    textarea.value = text;
    textarea.setAttribute("readonly", "");
    textarea.style.position = "fixed";
    textarea.style.opacity = "0";
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand("copy");
    textarea.remove();
    return ok;
  } catch {
    return false;
  }
}

/**
 * Web Share first, clipboard fallback. A user-dismissed share sheet
 * (AbortError) is "cancelled" and must not fall through to copying.
 */
export async function shareOrCopy(
  text: string,
  title: string,
  nav: ShareNavigator | undefined = typeof navigator === "undefined"
    ? undefined
    : (navigator as ShareNavigator),
): Promise<ShareOutcome> {
  if (nav?.share) {
    try {
      await nav.share({ title, text });
      return "shared";
    } catch (error) {
      if (
        error instanceof Error &&
        (error.name === "AbortError" || error.name === "NotAllowedError")
      ) {
        // NotAllowedError can also mean the share was blocked without a
        // user gesture; only AbortError is a definite dismissal. Treat
        // both as cancelled when there is no clipboard to fall back to,
        // otherwise try copying for NotAllowedError.
        if (error.name === "AbortError" || !nav.clipboard) {
          return "cancelled";
        }
      }
      // Fall through to clipboard on other share failures.
    }
  }
  if (nav?.clipboard) {
    try {
      await nav.clipboard.writeText(text);
      return "copied";
    } catch {
      // Fall through to the legacy path.
    }
  }
  return legacyCopy(text) ? "copied" : "failed";
}
