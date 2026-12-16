"use client";

import { useAppData } from "../../lib/app-data";
import { formatPriceOrPending } from "../../lib/homes";
import { useI18n } from "../../lib/i18n";
import { PropertyPhoto } from "../property-photo";
import { ChevronRightIcon, PlusIcon } from "../icons";

export function HomesScreen({
  onOpenProperty,
  onCompare,
  onAddHome,
}: {
  onOpenProperty: (homeId: string) => void;
  onCompare: () => void;
  onAddHome: () => void;
}) {
  const { homes, getScoreForHome } = useAppData();
  const { t, locale, number } = useI18n();
  const saved = homes.filter((home) => home.saved);
  const list = saved.length > 0 ? saved : homes;

  return (
    <div className="flex flex-1 flex-col">
      <header className="px-6 pt-8">
        <p className="text-[10px] font-medium uppercase tracking-[0.2em] text-muted">
          {t("homes.eyebrow")}
        </p>
        <h1 className="mt-1 font-serif text-[31px] leading-none tracking-[-0.02em] text-ink">
          {t("homes.title")}
        </h1>
        <p className="mt-2 text-[11px] leading-5 text-muted">{t("homes.intro")}</p>
        <div className="mt-4 flex gap-2">
          <button
            type="button"
            onClick={onAddHome}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-full bg-olive px-4 text-[11px] font-medium text-cream focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-olive/40"
          >
            <PlusIcon className="h-4 w-4" />
            {t("homes.addHome")}
          </button>
          {list.length > 1 && (
            <button
              type="button"
              onClick={onCompare}
              className="min-h-10 rounded-full border border-line bg-white/60 px-4 text-[11px] font-medium text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-olive/40"
            >
              {t("homes.compare")}
            </button>
          )}
        </div>
      </header>

      <div className="px-6 pb-9 pt-5">
        {list.length === 0 ? (
          <div className="rounded-[22px] border border-line bg-white/55 px-4 py-6 text-center">
            <p className="text-[13px] font-medium text-ink">{t("homes.emptyTitle")}</p>
            <p className="mt-1 text-[11px] leading-5 text-muted">{t("homes.emptyBody")}</p>
          </div>
        ) : (
          <ul className="space-y-3">
            {list.map((home) => {
              const score = getScoreForHome(home.id);
              return (
                <li key={home.id}>
                  <button
                    type="button"
                    onClick={() => onOpenProperty(home.id)}
                    aria-label={t("common.view", { address: home.address })}
                    className="flex w-full items-center gap-3 rounded-[22px] border border-line bg-white/55 p-3 text-left transition-colors hover:bg-parchment/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-olive/30"
                  >
                    <PropertyPhoto
                      home={home}
                      className="h-16 w-20 shrink-0 rounded-2xl border border-line/70"
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-serif text-[17px] leading-tight text-ink">
                        {home.address}
                      </span>
                      <span className="mt-0.5 block truncate text-[10px] text-muted">
                        {home.city || t("common.cityToConfirm")}
                      </span>
                      <span className="mt-1.5 block text-[11px] tabular-nums text-ink/85">
                        {formatPriceOrPending(home.price, locale)}
                        {home.beds > 0 && ` · ${home.beds} ${t("common.beds")}`}
                        {home.baths > 0 && ` · ${home.baths} ${t("common.baths")}`}
                        {home.sqft > 0 && (
                          <span className="whitespace-nowrap">
                            {` · ${number(home.sqft)} ${t("common.sqft")}`}
                          </span>
                        )}
                      </span>
                      {score && score.scoreRounded !== null && (
                        <span className="mt-1 inline-block rounded-full bg-olive/10 px-2 py-0.5 text-[9px] font-medium text-olive">
                          {t("common.match", { percent: score.scoreRounded })}
                        </span>
                      )}
                    </span>
                    <ChevronRightIcon className="h-4 w-4 shrink-0 text-muted" />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
