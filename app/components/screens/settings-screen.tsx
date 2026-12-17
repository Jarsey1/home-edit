"use client";

import { useState, type FormEvent } from "react";
import { useAppData } from "../../lib/app-data";
import { useI18n } from "../../lib/i18n";
import { authErrorKey } from "../../lib/auth";
import { BackButton } from "../back-button";
import { FieldError } from "../field-error";
import { Sheet } from "../sheet";
import { TrashIcon } from "../icons";

const fieldClass =
  "w-full rounded-xl border border-line bg-white/75 px-3 py-2.5 text-[12px] text-ink outline-none transition-colors placeholder:text-muted/50 focus:border-olive/35 focus:ring-2 focus:ring-olive/15";

export function SettingsScreen({ onBack }: { onBack: () => void }) {
  const {
    user,
    updateDisplayName,
    sendPasswordReset,
    deleteAccount,
    signOut,
  } = useAppData();
  const { t, locale, setLocale } = useI18n();
  const [displayName, setDisplayName] = useState(
    String(
      user?.user_metadata?.display_name ??
        user?.user_metadata?.full_name ??
        user?.user_metadata?.name ??
        "",
    ),
  );
  const [message, setMessage] = useState("");
  const [messageIsError, setMessageIsError] = useState(false);
  const [nameMessage, setNameMessage] = useState("");
  const [nameMessageIsError, setNameMessageIsError] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteText, setDeleteText] = useState("");
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteError, setDeleteError] = useState("");

  // app_metadata.provider can lag the actual identity (e.g. an account
  // created with email, later signed in with Google). Trust identities.
  const identityProviders = Array.from(
    new Set(
      (user?.identities ?? [])
        .map((identity) => identity.provider)
        .filter(Boolean),
    ),
  );
  const providers =
    identityProviders.length > 0
      ? identityProviders
      : [user?.app_metadata?.provider ?? "email"];
  const hasEmailIdentity = providers.includes("email");
  const providerLabel = providers
    .map((provider) =>
      provider === "google"
        ? "Google"
        : provider === "email"
          ? t("settings.emailProvider")
          : provider,
    )
    .join(" · ");

  async function saveDisplayName(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const result = await updateDisplayName(displayName);
    setNameMessageIsError(!result.ok);
    setNameMessage(
      result.ok
        ? t("settings.displayNameSaved")
        : result.error ?? t("settings.error"),
    );
  }

  async function resetPassword() {
    const result = await sendPasswordReset();
    setMessageIsError(!result.ok);
    setMessage(
      result.ok ? t("settings.resetSent") : t(authErrorKey(result)),
    );
  }

  async function confirmDelete(event?: FormEvent<HTMLFormElement>) {
    event?.preventDefault();
    if (deleteText !== "DELETE" || deleteBusy) return;
    setDeleteBusy(true);
    setDeleteError("");
    const result = await deleteAccount();
    setDeleteBusy(false);
    if (!result.ok) {
      setDeleteError(result.error ?? t("settings.deleteError"));
      return;
    }
    setDeleteOpen(false);
    onBack();
  }

  const privacyUrl = process.env.NEXT_PUBLIC_PRIVACY_URL || "/privacy";
  const termsUrl = process.env.NEXT_PUBLIC_TERMS_URL || "/terms";
  const supportEmail = process.env.NEXT_PUBLIC_SUPPORT_EMAIL;

  return (
    <div className="flex flex-1 flex-col">
      <header className="flex items-start gap-3 px-6 pt-8">
        <BackButton onClick={onBack} label={t("common.goBack")} />
        <div>
          <p className="text-[10px] font-medium uppercase tracking-[0.2em] text-muted">
            {t("settings.eyebrow")}
          </p>
          <h1 className="mt-1 font-serif text-[30px] leading-none tracking-[-0.02em] text-ink">
            {t("settings.title")}
          </h1>
        </div>
      </header>

      <div className="px-6 pb-10 pt-5">
        {!user ? (
          <div className="rounded-[22px] border border-line bg-white/55 px-4 py-4">
            <p className="text-[12px] font-medium text-ink">
              {t("settings.signInTitle")}
            </p>
            <p className="mt-1 text-[10.5px] leading-4 text-muted">
              {t("settings.signInBody")}
            </p>
          </div>
        ) : (
          <>
            <section className="rounded-[24px] border border-line bg-white/55 p-4">
              <p className="text-[10px] font-medium uppercase tracking-[0.16em] text-muted">
                {t("settings.accountInfo")}
              </p>
              <div className="mt-3 flex items-center gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-full bg-olive text-[15px] font-medium text-cream">
                  {(displayName || user.email || "?").slice(0, 1).toUpperCase()}
                </span>
                <div className="min-w-0">
                  <p className="truncate text-[12px] font-medium text-ink">
                    {displayName || user.email}
                  </p>
                  <p className="mt-0.5 truncate text-[10px] text-muted">
                    {user.email}
                  </p>
                </div>
              </div>

              <form
                className="mt-4"
                onSubmit={(event) => void saveDisplayName(event)}
              >
                <label
                  htmlFor="settings-display-name"
                  className="text-[10px] text-muted"
                >
                  {t("settings.displayName")}
                </label>
                <div className="mt-1.5 flex gap-2">
                  <input
                    id="settings-display-name"
                    name="display-name"
                    value={displayName}
                    onChange={(event) => {
                      setDisplayName(event.target.value);
                      setNameMessage("");
                      setNameMessageIsError(false);
                    }}
                    className={fieldClass}
                    autoComplete="name"
                    aria-invalid={nameMessageIsError || undefined}
                    aria-describedby={
                      nameMessageIsError
                        ? "settings-display-name-error"
                        : undefined
                    }
                  />
                  <button
                    type="submit"
                    className="min-h-10 shrink-0 rounded-full bg-olive px-3 text-[10px] font-medium text-cream"
                  >
                    {t("common.save")}
                  </button>
                </div>
                {nameMessage &&
                  (nameMessageIsError ? (
                    <FieldError
                      id="settings-display-name-error"
                      alert
                      className="mt-2"
                    >
                      {nameMessage}
                    </FieldError>
                  ) : (
                    <p
                      role="status"
                      className="mt-2 text-[11px] leading-4 text-olive"
                    >
                      {nameMessage}
                    </p>
                  ))}
              </form>

              <p className="mt-3 text-[10px] text-muted">
                {t("settings.provider")}:{" "}
                <span className="font-medium text-ink">
                  {providerLabel}
                </span>
              </p>
            </section>

            <section className="mt-4 rounded-[24px] border border-line bg-white/55 p-4">
              <p className="text-[10px] font-medium uppercase tracking-[0.16em] text-muted">
                {t("settings.security")}
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => void signOut()}
                  className="min-h-9 rounded-full border border-line bg-white/70 px-3 text-[10px] font-medium text-ink"
                >
                  {t("more.signOut")}
                </button>
                {hasEmailIdentity && (
                  <button
                    type="button"
                    onClick={() => void resetPassword()}
                    className="min-h-9 rounded-full border border-line bg-white/70 px-3 text-[10px] font-medium text-ink"
                  >
                    {t("settings.resetPassword")}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setDeleteError("");
                    setDeleteText("");
                    setDeleteOpen(true);
                  }}
                  className="inline-flex min-h-9 items-center gap-1 rounded-full border border-clay/25 bg-clay/[0.05] px-3 text-[10px] font-medium text-clay"
                >
                  <TrashIcon className="h-3 w-3" />
                  {t("settings.deleteAccount")}
                </button>
              </div>
              {message &&
                (messageIsError ? (
                  <FieldError alert className="mt-2">
                    {message}
                  </FieldError>
                ) : (
                  <p
                    role="status"
                    className="mt-2 text-[11px] leading-4 text-olive"
                  >
                    {message}
                  </p>
                ))}
            </section>

            <section className="mt-4 rounded-[24px] border border-line bg-white/55 p-4">
              <p className="text-[10px] font-medium uppercase tracking-[0.16em] text-muted">
                {t("settings.preferences")}
              </p>
              <div className="mt-2 flex rounded-full border border-line bg-parchment p-0.5">
                {[
                  { id: "en" as const, label: t("more.english") },
                  { id: "es" as const, label: t("more.spanish") },
                ].map((option) => (
                  <button
                    key={option.id}
                    type="button"
                    lang={option.id}
                    onClick={() => setLocale(option.id)}
                    aria-pressed={locale === option.id}
                    className={[
                      "min-h-9 flex-1 rounded-full px-3 text-[10px] font-medium transition-colors",
                      locale === option.id
                        ? "bg-olive text-cream"
                        : "text-muted",
                    ].join(" ")}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
            </section>
          </>
        )}

        <section className="mt-4 rounded-[24px] border border-line bg-white/55 p-4">
          <p className="text-[10px] font-medium uppercase tracking-[0.16em] text-muted">
            {t("settings.legal")}
          </p>
          <div className="mt-1 text-[10.5px] leading-4">
            <a
                href={privacyUrl}
                {...(privacyUrl.startsWith("http")
                  ? { target: "_blank", rel: "noreferrer" }
                  : {})}
                className="-my-1 flex min-h-11 items-center text-olive underline decoration-olive/30 underline-offset-2"
              >
                {t("settings.privacy")}
              </a>
            <a
                href={termsUrl}
                {...(termsUrl.startsWith("http")
                  ? { target: "_blank", rel: "noreferrer" }
                  : {})}
                className="-my-1 flex min-h-11 items-center text-olive underline decoration-olive/30 underline-offset-2"
              >
                {t("settings.terms")}
              </a>
            {supportEmail && (
              <a
                href={`mailto:${supportEmail}`}
                className="-my-1 flex min-h-11 items-center text-olive underline decoration-olive/30 underline-offset-2"
              >
                {t("settings.support")}
              </a>
            )}
          </div>
        </section>
      </div>

      <Sheet
        open={deleteOpen}
        title={t("settings.deleteTitle")}
        onClose={() => setDeleteOpen(false)}
        footer={
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setDeleteOpen(false)}
              className="min-h-11 flex-1 rounded-full border border-line bg-white/70 text-[11px] font-medium text-ink"
            >
              {t("common.cancel")}
            </button>
            <button
              type="submit"
              form="settings-delete-form"
              disabled={deleteText !== "DELETE" || deleteBusy}
              className="min-h-11 flex-1 rounded-full bg-clay text-[11px] font-medium text-cream disabled:opacity-40"
            >
              {t("settings.deleteConfirm")}
            </button>
          </div>
        }
      >
        <form
          id="settings-delete-form"
          onSubmit={(event) => void confirmDelete(event)}
        >
          <p className="text-[12px] leading-5 text-muted">
            {t("settings.deleteBody")}
          </p>
          <label className="mt-4 block">
            <span className="text-[10px] text-muted">
              {t("settings.deletePrompt")}
            </span>
            <input
              id="settings-delete-confirmation"
              name="delete-confirmation"
              value={deleteText}
              onChange={(event) => {
                setDeleteText(event.target.value);
                setDeleteError("");
              }}
              className={`${fieldClass} mt-1.5`}
              autoComplete="off"
              aria-invalid={deleteError ? true : undefined}
              aria-describedby={
                deleteError ? "settings-delete-error" : undefined
              }
            />
          </label>
          {deleteError && (
            <FieldError id="settings-delete-error" alert className="mt-2">
              {deleteError}
            </FieldError>
          )}
        </form>
      </Sheet>
    </div>
  );
}
