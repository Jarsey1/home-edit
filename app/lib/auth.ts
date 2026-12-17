"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import type { TranslationKey } from "./i18n";

/** Seconds a confirmation resend stays disabled after an email is sent. */
export const RESEND_COOLDOWN_SECONDS = 60;

/** Minimum password length shown to users and enforced client-side. */
export const MIN_PASSWORD_LENGTH = 6;

export type AuthErrorLike =
  | string
  | {
      message?: string | null;
      code?: string | null;
      errorCode?: string | null;
      error?: string | null;
      status?: number | null;
      name?: string | null;
    }
  | null
  | undefined;

function errorParts(error: AuthErrorLike): {
  message: string;
  code: string;
  status: number | null;
} {
  if (!error) return { message: "", code: "", status: null };
  if (typeof error === "string") {
    return { message: error, code: "", status: null };
  }
  return {
    message: error.message ?? error.error ?? "",
    code: error.code ?? error.errorCode ?? "",
    status: error.status ?? null,
  };
}

/**
 * Map a Supabase auth error (code first, message as fallback) to an i18n key
 * so raw English provider messages never reach the user. Unknown errors get
 * a generic, translated message instead of the provider text.
 */
export function authErrorKey(error: AuthErrorLike): TranslationKey {
  const { message, code, status } = errorParts(error);
  const text = `${code} ${message}`.toLowerCase();

  if (
    code === "email_not_confirmed" ||
    /email not confirmed/.test(text)
  ) {
    return "auth.errorEmailNotConfirmed";
  }
  if (
    code === "user_already_exists" ||
    code === "email_exists" ||
    /already (been )?registered|user already exists|email.*already.*(exists|in use)/.test(
      text,
    )
  ) {
    return "auth.errorUserExists";
  }
  if (
    code === "weak_password" ||
    /weak password|password should be at least|password is too (weak|short)/.test(
      text,
    )
  ) {
    return "auth.errorWeakPassword";
  }
  if (
    code === "invalid_credentials" ||
    /invalid login credentials|invalid credentials/.test(text)
  ) {
    return "auth.errorInvalidCredentials";
  }
  if (
    code === "over_email_send_rate_limit" ||
    code === "over_request_rate_limit" ||
    status === 429 ||
    /rate limit|too many (requests|attempts|emails)|only request this after/.test(text)
  ) {
    return "auth.errorRateLimit";
  }
  if (
    code === "otp_expired" ||
    /email link is invalid or has expired|link (is )?(invalid|expired)|token has expired|otp.*expired/.test(
      text,
    )
  ) {
    return "auth.errorLinkExpired";
  }
  if (
    code === "validation_failed" ||
    /unable to validate email|invalid email|email address.*invalid/.test(text)
  ) {
    return "auth.errorInvalidEmail";
  }
  if (
    /failed to fetch|fetch failed|network|load failed|connection (refused|reset|closed)|offline/.test(
      text,
    )
  ) {
    return "auth.errorNetwork";
  }
  if (/not configured/.test(text)) {
    return "auth.errorNotConfigured";
  }
  if (/access_denied|user (cancelled|canceled)|cancelled|canceled/.test(text)) {
    return "auth.errorOAuthCancelled";
  }
  if (/oauth|unsupported provider|provider is not enabled/.test(text)) {
    return "auth.errorOAuth";
  }
  return "auth.errorGeneric";
}

export function isEmailNotConfirmed(error: AuthErrorLike): boolean {
  return authErrorKey(error) === "auth.errorEmailNotConfirmed";
}

/** Client-side email shape check; the server remains the authority. */
export function isValidEmail(email: string): boolean {
  const trimmed = email.trim();
  if (trimmed.length === 0 || trimmed.length > 254) return false;
  if (/\s/.test(trimmed)) return false;
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(trimmed);
}

const AUTH_ERROR_PARAMS = ["error", "error_code", "error_description"] as const;

function paramsFrom(raw: string): URLSearchParams {
  return new URLSearchParams(raw.replace(/^[?#]/, ""));
}

/**
 * Supabase returns OAuth / email-link failures as error params in the query
 * string and/or the URL hash (e.g. #error=access_denied&error_code=...).
 * Returns the i18n key to surface, or null when there is no auth error.
 */
export function parseAuthReturnError(
  search: string,
  hash: string,
): TranslationKey | null {
  for (const params of [paramsFrom(search), paramsFrom(hash)]) {
    const error = params.get("error");
    const code = params.get("error_code");
    const description = params.get("error_description");
    if (!error && !code) continue;
    const combined = `${error ?? ""} ${code ?? ""} ${description ?? ""}`;
    const key = authErrorKey({ message: combined, code });
    // A bare OAuth failure with no more specific mapping still deserves the
    // OAuth-specific message rather than the generic one.
    return key === "auth.errorGeneric" ? "auth.errorOAuth" : key;
  }
  return null;
}

/**
 * Remove only the auth error params from a URL, preserving everything else
 * (including session tokens Supabase still needs to read from the hash).
 */
export function cleanAuthErrorFromUrl(
  pathname: string,
  search: string,
  hash: string,
): string {
  const query = paramsFrom(search);
  const fragment = paramsFrom(hash);
  for (const name of AUTH_ERROR_PARAMS) {
    query.delete(name);
    fragment.delete(name);
  }
  const queryString = query.toString();
  const hashString = fragment.toString();
  return `${pathname}${queryString ? `?${queryString}` : ""}${
    hashString ? `#${hashString}` : ""
  }`;
}

/**
 * OAuth/email-link return errors live in the URL, an external store React
 * does not own, so they are read through useSyncExternalStore: null on the
 * server, parsed once on the client after mount, and stripped from the URL
 * so a refresh or shared link does not replay the error.
 */
let returnErrorState: TranslationKey | null = null;
let returnErrorChecked = false;
const returnErrorListeners = new Set<() => void>();

function subscribeToReturnError(listener: () => void) {
  returnErrorListeners.add(listener);
  if (!returnErrorChecked) {
    returnErrorChecked = true;
    const { pathname, search, hash } = window.location;
    const found = parseAuthReturnError(search, hash);
    if (found) {
      returnErrorState = found;
      window.history.replaceState(
        null,
        "",
        cleanAuthErrorFromUrl(pathname, search, hash),
      );
      queueMicrotask(() => {
        for (const notify of returnErrorListeners) notify();
      });
    }
  }
  return () => {
    returnErrorListeners.delete(listener);
  };
}

export function useAuthReturnError(): TranslationKey | null {
  return useSyncExternalStore(
    subscribeToReturnError,
    () => returnErrorState,
    () => null,
  );
}

/** Countdown hook for the confirmation-email resend button. */
export function useResendCooldown() {
  const [secondsLeft, setSecondsLeft] = useState(0);

  useEffect(() => {
    if (secondsLeft <= 0) return;
    const timer = window.setTimeout(
      () => setSecondsLeft((value) => Math.max(0, value - 1)),
      1000,
    );
    return () => window.clearTimeout(timer);
  }, [secondsLeft]);

  return {
    secondsLeft,
    startCooldown: () => setSecondsLeft(RESEND_COOLDOWN_SECONDS),
    clearCooldown: () => setSecondsLeft(0),
  };
}
