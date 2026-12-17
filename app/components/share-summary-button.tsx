"use client";

import { useEffect, useRef, useState } from "react";
import { useI18n } from "../lib/i18n";
import {
  buildCompareShareText,
  buildHomeShareText,
  shareOrCopy,
  type ShareHomeSummary,
} from "../lib/share-summary";
import { ShareIcon } from "./icons";

/**
 * Share a home (or comparison) summary — address, match %, estimated
 * monthly cost and the app link — via Web Share, with clipboard
 * fallback and "copied" feedback. Never shares private notes.
 */
export function ShareSummaryButton({
  homes,
  variant = "pill",
}: {
  homes: ShareHomeSummary[];
  variant?: "pill" | "icon";
}) {
  const { t, locale } = useI18n();
  const [message, setMessage] = useState("");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  async function share() {
    const appUrl = window.location.origin;
    const text =
      homes.length === 1
        ? buildHomeShareText(homes[0], appUrl, locale)
        : buildCompareShareText(homes, appUrl, locale);
    const title =
      homes.length === 1 ? homes[0].address : t("compare.share");
    const outcome = await shareOrCopy(text, title);
    if (outcome === "cancelled" || outcome === "shared") {
      setMessage("");
      return;
    }
    setMessage(
      outcome === "copied" ? t("share.copied") : t("share.failed"),
    );
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setMessage(""), 3000);
  }

  if (variant === "icon") {
    return (
      <span className="relative inline-flex">
        <button
          type="button"
          onClick={() => void share()}
          aria-label={t("property.share")}
          className="flex h-11 w-11 items-center justify-center rounded-full border border-cream/40 bg-cream/90 text-olive backdrop-blur transition-colors hover:bg-cream focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cream/70"
        >
          <ShareIcon className="h-[17px] w-[17px]" />
        </button>
        {message && (
          <span
            role="status"
            className="absolute right-0 top-full z-10 mt-2 whitespace-nowrap rounded-full bg-ink px-3 py-1.5 text-[10px] font-medium text-cream shadow-lg"
          >
            {message}
          </span>
        )}
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-2">
      <button
        type="button"
        onClick={() => void share()}
        disabled={homes.length === 0}
        className="inline-flex min-h-10 items-center gap-1.5 rounded-full border border-olive/25 bg-white/70 px-3.5 text-[11px] font-medium text-olive transition-colors hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-olive/40 disabled:opacity-50"
      >
        <ShareIcon className="h-3.5 w-3.5" />
        {t("compare.share")}
      </button>
      {message && (
        <span role="status" className="text-[10px] font-medium text-olive">
          {message}
        </span>
      )}
    </span>
  );
}
