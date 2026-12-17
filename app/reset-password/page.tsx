"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { supabase } from "../lib/supabase";
import {
  authErrorKey,
  MIN_PASSWORD_LENGTH,
  useAuthReturnError,
} from "../lib/auth";
import { useI18n } from "../lib/i18n";

const fieldClass =
  "w-full rounded-xl border border-line bg-white/75 px-3 py-2.5 text-[12px] text-ink outline-none transition-colors placeholder:text-muted/50 focus:border-olive/35 focus:ring-2 focus:ring-olive/15";

export default function ResetPasswordPage() {
  const { t } = useI18n();
  const [ready, setReady] = useState(!supabase);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const returnErrorKey = useAuthReturnError();
  const [returnErrorDismissed, setReturnErrorDismissed] = useState(false);
  // An expired/invalid recovery link returns with error params in the URL.
  const shownMessage =
    message ||
    (!returnErrorDismissed && returnErrorKey ? t(returnErrorKey) : "");

  useEffect(() => {
    if (!supabase) return;
    let cancelled = false;
    void supabase.auth.getSession().then(({ data }) => {
      if (cancelled) return;
      setReady(Boolean(data.session));
    });
    return () => {
      cancelled = true;
    };
  }, []);

  async function save() {
    if (!supabase || busy) return;
    setReturnErrorDismissed(true);
    if (password.length < MIN_PASSWORD_LENGTH) {
      setMessage(t("reset.tooShort"));
      return;
    }
    if (password !== confirm) {
      setMessage(t("reset.mismatch"));
      return;
    }
    setBusy(true);
    setMessage("");
    try {
      const { error } = await supabase.auth.updateUser({ password });
      setBusy(false);
      if (error) {
        setMessage(t(authErrorKey(error)));
        return;
      }
    } catch (error) {
      setBusy(false);
      setMessage(t(authErrorKey(error as { message: string })));
      return;
    }
    setMessage(t("reset.success"));
    setPassword("");
    setConfirm("");
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    void save();
  }

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-[430px] flex-col bg-cream px-6 py-10 sm:my-7 sm:min-h-[calc(100dvh-3.5rem)] sm:rounded-[40px] sm:border sm:border-line">
      <p className="text-[10px] font-medium uppercase tracking-[0.2em] text-muted">
        {t("reset.eyebrow")}
      </p>
      <h1 className="mt-2 font-serif text-[30px] leading-none tracking-[-0.02em] text-ink">
        {t("reset.title")}
      </h1>

      {!ready ? (
        <>
          <p className="mt-5 text-[12px] leading-5 text-muted">
            {t("reset.openLink")}
          </p>
          {shownMessage && (
            <p role="status" className="mt-2 text-[11px] leading-5 text-muted">
              {shownMessage}
            </p>
          )}
        </>
      ) : (
        <form
          onSubmit={handleSubmit}
          noValidate
          className="mt-5 rounded-[24px] border border-line bg-white/55 p-4"
        >
          <p className="text-[10.5px] leading-4 text-muted">
            {t("reset.hint")}
          </p>
          <label htmlFor="reset-password" className="mt-3 block">
            <span className="text-[10px] text-muted">{t("reset.password")}</span>
          </label>
          <div className="relative mt-1.5">
            <input
              id="reset-password"
              name="new-password"
              type={showPassword ? "text" : "password"}
              autoComplete="new-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              className={`${fieldClass} pr-16`}
            />
            <button
              type="button"
              onClick={() => setShowPassword((value) => !value)}
              aria-pressed={showPassword}
              className="absolute inset-y-0 right-1 min-w-12 rounded-full px-2 text-[10px] font-medium text-olive"
            >
              {showPassword
                ? t("welcome.hidePassword")
                : t("welcome.showPassword")}
            </button>
          </div>
          <p className="mt-1.5 text-[9px] leading-4 text-muted">
            {t("more.accountPasswordHint")}
          </p>
          <label htmlFor="reset-confirm-password" className="mt-2 block">
            <span className="text-[10px] text-muted">{t("reset.confirm")}</span>
          </label>
          <input
            id="reset-confirm-password"
            name="confirm-password"
            type={showPassword ? "text" : "password"}
            autoComplete="new-password"
            value={confirm}
            onChange={(event) => setConfirm(event.target.value)}
            className={`${fieldClass} mt-1.5`}
          />
          <button
            type="submit"
            disabled={busy}
            aria-busy={busy}
            className="mt-3 min-h-10 rounded-full bg-olive px-4 text-[11px] font-medium text-cream disabled:opacity-50"
          >
            {busy ? t("welcome.working") : t("reset.save")}
          </button>
          {shownMessage && (
            <p role="status" className="mt-2 text-[10px] leading-4 text-muted">
              {shownMessage}
            </p>
          )}
        </form>
      )}

      <Link
        href="/"
        className="mt-5 text-center text-[10px] text-olive underline decoration-olive/30 underline-offset-2"
      >
        {t("reset.back")}
      </Link>
    </main>
  );
}
