"use client";

import { ArrowLeft, Bookmark, CalendarCheck, ClipboardPaste, Loader2, Mail, ShieldCheck, UserRound } from "lucide-react";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { Button, buttonClasses } from "@/components/common/Button";
import { fieldClass, labelClass } from "@/components/common/form/styles";
import { Logo } from "@/components/common/logo/Logo";
import {
  continueWithGoogle,
  looksLikeEmail,
  safeNext,
  sendEmailCode,
  verifyEmailCode,
  type SignInProblem,
} from "@/lib/account/auth";
import { fillTemplate } from "@/lib/format";
import { cn } from "@/lib/utils/cn";
import type { AccountContent, Locale } from "@/types";

type SignInCardProps = {
  titleId: string;
  content: AccountContent["signIn"];
  locale: Locale;
  /** A problem to show straight away (e.g. the email's sign-in button had expired, or Google sign-in failed). */
  initialProblem: SignInProblem | null;
  /** What Supabase or Google said when Google sign-in failed, shown under its message. */
  reason?: string | null;
};

/** Digits in the emailed code (Supabase → Authentication → Email OTP length must match). */
const CODE_LENGTH = 6;
/** Seconds before another code can be asked for. */
const RESEND_SECONDS = 60;

const BENEFIT_ICONS = [CalendarCheck, Bookmark, UserRound];

/**
 * Signing in without a password: an emailed one-time code, or Google.
 *
 * Step 1 asks for the email; step 2 takes the code in one field that phones
 * can fill from the email (`autocomplete="one-time-code"`), or "Paste code"
 * fills from the clipboard (Gmail offers "Copy code"); it signs in as soon as
 * all six digits are there. A new code can be sent after a minute. The email
 * also has a button that signs in without the code (`AccountView`).
 * On success the session listener in `AccountView` takes over.
 */
export function SignInCard({ titleId, content, locale, initialProblem, reason }: SignInCardProps) {
  const ids = { email: useId(), code: useId(), problem: useId() };
  const [step, setStep] = useState<"email" | "code">("email");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState<"send" | "verify" | "google" | null>(null);
  const [problem, setProblem] = useState<SignInProblem | null>(initialProblem);
  // Reading the clipboard needs browser support (and the visitor's tap).
  const [canPaste] = useState(() => typeof navigator.clipboard?.readText === "function");
  const next = () => safeNext(new URLSearchParams(window.location.search).get("next"));
  const [wait, setWait] = useState(0);
  const codeRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (wait <= 0) return;
    const timer = window.setTimeout(() => setWait((seconds) => seconds - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [wait]);

  useEffect(() => {
    if (step === "code") codeRef.current?.focus();
  }, [step]);

  const send = async (event?: FormEvent) => {
    event?.preventDefault();
    if (!looksLikeEmail(email)) {
      setProblem("invalidEmail");
      return;
    }
    setBusy("send");
    setProblem(null);
    const failed = await sendEmailCode(email, locale, next());
    setBusy(null);
    if (failed) {
      setProblem(failed);
      return;
    }
    setStep("code");
    setCode("");
    setWait(RESEND_SECONDS);
  };

  const verify = async (value: string) => {
    if (value.length < CODE_LENGTH || busy) return;
    setBusy("verify");
    setProblem(null);
    const failed = await verifyEmailCode(email, value);
    setBusy(null);
    if (failed) setProblem(failed);
  };

  const typeCode = (raw: string) => {
    const digits = raw.replace(/\D/g, "").slice(0, CODE_LENGTH);
    setCode(digits);
    if (digits.length === CODE_LENGTH) void verify(digits);
  };

  const paste = async () => {
    try {
      const text = await navigator.clipboard.readText();
      // A copied email line may hold other numbers; prefer a run of exactly six digits.
      typeCode(text.match(new RegExp(`(?<!\\d)\\d{${CODE_LENGTH}}(?!\\d)`))?.[0] ?? text);
    } catch {
      // Permission refused: the field is still there to paste into.
    }
    codeRef.current?.focus();
  };

  const google = async () => {
    setBusy("google");
    setProblem(null);
    const failed = await continueWithGoogle(locale, next());
    // On success the browser is already on its way to Google.
    if (failed) {
      setBusy(null);
      setProblem(failed);
    }
  };

  const problemLine = problem ? (
    <div id={ids.problem} role="alert" className="mt-3 text-sm text-red-700 dark:text-red-300">
      <p>{content.problems[problem]}</p>
      {problem === "googleFailed" && reason ? <p className="mt-1 break-words text-xs text-muted">{fillTemplate(content.reason, { reason })}</p> : null}
    </div>
  ) : null;

  return (
    <div className="grid items-start gap-8 lg:grid-cols-2 lg:gap-x-16">
      <div className="motion-safe:animate-rise">
        <span className="grid size-14 place-items-center rounded-2xl bg-brand-indigo shadow-[0_10px_30px_-12px_rgb(var(--c-primary)/0.7)]">
          <Logo variant="mark" markClassName="text-brand-gold" className="size-9" />
        </span>
        <h1
          id={titleId}
          className="mt-6 text-balance font-display text-3xl font-semibold leading-tight tracking-tight text-fg md:text-[2.75rem]"
        >
          {content.title}
        </h1>
        <p className="mt-4 max-w-lg text-pretty text-lg leading-relaxed text-muted">{content.text}</p>
      </div>

      {/* The form: second on phones (right after the heading), the right-hand column on desktop. */}
      <div className="rounded-[2rem] border border-border bg-surface p-5 shadow-[0_30px_80px_-50px_rgb(var(--c-primary)/0.45)] motion-safe:animate-rise sm:p-8 lg:col-start-2 lg:row-span-2 lg:row-start-1">
        {step === "email" ? (
          <>
            <form onSubmit={send} noValidate>
              <label htmlFor={ids.email} className={labelClass}>
                {content.email}
              </label>
              <input
                id={ids.email}
                type="email"
                inputMode="email"
                autoComplete="email"
                autoCapitalize="none"
                spellCheck={false}
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder={content.emailPlaceholder}
                aria-invalid={problem === "invalidEmail" || undefined}
                aria-describedby={problem ? ids.problem : undefined}
                className={cn(fieldClass, "text-base")}
              />
              {problemLine}
              <Button type="submit" size="lg" disabled={busy !== null} className="mt-4 w-full">
                {busy === "send" ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Mail className="size-4" aria-hidden />}
                {busy === "send" ? content.sending : content.sendCode}
              </Button>
            </form>
            <p className="my-5 flex items-center gap-3 text-sm text-muted before:h-px before:flex-1 before:bg-border after:h-px after:flex-1 after:bg-border">
              {content.or}
            </p>
            <button
              type="button"
              onClick={google}
              disabled={busy !== null}
              className={cn(buttonClasses({ variant: "secondary", size: "lg" }), "w-full")}
            >
              {busy === "google" ? (
                <Loader2 className="size-5 animate-spin" aria-hidden />
              ) : (
                // eslint-disable-next-line @next/next/no-img-element -- a tiny static SVG; the image optimiser is off in static export
                <img src="/brand/google-g.svg" alt="" width={20} height={20} className="size-5" />
              )}
              {content.google}
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              onClick={() => {
                setStep("email");
                setProblem(null);
              }}
              className="inline-flex items-center gap-1.5 rounded-full text-sm font-medium text-accent-ink hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              <ArrowLeft className="size-4" aria-hidden />
              {content.changeEmail}
            </button>
            <h2 className="mt-5 font-display text-2xl font-semibold text-fg">{content.codeTitle}</h2>
            <p className="mt-2 text-pretty text-muted">{fillTemplate(content.codeText, { email: email.trim() })}</p>
            <p className="mt-2 text-pretty text-sm text-muted">{content.linkHint}</p>
            <form
              onSubmit={(event) => {
                event.preventDefault();
                void verify(code);
              }}
              className="mt-5"
              noValidate
            >
              <div className="flex items-center justify-between gap-3">
                <label htmlFor={ids.code} className={labelClass}>
                  {content.code}
                </label>
                {canPaste ? (
                  <button
                    type="button"
                    onClick={() => void paste()}
                    disabled={busy !== null}
                    className="inline-flex h-8 items-center gap-1.5 rounded-full border border-border bg-bg px-3 text-xs font-semibold text-fg transition-colors hover:border-accent-ink/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-60"
                  >
                    <ClipboardPaste className="size-3.5 text-accent-ink" aria-hidden />
                    {content.paste}
                  </button>
                ) : null}
              </div>
              <input
                ref={codeRef}
                id={ids.code}
                inputMode="numeric"
                autoComplete="one-time-code"
                pattern="[0-9]*"
                maxLength={CODE_LENGTH}
                value={code}
                onChange={(event) => typeCode(event.target.value)}
                aria-invalid={problem === "badCode" || undefined}
                aria-describedby={problem ? ids.problem : undefined}
                className={cn(fieldClass, "text-center font-display text-2xl font-semibold tabular-nums tracking-[0.5em]")}
              />
              {problemLine}
              <Button type="submit" size="lg" disabled={busy !== null || code.length < CODE_LENGTH} className="mt-4 w-full">
                {busy === "verify" ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
                {busy === "verify" ? content.verifying : content.verify}
              </Button>
            </form>
            <button
              type="button"
              onClick={() => void send()}
              disabled={wait > 0 || busy !== null}
              className="mt-4 text-sm font-medium text-accent-ink hover:underline disabled:pointer-events-none disabled:text-muted"
            >
              {wait > 0 ? fillTemplate(content.resendIn, { seconds: wait }) : content.resend}
            </button>
          </>
        )}
        <p className="mt-6 flex items-start gap-2 border-t border-border pt-5 text-xs leading-relaxed text-muted">
          <ShieldCheck className="mt-px size-4 shrink-0 text-accent-ink" aria-hidden />
          {content.privacy}
        </p>
      </div>

      <ul className="space-y-3 motion-safe:animate-rise">
        {content.benefits.map((benefit, index) => {
          const Icon = BENEFIT_ICONS[index] ?? Bookmark;
          return (
            <li key={benefit} className="flex items-center gap-3 text-fg">
              <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-accent/15 text-accent-ink">
                <Icon className="size-5" aria-hidden />
              </span>
              {benefit}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
