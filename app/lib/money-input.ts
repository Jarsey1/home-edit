/**
 * Shared parsing/formatting for money text fields (price, HOA, budgets…).
 *
 * Blank means "unknown" (value: null, empty: true) — never zero. Anything
 * that is not a plain amount is an error (value: null, error set) so callers
 * can show an inline error instead of silently discarding the entry.
 * Shorthand like "850k" is intentionally not accepted: it never was, and
 * guessing at it would store a different amount than the user typed.
 */
export type MoneyParseResult = {
  value: number | null;
  empty: boolean;
  error: "invalid" | "negative" | null;
};

export type MoneyParseOptions = {
  min?: number;
  max?: number;
};

/** Requirement/fact keys whose values are dollar amounts. */
export const MONEY_FEATURE_KEYS = new Set([
  "price",
  "hoa",
  "monthlyOwnershipCost",
]);

export function isMoneyFeatureKey(key: string): boolean {
  return MONEY_FEATURE_KEYS.has(key);
}

const GROUPED_COMMA = /^\d{1,3}(,\d{3})+(\.\d+)?$/; // 850,000 / 1,250,000.50
// 1.250.000 / 1.250.000,50 — at least two dot groups, so a single
// "850.000" stays a decimal amount (850), as it always has in this app.
const GROUPED_DOT = /^\d{1,3}(\.\d{3}){2,}(,\d+)?$/;
const GROUPED_DOT_DECIMAL = /^\d{1,3}(\.\d{3})+,\d+$/; // 850.000,50
const PLAIN = /^(?:\d+(?:\.\d+)?|\.\d+)$/; // 850000 / 350.50 / .5
const DECIMAL_COMMA = /^\d+,\d+$/; // 350,50 (grouping above wins for 850,000)

export function parseMoneyInput(
  raw: string | number | null | undefined,
  options: MoneyParseOptions = {},
): MoneyParseResult {
  if (raw === null || raw === undefined) {
    return { value: null, empty: true, error: null };
  }
  if (typeof raw === "number") {
    if (!Number.isFinite(raw)) {
      return { value: null, empty: false, error: "invalid" };
    }
    return finish(raw, options);
  }

  // Internal spaces are only ever grouping ("850 000"); drop them.
  let text = raw.trim().replace(/\s/g, "");
  if (text === "") return { value: null, empty: true, error: null };

  let negative = false;
  if (text.startsWith("-") || text.startsWith("+")) {
    negative = text.startsWith("-");
    text = text.slice(1);
  }
  if (text.startsWith("$")) text = text.slice(1);
  if (text.startsWith("-") || text.startsWith("+")) {
    // "$-5" — sign after the currency mark.
    if (negative) return { value: null, empty: false, error: "invalid" };
    negative = text.startsWith("-");
    text = text.slice(1);
  }
  if (text === "") return { value: null, empty: false, error: "invalid" };

  let normalized: string | null = null;
  if (GROUPED_COMMA.test(text)) {
    normalized = text.replace(/,/g, "");
  } else if (GROUPED_DOT.test(text) || GROUPED_DOT_DECIMAL.test(text)) {
    // European grouping, optionally with a decimal comma: 1.250.000,50
    normalized = text.replace(/\./g, "").replace(",", ".");
  } else if (PLAIN.test(text)) {
    normalized = text;
  } else if (DECIMAL_COMMA.test(text)) {
    normalized = text.replace(",", ".");
  }
  if (normalized === null) {
    return { value: null, empty: false, error: "invalid" };
  }

  const parsed = Number(normalized);
  if (!Number.isFinite(parsed)) {
    return { value: null, empty: false, error: "invalid" };
  }
  return finish(negative ? -parsed : parsed, options);
}

function finish(value: number, options: MoneyParseOptions): MoneyParseResult {
  const min = options.min ?? 0;
  if (value < min) {
    return {
      value: null,
      empty: false,
      error: value < 0 ? "negative" : "invalid",
    };
  }
  if (options.max !== undefined && value > options.max) {
    return { value: null, empty: false, error: "invalid" };
  }
  return { value, empty: false, error: null };
}

/** Grouped display text for a known amount, e.g. 850000 → "850,000". */
export function formatMoneyInput(
  value: number | null | undefined,
): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return "";
  }
  return new Intl.NumberFormat("en-US", {
    maximumFractionDigits: 2,
  }).format(value);
}

/**
 * Live formatting while typing: group the integer part with commas as soon
 * as the digits are there ("850000" → "850,000"), preserving a trailing
 * decimal point, typed cents, a leading "$", and — importantly — invalid
 * text, so the field can report it instead of silently swallowing it.
 *
 * A single comma followed by one or two digits is left as typed: it is
 * either a decimal comma ("350,50") or grouping still being typed
 * ("850,00" on the way to "850,000"), and regrouping it would change the
 * amount under the user's fingers.
 */
export function formatMoneyInputText(raw: string): string {
  const text = raw.trimStart();
  if (text === "") return "";

  const prefixMatch = text.match(/^([+-]?\$?|\$[+-]?)\s*/);
  const prefix = prefixMatch ? prefixMatch[1] : "";
  const body = text.slice(prefixMatch ? prefixMatch[0].length : 0);
  if (body === "") return prefix;

  // Anything that is not digits/separators is left untouched for validation.
  if (!/^[\d.,\s]+$/.test(body)) return raw;
  const compact = body.replace(/\s/g, "");

  // Decimal comma or in-progress grouping: keep exactly what was typed.
  if (/^\d+,\d{0,2}$/.test(compact)) return prefix + compact;
  // European grouping (1.250.000,50): keep as typed; parsing understands
  // it and commit-time formatting normalizes it.
  if (/^\d{1,3}(\.\d{3}){2,}(,\d*)?$/.test(compact)) return prefix + compact;
  if (/^\d{1,3}(\.\d{3})+,\d*$/.test(compact)) return prefix + compact;

  const dotIndex = compact.indexOf(".");
  if (dotIndex !== -1) {
    if (compact.indexOf(".", dotIndex + 1) !== -1) return raw;
    const integer = compact.slice(0, dotIndex).replace(/,/g, "");
    const fraction = compact.slice(dotIndex + 1).replace(/,/g, "");
    if (!/^\d*$/.test(integer) || !/^\d*$/.test(fraction)) return raw;
    return `${prefix}${groupDigits(integer)}.${fraction}`;
  }

  const digits = compact.replace(/,/g, "");
  if (!/^\d+$/.test(digits)) return raw;
  return prefix + groupDigits(digits);
}

function groupDigits(digits: string): string {
  if (digits === "") return "";
  const trimmed = digits.replace(/^0+(?=\d)/, "");
  return trimmed.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}
