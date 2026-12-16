export const INSTALL_DISMISSED_KEY = "home-edit-install-dismissed";
export const INSTALL_DISMISS_MS = 30 * 24 * 60 * 60 * 1000;

/** iPhone/iPad Safari (not Chrome/Firefox/Edge/Opera on iOS, which can't install). */
export function isIosSafari(userAgent: string, maxTouchPoints = 0): boolean {
  const isIosDevice =
    /iPhone|iPad|iPod/.test(userAgent) ||
    // iPadOS 13+ reports as Macintosh but has touch.
    (/Macintosh/.test(userAgent) && maxTouchPoints > 1);
  if (!isIosDevice) return false;
  if (/CriOS|FxiOS|EdgiOS|OPiOS|OPT\//.test(userAgent)) return false;
  return /Safari/.test(userAgent);
}

export function isStandaloneDisplay(
  displayModeStandalone: boolean,
  navigatorStandalone: boolean | undefined,
): boolean {
  return displayModeStandalone || navigatorStandalone === true;
}

export function isDismissedRecently(
  dismissedAt: string | null,
  now: number,
): boolean {
  if (!dismissedAt) return false;
  const at = Number(dismissedAt);
  if (!Number.isFinite(at) || at <= 0) return false;
  return now - at < INSTALL_DISMISS_MS;
}

export type InstallPromptKind = "native" | "ios" | null;

export function installPromptKind(input: {
  standalone: boolean;
  dismissed: boolean;
  hasNativePrompt: boolean;
  iosSafari: boolean;
}): InstallPromptKind {
  if (input.standalone || input.dismissed) return null;
  if (input.hasNativePrompt) return "native";
  if (input.iosSafari) return "ios";
  return null;
}
