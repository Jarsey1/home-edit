"use client";

import { useState, type FormEvent } from "react";
import { useAppData } from "../../lib/app-data";
import {
  authErrorKey,
  isEmailNotConfirmed,
  isValidEmail,
  MIN_PASSWORD_LENGTH,
  useAuthReturnError,
  useResendCooldown,
} from "../../lib/auth";
import { useI18n } from "../../lib/i18n";
import { SUPPORT_EMAIL } from "../../lib/support";

const fieldClass =
  "w-full rounded-xl border border-line bg-white/75 px-3 py-2.5 text-[12px] text-ink outline-none transition-colors placeholder:text-muted/50 focus:border-olive/35 focus:ring-2 focus:ring-olive/15";

function GoogleMark() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4 shrink-0">
      <path fill="#4285F4" d="M21.6 12.23c0-.71-.06-1.39-.18-2.05H12v3.88h5.38a4.6 4.6 0 0 1-2 3.02v2.51h3.24c1.9-1.75 2.98-4.33 2.98-7.36Z" />
      <path fill="#34A853" d="M12 22c2.7 0 4.96-.9 6.62-2.41l-3.24-2.51c-.9.6-2.05.96-3.38.96-2.6 0-4.8-1.76-5.59-4.12H3.06v2.59A10 10 0 0 0 12 22Z" />
      <path fill="#FBBC05" d="M6.41 13.92A6.01 6.01 0 0 1 6.1 12c0-.67.11-1.32.31-1.92V7.49H3.06A10 10 0 0 0 2 12c0 1.61.39 3.14 1.06 4.51l3.35-2.59Z" />
      <path fill="#EA4335" d="M12 5.96c1.47 0 2.79.5 3.82 1.49l2.87-2.87A9.6 9.6 0 0 0 12 2a10 10 0 0 0-8.94 5.49l3.35 2.59C7.2 7.72 9.4 5.96 12 5.96Z" />
    </svg>
  );
}

export function WelcomeScreen() {
  const {
    signIn,
    signUp,
    signInWithGoogle,
    resendConfirmation,
    requestPasswordReset,
  } = useAppData();
  const { t, locale, setLocale } = useI18n();
  const [emailOpen, setEmailOpen] = useState(false);
  // Email opens on sign-up: most people arriving here are new, and the
  // "Continue with Email" copy already says continuing creates an account.
  const [mode, setMode] = useState<"signin" | "signup">("signup");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [pendingEmail, setPendingEmail] = useState("");
  const [forgotOpen, setForgotOpen] = useState(false);
  const [forgotBusy, setForgotBusy] = useState(false);
  const [forgotMessage, setForgotMessage] = useState("");
  const [forgotSent, setForgotSent] = useState(false);
  const { secondsLeft, startCooldown, clearCooldown } = useResendCooldown();
  const returnErrorKey = useAuthReturnError();
  const [returnErrorDismissed, setReturnErrorDismissed] = useState(false);
  // An OAuth / email-link failure that came back in the URL shows until the
  // user starts another attempt; a fresher message always wins.
  const shownMessage =
    message ||
    (!returnErrorDismissed && returnErrorKey ? t(returnErrorKey) : "");

  async function googleSignIn() {
    if (googleBusy || busy) return;
    setGoogleBusy(true);
    setReturnErrorDismissed(true);
    setMessage("");
    const result = await signInWithGoogle();
    if (!result.ok) {
      setGoogleBusy(false);
      setMessage(t(authErrorKey(result)));
    }
    // On success the browser is redirecting to Google; keep the busy state
    // so the button cannot be tapped again mid-redirect.
  }

  async function submit() {
    if (busy || googleBusy) return;
    setReturnErrorDismissed(true);
    if (!email.trim() || !password) {
      setMessage(t("welcome.fieldsRequired"));
      return;
    }
    if (!isValidEmail(email)) {
      setMessage(t("auth.errorInvalidEmail"));
      return;
    }
    if (mode === "signup" && password.length < MIN_PASSWORD_LENGTH) {
      setMessage(t("auth.errorWeakPassword"));
      return;
    }
    setBusy(true);
    setMessage("");
    const result =
      mode === "signin"
        ? await signIn(email, password)
        : await signUp(email, password);
    setBusy(false);
    if (!result.ok) {
      if (isEmailNotConfirmed(result)) {
        // No fresh email was just sent, so resend is available immediately.
        clearCooldown();
        setPendingEmail(email.trim());
        setMessage("");
      } else {
        setMessage(t(authErrorKey(result)));
      }
      return;
    }
    if (result.confirmationRequired) {
      setPendingEmail(email.trim());
      setMessage("");
      // A confirmation email was just sent; hold resend for the cooldown.
      startCooldown();
      return;
    }
    setPassword("");
  }

  async function resend() {
    if (!pendingEmail || busy || secondsLeft > 0) return;
    setBusy(true);
    const result = await resendConfirmation(pendingEmail);
    setBusy(false);
    if (result.ok) {
      setMessage(t("more.confirmationResent"));
      startCooldown();
    } else {
      setMessage(t(authErrorKey(result)));
      if (authErrorKey(result) === "auth.errorRateLimit") startCooldown();
    }
  }

  function useDifferentEmail() {
    setPendingEmail("");
    setMessage("");
    clearCooldown();
    setEmailOpen(true);
    setMode("signup");
    setForgotOpen(false);
    setEmail("");
    // Keep the typed password so fixing a typo'd email is one step.
  }

  function confirmedSignIn() {
    setPendingEmail("");
    setMessage("");
    clearCooldown();
    setEmailOpen(true);
    setMode("signin");
    setForgotOpen(false);
    setPassword("");
    // Email stays filled with the address that was just confirmed.
  }

  async function sendResetLink() {
    if (forgotBusy) return;
    if (!email.trim()) {
      setForgotMessage(t("welcome.forgotEmailRequired"));
      return;
    }
    if (!isValidEmail(email)) {
      setForgotMessage(t("auth.errorInvalidEmail"));
      return;
    }
    setForgotBusy(true);
    setForgotMessage("");
    const result = await requestPasswordReset(email);
    setForgotBusy(false);
    if (!result.ok) {
      setForgotMessage(t(authErrorKey(result)));
      return;
    }
    setForgotSent(true);
    setForgotMessage(t("welcome.resetSent"));
  }

  function handleFormSubmit(event: FormEvent) {
    event.preventDefault();
    if (forgotOpen) {
      void sendResetLink();
    } else {
      void submit();
    }
  }

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-[430px] flex-col bg-cream px-6 pb-10 pt-[max(1.25rem,env(safe-area-inset-top))] sm:my-7 sm:min-h-[calc(100dvh-3.5rem)] sm:rounded-[40px] sm:border sm:border-line sm:pt-6 sm:shadow-[0_40px_90px_-35px_rgba(53,48,38,0.45)]">
      <div className="flex justify-end">
        <div
          role="group"
          aria-label={t("more.language")}
          className="flex shrink-0 rounded-full border border-line bg-parchment p-0.5"
        >
          {(
            [
              { id: "en" as const, label: "EN" },
              { id: "es" as const, label: "ES" },
            ]
          ).map((option) => {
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
      <div className="flex flex-1 flex-col justify-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-olive text-cream">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" className="h-6 w-6" aria-hidden="true">
            <path d="M3.5 10.4 12 3.5l8.5 6.9" />
            <path d="M5.5 9.2V20a.8.8 0 0 0 .8.8h4.1v-6.2h3.2v6.2h4.1a.8.8 0 0 0 .8-.8V9.2" />
          </svg>
        </div>

        <p className="mt-5 text-center text-[10px] font-medium uppercase tracking-[0.2em] text-muted">
          {t("welcome.eyebrow")}
        </p>
        <h1 className="mt-2 text-center font-serif text-[32px] leading-[1.05] tracking-[-0.02em] text-ink sm:text-[36px]">
          The Next Home Edit
        </h1>
        <p className="mx-auto mt-2.5 max-w-[330px] text-center text-[12px] leading-5 text-muted">
          {t("welcome.valueProp")}
        </p>

        <ol className="mx-auto mt-5 w-full max-w-[300px] space-y-1.5 text-left">
          {[t("welcome.step1"), t("welcome.step2"), t("welcome.step3")].map(
            (step, index) => (
              <li
                key={step}
                className="flex items-center gap-2.5 text-[11.5px] leading-4 text-muted"
              >
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-parchment text-[10px] font-medium text-olive">
                  {index + 1}
                </span>
                {step}
              </li>
            ),
          )}
        </ol>

        {pendingEmail ? (
          <div className="mt-6 rounded-[22px] border border-gold/30 bg-gold/10 px-4 py-4">
            <p className="text-[12px] font-medium text-[#6b5535]">
              {t("more.confirmTitle")}
            </p>
            <p className="mt-1 text-[10px] leading-4 text-[#6b5535]">
              {t("more.confirmBody", { email: pendingEmail })}
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => void resend()}
                disabled={busy || secondsLeft > 0}
                className="min-h-9 rounded-full border border-olive/25 bg-white/70 px-3 text-[10px] font-medium text-olive disabled:opacity-50"
              >
                {secondsLeft > 0
                  ? t("welcome.resendIn", { seconds: secondsLeft })
                  : t("more.resendConfirmation")}
              </button>
              <button
                type="button"
                onClick={confirmedSignIn}
                className="min-h-9 rounded-full bg-olive px-3 text-[10px] font-medium text-cream"
              >
                {t("welcome.confirmedSignIn")}
              </button>
              <button
                type="button"
                onClick={useDifferentEmail}
                className="min-h-9 rounded-full border border-line bg-white/60 px-3 text-[10px] font-medium text-muted"
              >
                {t("more.changeEmail")}
              </button>
            </div>
            {message && (
              <p role="status" className="mt-2 text-[10px] leading-4 text-[#6b5535]">
                {message}
              </p>
            )}
          </div>
        ) : (
          <div className="mt-6">
            <button
              type="button"
              onClick={() => void googleSignIn()}
              disabled={googleBusy || busy}
              aria-busy={googleBusy}
              className="flex min-h-11 w-full items-center justify-center gap-2 rounded-full border border-line bg-white/80 px-4 text-[12px] font-medium text-ink disabled:opacity-50"
            >
              <GoogleMark />
              {googleBusy
                ? t("welcome.googleBusy")
                : t("welcome.continueGoogle")}
            </button>
            {shownMessage && !emailOpen && (
              <p
                role="status"
                className="mt-2 text-center text-[10px] leading-4 text-muted"
              >
                {shownMessage}
              </p>
            )}

            <div className="my-4 flex items-center gap-2" aria-hidden="true">
              <span className="h-px flex-1 bg-line" />
              <span className="text-[9px] uppercase tracking-[0.12em] text-muted">
                {t("more.or")}
              </span>
              <span className="h-px flex-1 bg-line" />
            </div>

            {!emailOpen ? (
              <>
                <button
                  type="button"
                  onClick={() => setEmailOpen(true)}
                  disabled={googleBusy}
                  className="min-h-11 w-full rounded-full border border-line bg-white/60 px-4 text-[12px] font-medium text-ink disabled:opacity-50"
                >
                  {t("welcome.continueEmail")}
                </button>
                <p className="mt-4 text-center text-[11px] leading-4 text-muted">
                  {t("welcome.newHere")}
                </p>
              </>
            ) : (
              <form
                onSubmit={handleFormSubmit}
                noValidate
                className="rounded-[22px] border border-line bg-white/55 p-4"
              >
                <div className="flex rounded-full border border-line bg-parchment p-0.5">
                  {(["signin", "signup"] as const).map((value) => (
                    <button
                      key={value}
                      type="button"
                      onClick={() => {
                        setMode(value);
                        setMessage("");
                        setForgotOpen(false);
                        setForgotMessage("");
                        setForgotSent(false);
                      }}
                      aria-pressed={mode === value}
                      className={[
                        "min-h-8 flex-1 rounded-full text-[10px] font-medium transition-colors",
                        mode === value ? "bg-olive text-cream" : "text-muted",
                      ].join(" ")}
                    >
                      {value === "signin" ? t("welcome.signIn") : t("welcome.createAccount")}
                    </button>
                  ))}
                </div>
                <label htmlFor="welcome-email" className="sr-only">
                  {t("more.email")}
                </label>
                <input
                  id="welcome-email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  inputMode="email"
                  autoCapitalize="none"
                  spellCheck={false}
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder={t("more.email")}
                  className={`${fieldClass} mt-3`}
                />
                {forgotOpen ? (
                  <>
                    <p className="mt-3 text-[10px] leading-4 text-muted">
                      {t("welcome.forgotHint")}
                    </p>
                    <button
                      type="submit"
                      disabled={forgotBusy || forgotSent}
                      aria-busy={forgotBusy}
                      className="mt-3 min-h-10 w-full rounded-full bg-olive text-[11px] font-medium text-cream disabled:opacity-50"
                    >
                      {forgotBusy
                        ? t("welcome.working")
                        : t("welcome.sendResetLink")}
                    </button>
                    {forgotMessage && (
                      <p role="status" className="mt-2 text-[10px] leading-4 text-muted">
                        {forgotMessage}
                      </p>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setForgotOpen(false);
                        setForgotMessage("");
                        setForgotSent(false);
                      }}
                      className="mt-2 w-full text-center text-[10px] text-olive underline decoration-olive/30 underline-offset-2"
                    >
                      {t("welcome.backToSignIn")}
                    </button>
                  </>
                ) : (
                  <>
                    <label htmlFor="welcome-password" className="sr-only">
                      {t("more.password")}
                    </label>
                    <div className="relative mt-2">
                      <input
                        id="welcome-password"
                        name="password"
                        type={showPassword ? "text" : "password"}
                        autoComplete={
                          mode === "signup"
                            ? "new-password"
                            : "current-password"
                        }
                        value={password}
                        onChange={(event) => setPassword(event.target.value)}
                        placeholder={t("more.password")}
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
                    {mode === "signup" && (
                      <p className="mt-1.5 text-[9px] leading-4 text-muted">
                        {t("more.accountPasswordHint")}
                      </p>
                    )}
                    <button
                      type="submit"
                      disabled={busy || googleBusy}
                      aria-busy={busy}
                      className="mt-3 min-h-10 w-full rounded-full bg-olive text-[11px] font-medium text-cream disabled:opacity-50"
                    >
                      {busy
                        ? t("welcome.working")
                        : mode === "signin"
                          ? t("welcome.signIn")
                          : t("welcome.createAccount")}
                    </button>
                    {mode === "signin" && (
                      <button
                        type="button"
                        onClick={() => {
                          setForgotOpen(true);
                          setForgotMessage("");
                          setForgotSent(false);
                        }}
                        className="mt-2 w-full text-center text-[10px] text-olive underline decoration-olive/30 underline-offset-2"
                      >
                        {t("welcome.forgotPassword")}
                      </button>
                    )}
                    {shownMessage && (
                      <p role="status" className="mt-2 text-[10px] leading-4 text-muted">
                        {shownMessage}
                      </p>
                    )}
                  </>
                )}
              </form>
            )}
          </div>
        )}
      </div>

      <p className="mt-6 text-center text-[9px] leading-4 text-muted">
        {t("welcome.privacyNote")}
      </p>
      {SUPPORT_EMAIL && (
        <p className="mt-2 text-center text-[9px] leading-4 text-muted">
          <a
            href={`mailto:${SUPPORT_EMAIL}`}
            className="text-olive underline underline-offset-2"
          >
            {t("settings.support")}: {SUPPORT_EMAIL}
          </a>
        </p>
      )}
      <p className="mt-2 text-center text-[9px] leading-4 text-muted">
        {t("welcome.legalPrefix")}{" "}
        <a href="/terms" className="text-olive underline underline-offset-2">
          {t("settings.terms")}
        </a>{" "}
        {t("welcome.legalAnd")}{" "}
        <a href="/privacy" className="text-olive underline underline-offset-2">
          {t("settings.privacy")}
        </a>
        .
      </p>
    </main>
  );
}
