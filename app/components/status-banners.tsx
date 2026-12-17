"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useAppData } from "../lib/app-data";
import { useI18n } from "../lib/i18n";

/**
 * Online/offline + sync status banners, and service-worker registration.
 * A sync/save error is a banner over the working app — never a screen
 * that replaces it. Load failure with no device copy is handled by the
 * page's retry screen instead (accountLoadError).
 */
export function StatusBanners() {
  const {
    authError,
    retryAuth,
    accountSaveError,
    accountMirror,
    mirrorSaved,
    syncRetrying,
    retryAccountSync,
  } = useAppData();
  const { t } = useI18n();
  const online = useSyncExternalStore(
    (onChange) => {
      window.addEventListener("offline", onChange);
      window.addEventListener("online", onChange);
      return () => {
        window.removeEventListener("offline", onChange);
        window.removeEventListener("online", onChange);
      };
    },
    () => navigator.onLine,
    () => true,
  );
  const [showBackOnline, setShowBackOnline] = useState(false);
  const wasOffline = useRef(false);

  useEffect(() => {
    const goOffline = () => {
      wasOffline.current = true;
      setShowBackOnline(false);
    };
    const goOnline = () => {
      if (wasOffline.current) {
        wasOffline.current = false;
        setShowBackOnline(true);
      }
    };
    window.addEventListener("offline", goOffline);
    window.addEventListener("online", goOnline);
    return () => {
      window.removeEventListener("offline", goOffline);
      window.removeEventListener("online", goOnline);
    };
  }, []);

  useEffect(() => {
    if (!showBackOnline) return;
    const timer = window.setTimeout(() => setShowBackOnline(false), 4000);
    return () => window.clearTimeout(timer);
  }, [showBackOnline]);

  // Minimal offline shell. Production only: a dev service worker would
  // cache stale chunks and confuse hot reloads.
  useEffect(() => {
    if (process.env.NODE_ENV !== "production") return;
    if (!("serviceWorker" in navigator)) return;
    const register = () => {
      void navigator.serviceWorker
        .register("/sw.js", { scope: "/" })
        .catch((error) => {
          console.warn("Service worker registration failed:", error);
        });
    };
    if (document.readyState === "complete") {
      register();
      return;
    }
    window.addEventListener("load", register, { once: true });
    return () => window.removeEventListener("load", register);
  }, []);

  const retryButton = (onRetry: () => void) => (
    <button
      type="button"
      onClick={onRetry}
      disabled={syncRetrying}
      className="shrink-0 rounded-full border border-black/15 bg-white/60 px-3 py-1 text-[10px] font-semibold disabled:opacity-50"
    >
      {syncRetrying ? t("sync.retrying") : t("sync.retry")}
    </button>
  );

  const bannerClass =
    "mx-4 mt-3 flex items-center justify-between gap-3 rounded-xl border px-3 py-2 text-[10.5px] leading-4";

  return (
    <>
      {!online && (
        <div
          role="status"
          className={`${bannerClass} border-gold/35 bg-gold/10 text-[#6b5535]`}
        >
          <span>{t("sync.offline")}</span>
        </div>
      )}
      {online && showBackOnline && (
        <div
          role="status"
          className={`${bannerClass} border-olive/30 bg-olive/10 text-olive`}
        >
          <span>{t("sync.backOnline")}</span>
        </div>
      )}
      {authError && (
        <div
          role="alert"
          className={`${bannerClass} border-clay/30 bg-clay/[0.07] text-clay`}
        >
          <span>{t("sync.authError")}</span>
          {retryButton(retryAuth)}
        </div>
      )}
      {accountMirror && (
        <div
          role="alert"
          className={`${bannerClass} border-gold/35 bg-gold/10 text-[#6b5535]`}
        >
          <span>{t("sync.mirror")}</span>
          {retryButton(retryAccountSync)}
        </div>
      )}
      {!accountMirror && accountSaveError && (
        <div
          role="alert"
          className={`${bannerClass} border-clay/30 bg-clay/[0.07] text-clay`}
        >
          <span>
            {mirrorSaved ? t("sync.saveError") : t("sync.saveErrorNoMirror")}
          </span>
          {retryButton(retryAccountSync)}
        </div>
      )}
    </>
  );
}
