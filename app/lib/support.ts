/**
 * Public support contact, configured with NEXT_PUBLIC_SUPPORT_EMAIL.
 * Returns null when unset or not a plausible email address, so every
 * surface (Welcome, Privacy, Terms) hides the mailto link instead of
 * rendering a broken one.
 */
export function normalizeSupportEmail(
  value: string | undefined,
): string | null {
  const trimmed = value?.trim();
  if (!trimmed || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) return null;
  return trimmed;
}

export const SUPPORT_EMAIL = normalizeSupportEmail(
  process.env.NEXT_PUBLIC_SUPPORT_EMAIL,
);
