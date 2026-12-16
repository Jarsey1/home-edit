import { describe, expect, it } from "vitest";
import {
  INSTALL_DISMISS_MS,
  installPromptKind,
  isDismissedRecently,
  isIosSafari,
  isStandaloneDisplay,
} from "../app/lib/install-prompt";

const IPHONE_SAFARI =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1";
const IPHONE_CHROME =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/130.0 Mobile/15E148 Safari/604.1";
const IPAD_DESKTOP_UA =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15";
const ANDROID_CHROME =
  "Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Mobile Safari/537.36";

describe("isIosSafari", () => {
  it("detects iPhone Safari and touch iPadOS", () => {
    expect(isIosSafari(IPHONE_SAFARI)).toBe(true);
    expect(isIosSafari(IPAD_DESKTOP_UA, 5)).toBe(true);
    expect(isIosSafari(IPAD_DESKTOP_UA, 0)).toBe(false);
  });

  it("excludes iOS Chrome and Android", () => {
    expect(isIosSafari(IPHONE_CHROME)).toBe(false);
    expect(isIosSafari(ANDROID_CHROME)).toBe(false);
  });
});

describe("install prompt visibility", () => {
  it("never shows when installed or recently dismissed", () => {
    expect(isStandaloneDisplay(true, undefined)).toBe(true);
    expect(isStandaloneDisplay(false, true)).toBe(true);
    expect(isStandaloneDisplay(false, false)).toBe(false);
    expect(
      installPromptKind({
        standalone: true,
        dismissed: false,
        hasNativePrompt: true,
        iosSafari: true,
      }),
    ).toBeNull();
    expect(
      installPromptKind({
        standalone: false,
        dismissed: true,
        hasNativePrompt: true,
        iosSafari: false,
      }),
    ).toBeNull();
  });

  it("prefers native prompt, falls back to iOS steps, else hidden", () => {
    const base = { standalone: false, dismissed: false };
    expect(
      installPromptKind({ ...base, hasNativePrompt: true, iosSafari: true }),
    ).toBe("native");
    expect(
      installPromptKind({ ...base, hasNativePrompt: false, iosSafari: true }),
    ).toBe("ios");
    expect(
      installPromptKind({ ...base, hasNativePrompt: false, iosSafari: false }),
    ).toBeNull();
  });

  it("dismissal lasts 30 days", () => {
    const now = 1_800_000_000_000;
    expect(isDismissedRecently(String(now - 1000), now)).toBe(true);
    expect(isDismissedRecently(String(now - INSTALL_DISMISS_MS - 1), now)).toBe(
      false,
    );
    expect(isDismissedRecently(null, now)).toBe(false);
    expect(isDismissedRecently("junk", now)).toBe(false);
  });
});
