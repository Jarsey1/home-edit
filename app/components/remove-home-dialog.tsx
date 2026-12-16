"use client";

import { useEffect, useId, useRef } from "react";
import { useI18n } from "../lib/i18n";
import { XIcon } from "./icons";

export function RemoveHomeDialog({
  open,
  title,
  body,
  keepLabel,
  removeLabel,
  onCancel,
  onConfirm,
}: {
  open: boolean;
  title: string;
  body: string;
  keepLabel: string;
  removeLabel: string;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const { t } = useI18n();
  const titleId = useId();
  const bodyId = useId();
  const keepRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onCancel();
    };
    document.addEventListener("keydown", onKeyDown);
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    keepRef.current?.focus();
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previous;
    };
  }, [open, onCancel]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-ink/30 backdrop-blur-[2px] sm:items-center sm:p-6"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onCancel();
      }}
    >
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={bodyId}
        className="w-full max-w-[430px] overflow-hidden rounded-t-[28px] border border-line bg-cream shadow-[0_-20px_60px_-20px_rgba(36,34,31,0.45)] sm:rounded-[28px]"
      >
        <div className="flex items-start justify-between gap-3 px-5 pt-5">
          <h2
            id={titleId}
            className="font-serif text-[22px] leading-tight tracking-[-0.01em] text-ink"
          >
            {title}
          </h2>
          <button
            type="button"
            onClick={onCancel}
            aria-label={t("common.close")}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-line bg-parchment/70 text-muted transition-colors hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-olive/40"
          >
            <XIcon className="h-4 w-4" />
          </button>
        </div>
        <p id={bodyId} className="px-5 pt-2 text-[12px] leading-5 text-muted">
          {body}
        </p>
        <div className="flex gap-2 px-5 py-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
          <button
            ref={keepRef}
            type="button"
            onClick={onCancel}
            className="min-h-11 flex-1 rounded-full border border-line bg-white/70 text-[12px] font-medium text-ink transition-colors hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-olive/30"
          >
            {keepLabel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="min-h-11 flex-1 rounded-full bg-clay text-[12px] font-medium text-cream transition-colors hover:bg-clay/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-clay/40"
          >
            {removeLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
