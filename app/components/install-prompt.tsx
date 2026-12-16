"use client";

import { useEffect, useRef, useState } from "react";
import {
  INSTALL_DISMISSED_KEY,
  installPromptKind,
  isDismissedRecently,
  isIosSafari,
  isStandaloneDisplay,
  type InstallPromptKind,
} from "../lib/install-prompt";
import { useI18n } from "../lib/i18n";
import { XIcon } from "./icons";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

function IosShareIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="inline h-4 w-4 shrink-0 align-[-3px] text-olive"
    >
      <path d="M12 15V4" />
      <path d="m8 7 4-4 4 4" />
      <path d="M6 11H5a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-6a2 2 0 0 0-2-2h-1" />
    </svg>
  );
}

export function InstallPrompt() {
  const { t } = useI18n();
  const [kind, setKind] = useState<InstallPromptKind>(null);
  const [visible, setVisible] = useState(false);
  const deferredPrompt = useRef<BeforeInstallPromptEvent | null>(null);

  useEffect(() => {
    const standalone = isStandaloneDisplay(
      window.matchMedia("(display-mode: standalone)").matches,
      (window.navigator as Navigator & { standalone?: boolean }).standalone,
    );
    let dismissed = false;
    try {
      dismissed = isDismissedRecently(
        window.localStorage.getItem(INSTALL_DISMISSED_KEY),
        Date.now(),
      );
    } catch {
      // Storage unavailable (private mode): still allow the prompt once.
    }
    if (standalone || dismissed) return;

    const iosSafari = isIosSafari(
      window.navigator.userAgent,
      window.navigator.maxTouchPoints,
    );
    let delay: number | undefined;

    function schedule(next: InstallPromptKind) {
      if (!next) return;
      setKind(next);
      window.clearTimeout(delay);
      delay = window.setTimeout(() => setVisible(true), 1500);
    }

    function onBeforeInstallPrompt(event: Event) {
      event.preventDefault();
      deferredPrompt.current = event as BeforeInstallPromptEvent;
      schedule(
        installPromptKind({
          standalone,
          dismissed,
          hasNativePrompt: true,
          iosSafari,
        }),
      );
    }

    function onInstalled() {
      deferredPrompt.current = null;
      setVisible(false);
      setKind(null);
    }

    window.addEventListener("beforeinstallprompt", onBeforeInstallPrompt);
    window.addEventListener("appinstalled", onInstalled);
    schedule(
      installPromptKind({
        standalone,
        dismissed,
        hasNativePrompt: false,
        iosSafari,
      }),
    );

    return () => {
      window.clearTimeout(delay);
      window.removeEventListener("beforeinstallprompt", onBeforeInstallPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  function dismiss() {
    setVisible(false);
    setKind(null);
    try {
      window.localStorage.setItem(INSTALL_DISMISSED_KEY, String(Date.now()));
    } catch {
      // Ignore: prompt simply may return next visit.
    }
  }

  async function install() {
    const event = deferredPrompt.current;
    if (!event) return;
    await event.prompt();
    const choice = await event.userChoice;
    deferredPrompt.current = null;
    if (choice.outcome === "accepted") {
      setVisible(false);
      setKind(null);
    } else {
      dismiss();
    }
  }

  if (!kind || !visible) return null;

  return (
    <div
      role="region"
      aria-label={t("install.title")}
      className="pointer-events-none fixed inset-x-0 bottom-[calc(5.25rem+env(safe-area-inset-bottom))] z-40 mx-auto w-full max-w-[430px] px-4"
    >
      <div className="pointer-events-auto flex animate-[install-rise_0.35s_ease-out] items-start gap-3 rounded-[22px] border border-line bg-cream/95 p-3.5 shadow-[0_18px_45px_-18px_rgba(53,48,38,0.45)] backdrop-blur">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/icons/icon-192.png"
          alt=""
          width={44}
          height={44}
          className="h-11 w-11 shrink-0 rounded-[12px] border border-line"
        />
        <div className="min-w-0 flex-1">
          <p className="text-[13px] font-medium leading-tight text-ink">
            {t("install.title")}
          </p>
          <p className="mt-1 text-[11px] leading-4 text-muted">
            {t("install.subtitle")}
          </p>
          {kind === "native" ? (
            <button
              type="button"
              onClick={() => void install()}
              className="mt-2.5 min-h-9 rounded-full bg-olive px-4 text-[12px] font-medium text-cream transition-colors hover:bg-olive-deep focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-olive/40"
            >
              {t("install.button")}
            </button>
          ) : (
            <p className="mt-2 text-[11px] leading-5 text-ink">
              {t("install.iosStep1")} <IosShareIcon /> {t("install.iosStep2")}{" "}
              <span className="font-medium">{t("install.iosStep3")}</span>{" "}
              {t("install.iosStep4")}
            </p>
          )}
        </div>
        <button
          type="button"
          onClick={dismiss}
          aria-label={t("install.dismiss")}
          className="-mr-1 -mt-1 flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-muted transition-colors hover:bg-parchment hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-olive/40"
        >
          <XIcon className="h-4 w-4" />
        </button>
      </div>
      <style>{`@keyframes install-rise { from { opacity: 0; transform: translateY(10px); } to { opacity: 1; transform: translateY(0); } }`}</style>
    </div>
  );
}
