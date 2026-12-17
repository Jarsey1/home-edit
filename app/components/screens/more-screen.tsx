"use client";

import { useState, type ComponentType, type SVGProps } from "react";
import { useAppData } from "../../lib/app-data";
import { buildInfo, shortCommit } from "../../lib/build-info";
import { translateWishlistName, useI18n } from "../../lib/i18n";
import {
  authErrorKey,
  isEmailNotConfirmed,
  isValidEmail,
  MIN_PASSWORD_LENGTH,
  useResendCooldown,
} from "../../lib/auth";
import {
  BudgetIcon,
  CalendarIcon,
  ChevronRightIcon,
  HomesIcon,
  MapPinIcon,
  SettingsIcon,
  SparkleIcon,
} from "../icons";

type Row = {
  label: string;
  detail: string;
  Icon: ComponentType<SVGProps<SVGSVGElement>>;
  onClick: () => void;
};

function formatBuildTime(value: string, locale: "en" | "es") {
  const date = new Date(value);
  if (!value || Number.isNaN(date.getTime())) return "—";
  const formatted = new Intl.DateTimeFormat(locale, {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "UTC",
  }).format(date);
  return `${formatted} UTC`;
}

export function MoreScreen({
  onOpenHomes,
  onOpenWishlist,
  onOpenBudget,
  onOpenTour,
  onOpenNeighborhood,
  onOpenCities,
  onOpenSettings,
}: {
  onOpenHomes: () => void;
  onOpenWishlist: () => void;
  onOpenBudget: () => void;
  onOpenTour: () => void;
  onOpenNeighborhood: () => void;
  onOpenCities: () => void;
  onOpenSettings: () => void;
}) {
  const {
    savedCount,
    upcomingTours,
    topMatches,
    status,
    v2Synced,
    evaluationsSynced,
    activeWishlist,
    wishlistProgress,
    configured,
    user,
    authReady,
    accountSynced,
    accountSyncError,
    signIn,
    signInWithGoogle,
    signUp,
    signOut,
    resendConfirmation,
  } = useAppData();
  const { t, locale, setLocale } = useI18n();
  const topScored = topMatches[0];
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [authBusy, setAuthBusy] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [authMessage, setAuthMessage] = useState("");
  const [pendingEmail, setPendingEmail] = useState("");
  const [aboutOpen, setAboutOpen] = useState(false);
  const { secondsLeft, startCooldown, clearCooldown } = useResendCooldown();

  async function googleSignIn() {
    if (authBusy || googleBusy) return;
    setGoogleBusy(true);
    setAuthBusy(true);
    setAuthMessage("");
    const result = await signInWithGoogle();
    if (!result.ok) {
      setGoogleBusy(false);
      setAuthBusy(false);
      setAuthMessage(t(authErrorKey(result)));
    }
    // On success the browser is redirecting to Google; keep the busy state.
  }

  async function submitAccount(mode: "signin" | "signup") {
    if (authBusy) return;
    if (!email.trim() || !password) {
      setAuthMessage(t("more.accountFieldsRequired"));
      return;
    }
    if (!isValidEmail(email)) {
      setAuthMessage(t("auth.errorInvalidEmail"));
      return;
    }
    if (mode === "signup" && password.length < MIN_PASSWORD_LENGTH) {
      setAuthMessage(t("auth.errorWeakPassword"));
      return;
    }
    setAuthBusy(true);
    setAuthMessage("");
    const result =
      mode === "signin"
        ? await signIn(email, password)
        : await signUp(email, password);
    setAuthBusy(false);
    if (!result.ok) {
      if (isEmailNotConfirmed(result)) {
        clearCooldown();
        setPendingEmail(email.trim());
        setAuthMessage("");
      } else {
        setAuthMessage(t(authErrorKey(result)));
      }
      return;
    }
    if (result.confirmationRequired) {
      setPendingEmail(email.trim());
      setAuthMessage("");
      startCooldown();
      return;
    }
    setPendingEmail("");
    setPassword("");
    setAuthMessage(t("more.accountSynced"));
  }

  async function resendConfirmationEmail() {
    if (!pendingEmail || authBusy || secondsLeft > 0) return;
    setAuthBusy(true);
    setAuthMessage("");
    const result = await resendConfirmation(pendingEmail);
    setAuthBusy(false);
    if (result.ok) {
      setAuthMessage(t("more.confirmationResent"));
      startCooldown();
    } else {
      setAuthMessage(t(authErrorKey(result)));
      if (authErrorKey(result) === "auth.errorRateLimit") startCooldown();
    }
  }

  const searchRows: Row[] = [
    {
      label: t("more.compare"),
      detail:
        savedCount === 1
          ? t("common.savedHomeOne", { count: savedCount })
          : t("common.savedHomeMany", { count: savedCount }),
      Icon: HomesIcon,
      onClick: onOpenHomes,
    },
    {
      label: t("more.tourNotes"),
      detail: t("more.tourNotesDetail"),
      Icon: CalendarIcon,
      onClick: onOpenTour,
    },
    {
      label: t("more.neighborhood"),
      detail: t("more.neighborhoodDetail"),
      Icon: MapPinIcon,
      onClick: onOpenNeighborhood,
    },
    {
      label: t("more.cities"),
      detail: activeWishlist
        ? t("more.citiesDetailCount", {
            count: activeWishlist.excludedCities?.length ?? 0,
            name: translateWishlistName(activeWishlist.name, locale),
          })
        : t("more.citiesDetail"),
      Icon: MapPinIcon,
      onClick: onOpenCities,
    },
    {
      label: t("more.budget"),
      detail: t("more.budgetDetail"),
      Icon: BudgetIcon,
      onClick: onOpenBudget,
    },
    {
      label: t("more.scoring"),
      detail: t("more.scoringDetail"),
      Icon: SparkleIcon,
      onClick: onOpenWishlist,
    },
  ];


  const languageOptions = [
    { id: "en" as const, label: t("more.english") },
    { id: "es" as const, label: t("more.spanish") },
  ];

  return (
    <div className="flex flex-1 flex-col">
      <header className="px-6 pt-9">
        <div className="flex items-center justify-between">
          <p className="font-serif text-[19px] tracking-[-0.01em] text-ink">
            The Next Home Edit
          </p>
          <span className="h-2 w-2 rounded-full bg-olive" aria-hidden="true" />
        </div>

        <p className="mt-7 text-[10px] font-medium uppercase tracking-[0.2em] text-muted">
          {t("more.eyebrow")}
        </p>
        <h1 className="mt-1 font-serif text-[36px] leading-none tracking-[-0.02em] text-ink">
          {t("more.title")}
        </h1>
      </header>

      <div className="px-6 pb-9">
        <div className="mt-6 flex items-center justify-between gap-3 rounded-[20px] border border-line bg-white/50 px-4 py-3">
          <div className="min-w-0">
            <p className="text-[10px] font-medium uppercase tracking-[0.16em] text-muted">
              {t("more.language")}
            </p>
            <p className="mt-1 text-[10px] leading-4 text-muted">
              {t("more.languageHint")}
            </p>
          </div>

          <div
            role="group"
            aria-label={t("more.language")}
            className="flex shrink-0 rounded-full border border-line bg-parchment p-0.5"
          >
            {languageOptions.map((option) => {
              const active = locale === option.id;
              return (
                <button
                  key={option.id}
                  type="button"
                  lang={option.id}
                  onClick={() => setLocale(option.id)}
                  aria-pressed={active}
                  className={[
                    "min-h-9 rounded-full px-3 text-[10px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-olive/40",
                    active
                      ? "bg-olive text-cream shadow-sm"
                      : "text-muted hover:text-ink",
                  ].join(" ")}
                >
                  {option.label}
                </button>
              );
            })}
          </div>
        </div>

        <section className="mt-4 rounded-[20px] border border-line bg-white/50 px-4 py-4">
          <div className="flex items-center justify-between gap-3">
            <p className="text-[10px] font-medium uppercase tracking-[0.16em] text-muted">
              {t("more.account")}
            </p>
            <span
              aria-hidden="true"
              className={[
                "h-1.5 w-1.5 rounded-full",
                accountSynced
                  ? "bg-olive"
                  : accountSyncError
                    ? "bg-gold"
                    : "bg-muted/40",
              ].join(" ")}
            />
          </div>

          {user ? (
            <>
              <p className="mt-2 text-[11px] font-medium text-ink">
                {t("more.accountSignedInAs", { email: user.email ?? "" })}
              </p>
              <p className="mt-1 text-[10px] leading-4 text-muted">
                {accountSynced
                  ? t("more.accountSynced")
                  : accountSyncError
                    ? t("more.accountError")
                    : t("more.accountConnecting")}
              </p>
              <button
                type="button"
                onClick={() => void signOut()}
                className="mt-2.5 min-h-9 rounded-full border border-line bg-white/70 px-3 text-[10px] font-medium text-ink"
              >
                {t("more.signOut")}
              </button>
            </>
          ) : (
            <>
              <p className="mt-2 text-[10px] leading-4 text-muted">
                {t("more.accountHint")}
              </p>
              {!configured ? (
                <p className="mt-2 text-[10px] text-gold">
                  {t("more.accountUnavailable")}
                </p>
              ) : !authReady ? (
                <p className="mt-2 text-[10px] text-muted">
                  {t("more.accountConnecting")}
                </p>
              ) : (
                <form
                  noValidate
                  className="mt-3"
                  onSubmit={(event) => {
                    event.preventDefault();
                    void submitAccount("signin");
                  }}
                >
                  <button
                    type="button"
                    onClick={() => void googleSignIn()}
                    disabled={authBusy}
                    aria-busy={googleBusy}
                    className="flex min-h-11 w-full items-center justify-center gap-2 rounded-full border border-line bg-white/80 px-4 text-[11px] font-medium text-ink transition-colors hover:bg-white disabled:opacity-50"
                  >
                    <GoogleMark />
                    {googleBusy
                      ? t("welcome.googleBusy")
                      : t("more.continueGoogle")}
                  </button>
                  <div className="my-3 flex items-center gap-2" aria-hidden="true">
                    <span className="h-px flex-1 bg-line" />
                    <span className="text-[9px] uppercase tracking-[0.12em] text-muted">
                      {t("more.or")}
                    </span>
                    <span className="h-px flex-1 bg-line" />
                  </div>
                  <label htmlFor="account-email" className="sr-only">
                    {t("more.email")}
                  </label>
                  <input
                    id="account-email"
                    name="email"
                    type="email"
                    autoComplete="email"
                    inputMode="email"
                    autoCapitalize="none"
                    spellCheck={false}
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    placeholder={t("more.email")}
                    className="w-full rounded-xl border border-line bg-white/75 px-3 py-2.5 text-[11.5px] text-ink outline-none placeholder:text-muted/50 focus:border-olive/35 focus:ring-2 focus:ring-olive/15"
                  />
                  <label htmlFor="account-password" className="sr-only">
                    {t("more.password")}
                  </label>
                  <input
                    id="account-password"
                    name="password"
                    type="password"
                    autoComplete="current-password"
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    placeholder={t("more.password")}
                    className="mt-2 w-full rounded-xl border border-line bg-white/75 px-3 py-2.5 text-[11.5px] text-ink outline-none placeholder:text-muted/50 focus:border-olive/35 focus:ring-2 focus:ring-olive/15"
                  />
                  <p className="mt-1.5 text-[9px] text-muted">
                    {t("more.accountPasswordHint")}
                  </p>
                  <div className="mt-2.5 flex flex-wrap gap-2">
                    <button
                      type="submit"
                      disabled={authBusy}
                      className="min-h-9 rounded-full bg-olive px-3 text-[10px] font-medium text-cream disabled:opacity-50"
                    >
                      {t("more.signIn")}
                    </button>
                    <button
                      type="button"
                      disabled={authBusy}
                      onClick={() => void submitAccount("signup")}
                      className="min-h-9 rounded-full border border-line bg-white/70 px-3 text-[10px] font-medium text-ink disabled:opacity-50"
                    >
                      {t("more.createAccount")}
                    </button>
                  </div>
                </form>
              )}
              {pendingEmail && (
                <div className="mt-3 rounded-xl border border-gold/30 bg-gold/10 px-3 py-2.5">
                  <p className="text-[10.5px] font-medium leading-4 text-[#6b5535]">
                    {t("more.confirmTitle")}
                  </p>
                  <p className="mt-1 text-[9.5px] leading-4 text-[#6b5535]">
                    {t("more.confirmBody", { email: pendingEmail })}
                  </p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => void resendConfirmationEmail()}
                      disabled={authBusy || secondsLeft > 0}
                      className="min-h-8 rounded-full border border-olive/25 bg-white/70 px-2.5 text-[9px] font-medium text-olive disabled:opacity-50"
                    >
                      {secondsLeft > 0
                        ? t("welcome.resendIn", { seconds: secondsLeft })
                        : t("more.resendConfirmation")}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setPendingEmail("");
                        setAuthMessage("");
                        clearCooldown();
                        setPassword("");
                      }}
                      className="min-h-8 rounded-full bg-olive px-2.5 text-[9px] font-medium text-cream"
                    >
                      {t("welcome.confirmedSignIn")}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setPendingEmail("");
                        setAuthMessage("");
                        clearCooldown();
                        setEmail("");
                      }}
                      className="min-h-8 rounded-full border border-line bg-white/60 px-2.5 text-[9px] font-medium text-muted"
                    >
                      {t("more.changeEmail")}
                    </button>
                  </div>
                </div>
              )}
              {authMessage && (
                <p role="status" className="mt-2 text-[10px] leading-4 text-muted">
                  {authMessage}
                </p>
              )}
            </>
          )}
        </section>

        <div className="mt-4 rounded-[24px] bg-olive p-5 text-cream">
          <div className="flex items-center justify-between gap-3">
            <p className="text-[10px] uppercase tracking-[0.16em] text-cream/80">
              {t("more.summary")}
            </p>
            <span className="rounded-full bg-cream/10 px-2 py-0.5 text-[9px] uppercase tracking-[0.12em] text-cream/80">
              {t("more.active")}
            </span>
          </div>

          <div className="mt-4 grid grid-cols-3 gap-3">
            {[
              { value: String(savedCount), label: t("more.savedHomes") },
              { value: String(upcomingTours), label: t("more.tours") },
              {
                value: topScored
                  ? t("compare.matchBadge", {
                      percent: topScored.score.scoreRounded ?? 0,
                    })
                  : "—",
                label: t("more.topMatch"),
              },
            ].map((stat) => (
              <div key={stat.label}>
                <p className="font-serif text-[24px] leading-none">
                  {stat.value}
                </p>
                <p className="mt-1.5 text-[9px] uppercase tracking-[0.08em] text-cream/80">
                  {stat.label}
                </p>
              </div>
            ))}
          </div>

          <p className="mt-4 border-t border-cream/10 pt-3 text-[10px] text-cream/80">
            {t("dashboard.activeWishlist")}:{" "}
            <span className="font-medium text-cream">
              {activeWishlist ? translateWishlistName(activeWishlist.name, locale) : "—"}
            </span>{" "}
            <span className="text-cream/80">
              · {wishlistProgress.configured}/{wishlistProgress.total}{" "}
              {t("dashboard.wishlistPreferences")}
            </span>
          </p>

          <p className="mt-3 flex items-center gap-1.5 text-[9px] uppercase tracking-[0.12em] text-cream/80">
            <span
              aria-hidden="true"
              className={[
                "h-1.5 w-1.5 rounded-full",
                accountSynced
                  ? "bg-cream/80"
                  : accountSyncError
                    ? "bg-gold"
                    : status === "synced"
                      ? "bg-cream/80"
                      : status === "local"
                        ? "bg-gold"
                        : "bg-cream/30",
              ].join(" ")}
            />
            {accountSynced
              ? t("more.accountSynced")
              : accountSyncError
                ? t("more.accountError")
                : status === "synced"
                  ? v2Synced
                    ? evaluationsSynced
                      ? t("more.synced")
                      : t("more.evaluationsLocal")
                    : t("more.v2Local")
                  : status === "local"
                    ? t("more.local")
                    : t("more.connecting")}
          </p>
        </div>

        <TileGrid title={t("more.yourSearch")} tiles={searchRows} />

        <button
          type="button"
          onClick={onOpenSettings}
          className="mt-3 flex min-h-11 w-full items-center gap-3 rounded-[18px] border border-line bg-white/50 px-4 py-2.5 text-left transition-colors hover:bg-parchment/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-olive/30"
        >
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-parchment text-olive">
            <SettingsIcon className="h-4 w-4" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-[12px] font-medium text-ink">
              {t("more.settings")}
            </span>
            <span className="block truncate text-[10px] text-muted">
              {t("more.settingsDetail")}
            </span>
          </span>
          <ChevronRightIcon className="h-4 w-4 shrink-0 text-muted" />
        </button>

        <section className="mt-3 overflow-hidden rounded-[18px] border border-line bg-white/50">
          <button
            type="button"
            aria-expanded={aboutOpen}
            onClick={() => setAboutOpen((open) => !open)}
            className="flex min-h-11 w-full items-center gap-3 px-4 py-2.5 text-left transition-colors hover:bg-parchment/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-olive/30"
          >
            <span className="min-w-0 flex-1">
              <span className="block text-[12px] font-medium text-ink">
                {t("more.about")}
              </span>
              <span className="block truncate text-[10px] text-muted">
                {t("more.version", { version: buildInfo.version })}
              </span>
            </span>
            <ChevronRightIcon
              className={`h-4 w-4 shrink-0 text-muted transition-transform ${aboutOpen ? "rotate-90" : ""}`}
            />
          </button>
          {aboutOpen ? (
          <div className="border-t border-line/70">
            {[
              {
                label: t("more.environment"),
                value: t(
                  `more.environment.${buildInfo.environment}` as
                    | "more.environment.production"
                    | "more.environment.staging"
                    | "more.environment.development",
                ),
              },
              { label: t("more.versionLabel"), value: buildInfo.version },
              {
                label: t("more.commit"),
                value: shortCommit(buildInfo.commit),
              },
              {
                label: t("more.builtAt"),
                value: formatBuildTime(buildInfo.builtAt, locale),
              },
            ].map((row, index) => (
              <div
                key={row.label}
                className={[
                  "flex items-center justify-between gap-4 px-4 py-3",
                  index > 0 ? "border-t border-line/70" : "",
                ].join(" ")}
              >
                <span className="text-[10px] uppercase tracking-[0.1em] text-muted">
                  {row.label}
                </span>
                <span className="min-w-0 truncate text-right text-[11px] font-medium text-ink">
                  {row.value}
                </span>
              </div>
            ))}
          </div>
          ) : null}
        </section>

        <p className="mt-7 text-center text-[10px] leading-5 text-muted">
          The Next Home Edit
          <br />
          {t("more.version", { version: buildInfo.version })}
        </p>
      </div>
    </div>
  );
}

function GoogleMark() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className="h-4 w-4 shrink-0"
    >
      <path
        fill="#4285F4"
        d="M21.6 12.23c0-.71-.06-1.39-.18-2.05H12v3.88h5.38a4.6 4.6 0 0 1-2 3.02v2.51h3.24c1.9-1.75 2.98-4.33 2.98-7.36Z"
      />
      <path
        fill="#34A853"
        d="M12 22c2.7 0 4.96-.9 6.62-2.41l-3.24-2.51c-.9.6-2.05.96-3.38.96-2.6 0-4.8-1.76-5.59-4.12H3.06v2.59A10 10 0 0 0 12 22Z"
      />
      <path
        fill="#FBBC05"
        d="M6.41 13.92A6.01 6.01 0 0 1 6.1 12c0-.67.11-1.32.31-1.92V7.49H3.06A10 10 0 0 0 2 12c0 1.61.39 3.14 1.06 4.51l3.35-2.59Z"
      />
      <path
        fill="#EA4335"
        d="M12 5.96c1.47 0 2.79.5 3.82 1.49l2.87-2.87A9.6 9.6 0 0 0 12 2a10 10 0 0 0-8.94 5.49l3.35 2.59C7.2 7.72 9.4 5.96 12 5.96Z"
      />
    </svg>
  );
}

function TileGrid({ title, tiles }: { title: string; tiles: Row[] }) {
  return (
    <section className="mt-7">
      <h2 className="text-[10px] font-medium uppercase tracking-[0.2em] text-muted">
        {title}
      </h2>

      <div className="mt-3 grid grid-cols-2 gap-2.5">
        {tiles.map(({ label, detail, Icon, onClick }) => (
          <button
            key={label}
            type="button"
            onClick={onClick}
            className="flex min-h-[104px] flex-col items-start gap-2 rounded-[20px] border border-line bg-white/50 p-3.5 text-left transition-colors hover:bg-parchment/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-olive/30"
          >
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-parchment text-olive">
              <Icon className="h-[17px] w-[17px]" />
            </span>
            <span className="min-w-0">
              <span className="block text-[12px] font-medium leading-tight text-ink">
                {label}
              </span>
              <span className="mt-1 block text-[10px] leading-4 text-muted">
                {detail}
              </span>
            </span>
          </button>
        ))}
      </div>
    </section>
  );
}
