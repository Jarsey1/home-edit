"use client";

import type { ReactNode } from "react";

/**
 * Inline field error: clay, at least 11px. Pair with aria-invalid and
 * aria-describedby={id} on the field it describes.
 */
export function FieldError({
  id,
  children,
  className = "",
  alert = false,
}: {
  id?: string;
  children: ReactNode;
  className?: string;
  alert?: boolean;
}) {
  if (!children) return null;
  return (
    <p
      id={id}
      role={alert ? "alert" : undefined}
      className={`text-[11px] leading-4 text-clay ${className}`}
    >
      {children}
    </p>
  );
}
