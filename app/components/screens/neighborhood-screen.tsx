"use client";

import { type Home } from "../../lib/homes";
import { useI18n } from "../../lib/i18n";
import { BackButton } from "../back-button";
import { MapPinIcon } from "../icons";

/**
 * Neighborhood data is not connected to a verified source yet.
 * Do not render placeholder scores, school names, drive times, flood or
 * safety claims as if they described this address. Facts the user enters
 * themselves (Edit home) are shown in Compare, which reads the same facts.
 */
export function NeighborhoodScreen({
  home,
  onBack,
}: {
  home: Home;
  onBack: () => void;
}) {
  const { t } = useI18n();
  const facts = home.facts ?? {};
  const entered: { label: string; value: string }[] = [];
  if (typeof facts.walkScore === "number") {
    entered.push({ label: t("neighborhood.walkScore"), value: String(facts.walkScore) });
  }
  if (typeof facts.schoolRating === "number") {
    entered.push({ label: t("compare.schoolRating"), value: String(facts.schoolRating) });
  }
  if (typeof facts.commuteMinutes === "number") {
    entered.push({ label: t("compare.commute"), value: String(facts.commuteMinutes) });
  }
  if (typeof facts.floodZone === "string" && facts.floodZone) {
    entered.push({ label: t("compare.floodZone"), value: facts.floodZone });
  }

  return (
    <div className="flex flex-1 flex-col">
      <header className="flex items-start gap-3 px-6 pt-8">
        <BackButton onClick={onBack} label={t("common.goBack")} />
        <div>
          <p className="text-[10px] font-medium uppercase tracking-[0.2em] text-muted">
            {t("neighborhood.eyebrow")}
          </p>
          <h1 className="mt-1 font-serif text-[31px] leading-none tracking-[-0.02em] text-ink">
            {t("neighborhood.title")}
          </h1>
        </div>
      </header>

      <div className="px-6 pb-9">
        <p className="mt-3 flex items-center gap-1.5 text-[11px] text-muted">
          <MapPinIcon className="h-3.5 w-3.5 text-olive/70" />
          {home.address} <span className="text-muted/50">·</span> {home.city}
        </p>

        <div
          role="note"
          className="mt-5 rounded-[22px] border border-gold/35 bg-gold/10 px-4 py-4"
        >
          <p className="text-[12px] font-medium text-ink">
            {t("neighborhood.unavailableTitle")}
          </p>
          <p className="mt-1.5 text-[11px] leading-5 text-muted">
            {t("neighborhood.unavailableBody")}
          </p>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-2.5">
          {[
            t("neighborhood.walkScore"),
            t("neighborhood.transit"),
            t("neighborhood.bikeable"),
            t("neighborhood.commute"),
          ].map((label) => (
            <div
              key={label}
              className="rounded-[18px] border border-line bg-white/50 px-4 py-3.5"
            >
              <p className="font-serif text-[24px] leading-none text-muted">—</p>
              <p className="mt-1.5 text-[10px] uppercase tracking-[0.1em] text-muted">
                {label} · {t("neighborhood.notAvailable")}
              </p>
            </div>
          ))}
        </div>

        {entered.length > 0 && (
          <section className="mt-4 rounded-[20px] border border-line bg-white/50 p-4">
            <h2 className="font-serif text-[18px] text-ink">
              {t("property.facts")}
            </h2>
            <dl className="mt-3 space-y-2">
              {entered.map((item) => (
                <div
                  key={item.label}
                  className="flex items-baseline justify-between gap-3 text-[11px]"
                >
                  <dt className="text-muted">{item.label}</dt>
                  <dd className="tabular-nums text-ink">{item.value}</dd>
                </div>
              ))}
            </dl>
          </section>
        )}
      </div>
    </div>
  );
}
