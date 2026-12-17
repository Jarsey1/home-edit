"use client";

import type { ReactNode } from "react";

/**
 * Branded full-screen shell shared by the localized 404 (app/not-found.tsx)
 * and error boundary (app/error.tsx), matching the Welcome screen's card.
 */
export function BrandStatus({
  eyebrow,
  title,
  body,
  children,
}: {
  eyebrow: string;
  title: string;
  body: string;
  children: ReactNode;
}) {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-[430px] flex-col bg-cream px-6 pb-10 pt-[max(1.25rem,env(safe-area-inset-top))] sm:my-7 sm:min-h-[calc(100dvh-3.5rem)] sm:rounded-[40px] sm:border sm:border-line sm:pt-6 sm:shadow-[0_40px_90px_-35px_rgba(53,48,38,0.45)]">
      <div className="flex flex-1 flex-col items-center justify-center text-center">
        <div className="flex h-12 w-12 items-center justify-center rounded-full bg-olive text-cream">
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            className="h-6 w-6"
            aria-hidden="true"
          >
            <path d="M3.5 10.4 12 3.5l8.5 6.9" />
            <path d="M5.5 9.2V20a.8.8 0 0 0 .8.8h4.1v-6.2h3.2v6.2h4.1a.8.8 0 0 0 .8-.8V9.2" />
          </svg>
        </div>
        <p className="mt-7 text-[10px] font-medium uppercase tracking-[0.2em] text-muted">
          {eyebrow}
        </p>
        <h1 className="mt-2 font-serif text-[32px] leading-[1.08] tracking-[-0.02em] text-ink">
          {title}
        </h1>
        <p className="mt-3 max-w-[320px] text-[12px] leading-5 text-muted">
          {body}
        </p>
        <div className="mt-8 flex w-full max-w-[320px] flex-col gap-2.5">
          {children}
        </div>
      </div>
      <p className="mt-8 text-center text-[10px] font-medium uppercase tracking-[0.2em] text-muted">
        The Next Home Edit
      </p>
    </main>
  );
}

export const brandStatusPrimaryClass =
  "flex min-h-11 w-full items-center justify-center rounded-full bg-olive px-4 text-[12px] font-medium text-cream";

export const brandStatusSecondaryClass =
  "flex min-h-11 w-full items-center justify-center rounded-full border border-line bg-white/60 px-4 text-[12px] font-medium text-ink";
