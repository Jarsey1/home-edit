import { describe, expect, it } from "vitest";
import {
  authErrorKey,
  cleanAuthErrorFromUrl,
  isEmailNotConfirmed,
  isValidEmail,
  parseAuthReturnError,
  RESEND_COOLDOWN_SECONDS,
} from "../app/lib/auth";
import { en, es } from "../app/lib/i18n";

describe("authErrorKey", () => {
  it("maps invalid credentials by code and message", () => {
    expect(authErrorKey({ code: "invalid_credentials" })).toBe(
      "auth.errorInvalidCredentials",
    );
    expect(authErrorKey("Invalid login credentials")).toBe(
      "auth.errorInvalidCredentials",
    );
  });

  it("maps an existing user", () => {
    expect(authErrorKey({ code: "user_already_exists" })).toBe(
      "auth.errorUserExists",
    );
    expect(authErrorKey({ code: "email_exists" })).toBe(
      "auth.errorUserExists",
    );
    expect(authErrorKey("User already registered")).toBe(
      "auth.errorUserExists",
    );
  });

  it("maps a weak password", () => {
    expect(authErrorKey({ code: "weak_password" })).toBe(
      "auth.errorWeakPassword",
    );
    expect(
      authErrorKey("Password should be at least 6 characters."),
    ).toBe("auth.errorWeakPassword");
  });

  it("maps rate limits by code, status and message", () => {
    expect(authErrorKey({ code: "over_email_send_rate_limit" })).toBe(
      "auth.errorRateLimit",
    );
    expect(authErrorKey({ code: "over_request_rate_limit" })).toBe(
      "auth.errorRateLimit",
    );
    expect(authErrorKey({ message: "slow down", status: 429 })).toBe(
      "auth.errorRateLimit",
    );
    expect(
      authErrorKey(
        "For security purposes, you can only request this after 60 seconds.",
      ),
    ).toBe("auth.errorRateLimit");
    expect(authErrorKey("email rate limit exceeded")).toBe(
      "auth.errorRateLimit",
    );
  });

  it("maps email not confirmed", () => {
    expect(authErrorKey({ code: "email_not_confirmed" })).toBe(
      "auth.errorEmailNotConfirmed",
    );
    expect(isEmailNotConfirmed("Email not confirmed")).toBe(true);
    expect(isEmailNotConfirmed("Invalid login credentials")).toBe(false);
  });

  it("maps network failures", () => {
    expect(authErrorKey("Failed to fetch")).toBe("auth.errorNetwork");
    expect(authErrorKey(new TypeError("fetch failed"))).toBe(
      "auth.errorNetwork",
    );
  });

  it("maps invalid email, expired links and missing config", () => {
    expect(
      authErrorKey('Unable to validate email address: invalid format'),
    ).toBe("auth.errorInvalidEmail");
    expect(authErrorKey({ code: "otp_expired" })).toBe(
      "auth.errorLinkExpired",
    );
    expect(
      authErrorKey("Email link is invalid or has expired"),
    ).toBe("auth.errorLinkExpired");
    expect(authErrorKey("Account sync is not configured.")).toBe(
      "auth.errorNotConfigured",
    );
  });

  it("falls back to a generic translated error, never raw provider text", () => {
    expect(authErrorKey("some unexpected provider detail")).toBe(
      "auth.errorGeneric",
    );
    expect(authErrorKey(null)).toBe("auth.errorGeneric");
    expect(authErrorKey(undefined)).toBe("auth.errorGeneric");
  });

  it("accepts the AuthResult shape from app-data", () => {
    expect(
      authErrorKey({
        error: "Invalid login credentials",
        errorCode: "invalid_credentials",
      }),
    ).toBe("auth.errorInvalidCredentials");
  });
});

describe("parseAuthReturnError", () => {
  it("parses OAuth errors from the hash", () => {
    expect(
      parseAuthReturnError(
        "",
        "#error=access_denied&error_code=access_denied&error_description=User+cancelled",
      ),
    ).toBe("auth.errorOAuthCancelled");
  });

  it("parses OAuth errors from the query string", () => {
    expect(parseAuthReturnError("?error=server_error", "")).toBe(
      "auth.errorOAuth",
    );
  });

  it("maps an expired email link even when error=access_denied", () => {
    expect(
      parseAuthReturnError(
        "",
        "#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired",
      ),
    ).toBe("auth.errorLinkExpired");
  });

  it("returns null when there is no auth error", () => {
    expect(parseAuthReturnError("", "")).toBeNull();
    expect(parseAuthReturnError("?next=/homes", "#section")).toBeNull();
    expect(
      parseAuthReturnError("", "#access_token=abc&refresh_token=def"),
    ).toBeNull();
  });
});

describe("cleanAuthErrorFromUrl", () => {
  it("removes error params from query and hash", () => {
    expect(
      cleanAuthErrorFromUrl(
        "/",
        "?error=access_denied&error_description=nope",
        "#error_code=otp_expired",
      ),
    ).toBe("/");
  });

  it("preserves unrelated params and session tokens", () => {
    expect(
      cleanAuthErrorFromUrl(
        "/reset-password",
        "?next=/homes&error=access_denied",
        "#access_token=abc&error_description=expired&type=recovery",
      ),
    ).toBe(
      "/reset-password?next=%2Fhomes#access_token=abc&type=recovery",
    );
  });
});

describe("isValidEmail", () => {
  it("accepts ordinary addresses", () => {
    expect(isValidEmail("name@example.com")).toBe(true);
    expect(isValidEmail("  first.last+tag@sub.example.co  ")).toBe(true);
  });

  it("rejects malformed addresses", () => {
    for (const value of [
      "",
      "name",
      "name@",
      "name@example",
      "name @example.com",
      "name@@example.com",
      "@example.com",
      "name@example.c",
    ]) {
      expect(isValidEmail(value)).toBe(false);
    }
  });
});

describe("resend cooldown", () => {
  it("is 60 seconds", () => {
    expect(RESEND_COOLDOWN_SECONDS).toBe(60);
  });
});

describe("i18n parity", () => {
  it("has the same keys in English and Spanish", () => {
    expect(Object.keys(es).sort()).toEqual(Object.keys(en).sort());
  });

  it("uses the same placeholders in both languages", () => {
    const placeholders = (text: string) =>
      [...text.matchAll(/\{(\w+)\}/g)].map((match) => match[1]).sort();
    for (const key of Object.keys(en) as (keyof typeof en)[]) {
      expect(placeholders(es[key]), key).toEqual(placeholders(en[key]));
    }
  });
});
