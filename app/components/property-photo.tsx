"use client";

import { useState } from "react";
import { HouseIllustration } from "./house-illustration";
import type { Home } from "../lib/homes";
import { useI18n } from "../lib/i18n";

export function PropertyPhoto({
  home,
  className = "",
  imageClassName = "",
  filter = true,
}: {
  home: Home;
  className?: string;
  imageClassName?: string;
  filter?: boolean;
}) {
  const { t } = useI18n();
  const [streetViewLoaded, setStreetViewLoaded] = useState(false);
  const [streetViewFailed, setStreetViewFailed] = useState(false);

  if (home.photo) {
    return (
      <span className={["block overflow-hidden bg-sand", className].join(" ")}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={home.photo}
          alt={t("property.photoAlt", { address: home.address })}
          className={["h-full w-full object-cover", imageClassName].join(" ")}
        />
      </span>
    );
  }

  // No user photo: try the Street View proxy (cost-capped server-side).
  // The illustration stays visible until the photo actually loads, and
  // remains if Street View has no panorama or is disabled/capped.
  const streetViewSrc = `/api/street-view?address=${encodeURIComponent(
    home.address,
  )}&city=${encodeURIComponent(home.city)}`;

  return (
    <span className={["relative block overflow-hidden", className].join(" ")}>
      <span
        className="block h-full w-full"
        style={filter ? { filter: home.imageFilter } : undefined}
        aria-hidden={streetViewLoaded || undefined}
      >
        <HouseIllustration className="h-full w-full" />
      </span>
      {!streetViewFailed ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={streetViewSrc}
          alt={t("property.photoAlt", { address: home.address })}
          loading="lazy"
          onLoad={() => setStreetViewLoaded(true)}
          onError={() => setStreetViewFailed(true)}
          className={[
            "absolute inset-0 h-full w-full object-cover transition-opacity duration-300",
            streetViewLoaded ? "opacity-100" : "opacity-0",
            imageClassName,
          ].join(" ")}
        />
      ) : null}
    </span>
  );
}
